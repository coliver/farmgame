// The game's version and the build it came from, filled in by Vite from package.json and git.
// Shown on the title page and in the help, so a stale copy of the game is easy to spot.
declare const __APP_VERSION__: string | undefined;
declare const __APP_BUILD__: string | undefined;

export const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
export const BUILD = typeof __APP_BUILD__ === 'string' ? __APP_BUILD__ : 'dev';
/** "v0.1.0 · 1a2b3c4", or just the version when the build has no commit. */
export const versionText = () => `v${VERSION}${BUILD && BUILD !== 'dev' ? ` · ${BUILD}` : ''}`;
