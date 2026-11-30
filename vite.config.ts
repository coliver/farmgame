import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build:single` (mode "single") puts the whole game, its scripts, styles and fonts, into one
// HTML file, dist-single/yield.html, that opens from disk with a double-click and plays offline.
const nameIt = (fileName: string): Plugin => ({
  name: 'name-single-file',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html'];
    if (page) page.fileName = fileName;
  },
});

export default defineConfig(({ mode }) =>
  mode === 'single'
    ? {
        base: './',
        plugins: [viteSingleFile({ removeViteModuleLoader: true }), nameIt('yield.html')],
        build: { outDir: 'dist-single' },
      }
    : {
        // Relative asset paths, so the build works under a subfolder such as GitHub Pages' /farmgame/.
        base: './',
      },
);
