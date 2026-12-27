/**
 * Preloaded before every test file (`node --import ./tests/setup.ts`). It lets Node run the
 * extension source as-is, and gives that source a stand-in for the `chrome` extension API.
 *
 * The source uses extensionless imports (`./store`), which esbuild and TypeScript resolve but Node
 * does not, so a resolve hook retries them as `.ts` files. The `chrome` mock is installed here,
 * before any test imports a module that touches `chrome` at load time.
 *
 * @packageDocumentation
 */
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
// Explicit extension: this import is resolved before the hook below is registered
import { createChromeMock } from './helpers/chrome-mock.ts';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const isRelative = specifier.startsWith('./') || specifier.startsWith('../');
    const fromTs = context.parentURL?.endsWith('.ts') ?? false;
    if (isRelative && fromTs && !/\.[cm]?[jt]s$/.test(specifier)) {
      // Try "<specifier>.ts", then "<specifier>/index.ts", like the bundler does
      for (const candidate of [`${specifier}.ts`, `${specifier}/index.ts`]) {
        const url = new URL(candidate, context.parentURL);
        if (existsSync(fileURLToPath(url))) {
          return nextResolve(url.href, context);
        }
      }
    }

    return nextResolve(specifier, context);
  },
});

globalThis.chrome = createChromeMock() as unknown as typeof chrome;

// Node's navigator has no onLine; default to online like a browser. Tests that need to be
// offline redefine it and put it back.
Object.defineProperty(globalThis.navigator, 'onLine', {
  value: true,
  configurable: true,
  writable: true,
});
