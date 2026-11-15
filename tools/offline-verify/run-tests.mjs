// Offline test runner: esbuild-bundles each test file with `vitest` aliased to the local shim, then runs it.
// Usage: node tools/offline-verify/run-tests.mjs [filter]
import { build } from 'esbuild';
import { readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '../..');
const filter = process.argv[2] ?? '';
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (p.includes('e2e') ? [] : walk(p)) : /\.test\.tsx?$/.test(f) ? [p] : []; });
const files = walk(join(root, 'tests')).filter((f) => f.includes(filter));
const out = join(root, 'node_modules/.offline-tests'); mkdirSync(out, { recursive: true });
let totalPass = 0, totalFail = 0;
const shim = await import(pathToFileURL(join(root, 'tools/offline-verify/vitest-shim.mjs')).href);
globalThis.__vitestShim = shim;
for (const f of files) {
  const name = relative(root, f).replace(/[\\/]/g, '_').replace(/\.tsx?$/, '.mjs');
  await build({ entryPoints: [f], bundle: true, platform: 'node', format: 'esm', outfile: join(out, name), logLevel: 'error',
    alias: { vitest: join(root, 'tools/offline-verify/vitest-stub.mjs'), '@': join(root, 'src') }, jsx: 'automatic', external: ['react', 'react-dom'], define: { 'import.meta.env': '{"DEV":false,"PROD":true,"MODE":"test"}' } });
  shim.__reset();
  console.log(`\n${relative(root, f)}`);
  await import(pathToFileURL(join(out, name)).href + `?t=${Date.now()}`);
  const r = await shim.__run((l) => console.log(l));
  totalPass += r.pass; totalFail += r.fail;
}
console.log(`\n${totalFail ? 'FAIL' : 'PASS'}: ${totalPass} passed, ${totalFail} failed across ${files.length} files`);
process.exit(totalFail ? 1 : 0);
