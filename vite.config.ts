import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The version is package.json's; the build is the commit it was made from, with a * if the work
// had changes not yet committed. Both show in the game (src/version.ts).
const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
function build() {
  try {
    const sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    const dirty = execSync('git status --porcelain', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() ? '*' : '';
    return sha + dirty;
  } catch {
    return 'dev';
  }
}
const define = { __APP_VERSION__: JSON.stringify(version), __APP_BUILD__: JSON.stringify(build()) };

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
        define,
        plugins: [viteSingleFile({ removeViteModuleLoader: true }), nameIt('yield.html')],
        build: { outDir: 'dist-single' },
      }
    : {
        // Relative asset paths, so the build works under a subfolder such as GitHub Pages' /farmgame/.
        base: './',
        define,
      },
);
