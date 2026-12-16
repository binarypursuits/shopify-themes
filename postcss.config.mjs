import autoprefixer from 'autoprefixer';
import cssnano from 'cssnano';

// Target browsers come from the "browserslist" field in package.json,
// so autoprefixer and cssnano stay in sync with esbuild's targets.
export default {
  plugins: [
    autoprefixer(),
    cssnano({ preset: 'default' }),
  ],
};