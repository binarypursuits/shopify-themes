import * as esbuild from 'esbuild';
import postcss from 'postcss';
import postcssrc from 'postcss-load-config';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { watch } from 'node:fs';
import path from 'node:path';

// ---------------------------------------------------------------------------
// CLI
//   node build.mjs                          build all browsers
//   node build.mjs --watch --browser=chrome watch, only emit the chrome build
// ---------------------------------------------------------------------------
const isWatch = process.argv.includes('--watch');

const ALL_BROWSERS = ['chrome', 'firefox', 'safari'];
const browserArg = process.argv.find((arg) => arg.startsWith('--browser='));
const browsers = browserArg ? browserArg.split('=')[1].split(',') : ALL_BROWSERS;

for (const b of browsers) {
  if (!ALL_BROWSERS.includes(b)) {
    console.error(`Unknown browser "${b}". Use one of: ${ALL_BROWSERS.join(', ')}`);
    process.exit(1);
  }
}

const outDir = (browser) => path.join('dist', browser);

// ---------------------------------------------------------------------------
// Manifests: manifest.base.json + per-browser overrides -> dist/<browser>/manifest.json
// Overrides are shallow-merged, so each one replaces a top-level key wholesale.
// ---------------------------------------------------------------------------
const MANIFEST_BASE = 'manifest.base.json';
const { version } = JSON.parse(readFileSync('./package.json', 'utf8'));

const manifestOverrides = {
  chrome: {
    background: { service_worker: 'background.js', type: 'module' },
  },
  firefox: {
    background: { scripts: ['background.js'], type: 'module' },
    browser_specific_settings: {
      gecko: {
        id: 'shopify-themes@example.com', // TODO: set your own stable ID before publishing to AMO
        strict_min_version: '128.0',
      },
    },
  },
  safari: {
    // Non-persistent background scripts (required on iOS). Verify module support in your target Safari.
    background: { scripts: ['background.js'], type: 'module', persistent: false },
  },
};

async function writeManifests() {
  const base = JSON.parse(await readFile(MANIFEST_BASE, 'utf8'));
  await Promise.all(
    browsers.map(async (browser) => {
      const manifest = { ...base, ...manifestOverrides[browser] };
      manifest.version = version;
      await writeFile(path.join(outDir(browser), 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    }),
  );
  console.log(`[manifest] wrote ${browsers.join(', ')}`);
}

/** Copy static assets (icons, html, ...) into every browser dir, then write manifests. */
async function copyStatic() {
  await Promise.all(browsers.map((browser) => cp('public', outDir(browser), { recursive: true })));
  console.log('[public] copied');
  await writeManifests(); // after the copy, so a stray public/manifest.json can never win
}

// ---------------------------------------------------------------------------
// PostCSS: runs on every .css file esbuild loads, using your postcss.config.* if present.
//   postcssPlugin('text') -> CSS imported from TS (`import css from './x.css'`) becomes a string
//   postcssPlugin('css')  -> CSS entry points (src/main.css) are emitted as a real stylesheet
// ---------------------------------------------------------------------------
const postcssConfig = postcssrc().catch((err) => {
  if (/No PostCSS Config found/i.test(err.message)) {
    console.warn('[postcss] no config found; CSS will pass through unchanged');
    return { plugins: [], options: {} };
  }
  throw err;
});

const postcssPlugin = (loader) => ({
  name: 'postcss',
  setup(build) {
    build.onLoad({ filter: /\.css$/ }, async (args) => {
      const source = await readFile(args.path, 'utf8');
      const { plugins, options } = await postcssConfig;
      const result = await postcss(plugins).process(source, { ...options, from: args.path, map: false });

      // Let esbuild's watcher see files pulled in by postcss (e.g. postcss-import, tailwind content).
      const watchFiles = [];
      const watchDirs = [];
      for (const msg of result.messages) {
        if (msg.type === 'dependency') watchFiles.push(msg.file);
        if (msg.type === 'dir-dependency') watchDirs.push(msg.dir);
      }

      return {
        contents: result.css,
        loader,
        watchFiles,
        watchDirs,
        warnings: result.warnings().map((w) => ({ text: `${w.plugin ?? 'postcss'}: ${w.text}` })),
      };
    });
  },
});

// ---------------------------------------------------------------------------
// esbuild: bundle once in memory, then write the output into every browser dir.
// ---------------------------------------------------------------------------
const emitPlugin = (name) => ({
  name: 'emit',
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length > 0) return;
      await Promise.all(
        browsers.flatMap((browser) =>
          result.outputFiles.map((file) =>
            writeFile(path.join(outDir(browser), path.basename(file.path)), file.contents),
          ),
        ),
      );
      console.log(`[esbuild] built ${name} -> ${browsers.join(', ')}`);
    });
  },
});

const shared = {
  bundle: true,
  minify: !isWatch, // minify release builds, keep watch builds readable
  // One bundle serves all three browsers, so target the oldest of each you support.
  target: ['chrome120', 'firefox128', 'safari16'],
  sourcemap: true,
  write: false, // emitPlugin writes the files
  // Import .css and .html files as plain strings (matches types/css.d.ts and types/html.d.ts)
  loader: { '.css': 'text', '.html': 'text' },
};

// outfile sits in dist/_/ only so sourcemap paths resolve correctly from dist/<browser>/.
const configs = [
  { ...shared, entryPoints: ['src/main.ts'],       outfile: 'dist/_/main.js',       format: 'iife', plugins: [postcssPlugin('text'), emitPlugin('main.js')] },
  { ...shared, entryPoints: ['src/background.ts'], outfile: 'dist/_/background.js', format: 'esm',  plugins: [postcssPlugin('text'), emitPlugin('background.js')] },
  // Stylesheet linked from public/index.html. Any `@import`s in main.css are bundled into it.
  { ...shared, entryPoints: ['src/main.css'],      outfile: 'dist/_/main.css',      loader: { '.css': 'css' }, plugins: [postcssPlugin('css'), emitPlugin('main.css')] },
];

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------
await rm('dist', { recursive: true, force: true });
// Create output dirs once up front; creating them concurrently from several writers races.
await Promise.all(browsers.map((browser) => mkdir(outDir(browser), { recursive: true })));

if (isWatch) {
  // esbuild rebuilds whenever a file it bundles (.ts, imported .css/.html, postcss deps) changes
  const contexts = await Promise.all(configs.map((config) => esbuild.context(config)));
  await Promise.all(contexts.map((ctx) => ctx.watch()));

  await copyStatic();

  // Re-copy public / rewrite manifests on change. Editors often fire several
  // events per save, so debounce them into a single run.
  let timer;
  const onStaticChange = () => {
    clearTimeout(timer);
    timer = setTimeout(() => copyStatic().catch((err) => console.error('[static] failed:', err)), 100);
  };
  watch('public', { recursive: true }, onStaticChange);
  watch(MANIFEST_BASE, onStaticChange);

  console.log('Watching for changes... (Ctrl+C to stop)');
} else {
  await Promise.all(configs.map((config) => esbuild.build(config)));
  await copyStatic();
}