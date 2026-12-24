// Bundles the window code and copies the fonts. Output goes to dist/, nothing is downloaded.
import { build } from 'esbuild';
import { cpSync, mkdirSync, copyFileSync } from 'node:fs';

mkdirSync('dist/fonts', { recursive: true });
await build({ entryPoints: ['src/ui/app.js'], bundle: true, format: 'iife', platform: 'browser', target: 'chrome140', outfile: 'dist/app.js', logLevel: 'warning' });
await build({ entryPoints: ['src/main/preload.cjs'], bundle: true, format: 'cjs', platform: 'node', external: ['electron'], outfile: 'dist/preload.cjs', logLevel: 'warning' });
cpSync('src/ui/index.html', 'dist/index.html');
cpSync('src/ui/style.css', 'dist/style.css');
const font = (pkg, file) => copyFileSync(`node_modules/@fontsource/${pkg}/files/${file}`, `dist/fonts/${file}`);
font('londrina-solid', 'londrina-solid-latin-400-normal.woff2');
font('londrina-solid', 'londrina-solid-latin-900-normal.woff2');
font('atkinson-hyperlegible', 'atkinson-hyperlegible-latin-400-normal.woff2');
font('atkinson-hyperlegible', 'atkinson-hyperlegible-latin-700-normal.woff2');
