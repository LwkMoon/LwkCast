// Offline production-style build with esbuild (Vite is not installable here). Output: dist-offline/
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const out = join(root, 'dist-offline');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'assets'), { recursive: true });
const hasMp = existsSync(join(root, 'node_modules/@mediapipe/tasks-vision'));
const res = await build({
  entryPoints: [join(root, 'src/main.tsx')], bundle: true, splitting: true, format: 'esm', outdir: join(out, 'assets'), minify: true, target: 'es2022', metafile: true,
  jsx: 'automatic', loader: { '.css': 'css' }, entryNames: '[name]-[hash]', chunkNames: 'chunk-[name]-[hash]', logLevel: 'warning',
  alias: { '@': join(root, 'src'), ...(hasMp ? {} : { '@mediapipe/tasks-vision': join(root, 'tools/offline-verify/mediapipe-stub.mjs') }) },
  define: { 'import.meta.env.BASE_URL': '"./"', 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.MODE': '"production"', 'process.env.NODE_ENV': '"production"' },
});
const files = Object.keys(res.metafile.outputs).map((f) => f.split('/').pop());
const js = files.find((f) => /^main-.*\.js$/.test(f)), css = files.find((f) => /^main-.*\.css$/.test(f));
let html = readFileSync(join(root, 'index.html'), 'utf8').replace('<script type="module" src="/src/main.tsx"></script>', `<script type="module" src="./assets/${js}"></script>`).replace('</head>', css ? `<link rel="stylesheet" href="./assets/${css}" />\n  </head>` : '</head>');
html = html.replace('href="./favicon.svg"', 'href="./favicon.svg"');
writeFileSync(join(out, 'index.html'), html);
if (existsSync(join(root, 'public'))) cpSync(join(root, 'public'), out, { recursive: true });
let total = 0; for (const f of readdirSync(join(out, 'assets'))) total += statSync(join(out, 'assets', f)).size;
console.log(`built dist-offline: ${js}${css ? ' + ' + css : ''}, ${files.length} files, ${(total / 1024).toFixed(0)} KB total (mediapipe ${hasMp ? 'bundled' : 'STUBBED'})`);
