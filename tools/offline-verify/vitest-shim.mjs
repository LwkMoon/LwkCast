// Minimal Vitest-API-compatible shim. ONLY for environments with no npm registry access.
// Real runs use Vitest (`npm test`). Supports the subset of the API that LwkCast's tests use.
import { isDeepStrictEqual, inspect } from 'node:util';

const suites = [];
let current = { name: '', tests: [], before: [], after: [], parent: null };
const root = current;
export function describe(name, fn) {
  const s = { name, tests: [], before: [...current.before], after: [...current.after], parent: current, children: [] };
  (current.children ??= []).push(s);
  const prev = current; current = s; fn(); current = prev;
}
export function it(name, fn) { current.tests.push({ name, fn }); }
it.skip = () => {}; it.each = (rows) => (name, fn) => rows.forEach((r, i) => it(name.replace('%s', String(Array.isArray(r) ? r[0] : r)), () => fn(...(Array.isArray(r) ? r : [r]))));
export const test = it;
export const beforeEach = (fn) => current.before.push(fn);
export const afterEach = (fn) => current.after.push(fn);
export const beforeAll = (fn) => (current.beforeAll ??= []).push(fn);
export const afterAll = (fn) => (current.afterAll ??= []).push(fn);

const fmt = (v) => inspect(v, { depth: 4, breakLength: 100 });
function subset(a, b) { if (b === null || typeof b !== 'object') return isDeepStrictEqual(a, b); if (a === null || typeof a !== 'object') return false; return Object.keys(b).every((k) => subset(a[k], b[k])); }
function matchers(actual, negate) {
  const check = (pass, msg) => { if (negate ? pass : !pass) throw new Error((negate ? 'NOT: ' : '') + msg); };
  return {
    toBe: (e) => check(Object.is(actual, e), `expected ${fmt(actual)} to be ${fmt(e)}`),
    toEqual: (e) => check(isDeepStrictEqual(JSON.parse(JSON.stringify(actual ?? null)), JSON.parse(JSON.stringify(e ?? null))), `expected ${fmt(actual)} to equal ${fmt(e)}`),
    toStrictEqual: (e) => check(isDeepStrictEqual(actual, e), `expected ${fmt(actual)} to strictly equal ${fmt(e)}`),
    toBeCloseTo: (e, d = 2) => check(Math.abs(actual - e) < Math.pow(10, -d) / 2, `expected ${actual} to be close to ${e} (digits ${d})`),
    toBeGreaterThan: (e) => check(actual > e, `expected ${actual} > ${e}`),
    toBeGreaterThanOrEqual: (e) => check(actual >= e, `expected ${actual} >= ${e}`),
    toBeLessThan: (e) => check(actual < e, `expected ${actual} < ${e}`),
    toBeLessThanOrEqual: (e) => check(actual <= e, `expected ${actual} <= ${e}`),
    toBeTruthy: () => check(!!actual, `expected ${fmt(actual)} truthy`),
    toBeFalsy: () => check(!actual, `expected ${fmt(actual)} falsy`),
    toBeNull: () => check(actual === null, `expected ${fmt(actual)} null`),
    toBeUndefined: () => check(actual === undefined, `expected ${fmt(actual)} undefined`),
    toBeDefined: () => check(actual !== undefined, `expected defined`),
    toBeNaN: () => check(Number.isNaN(actual), `expected NaN`),
    toContain: (e) => check(actual.includes(e), `expected ${fmt(actual)} to contain ${fmt(e)}`),
    toHaveLength: (n) => check(actual.length === n, `expected length ${actual.length} to be ${n}`),
    toMatchObject: (e) => check(subset(actual, e), `expected ${fmt(actual)} to match ${fmt(e)}`),
    toBeInstanceOf: (c) => check(actual instanceof c, `expected instance of ${c.name}`),
    toThrow: (m) => { let threw = false, err; try { actual(); } catch (e) { threw = true; err = e; } check(threw && (!m || String(err?.message ?? err).includes(m)), `expected function to throw ${m ?? ''}`); },
    toHaveBeenCalled: () => check(actual.mock.calls.length > 0, 'expected mock called'),
    toHaveBeenCalledTimes: (n) => check(actual.mock.calls.length === n, `expected ${n} calls, got ${actual.mock.calls.length}`),
    toHaveBeenCalledWith: (...a) => check(actual.mock.calls.some((c) => isDeepStrictEqual(c, a)), `expected call with ${fmt(a)}`),
  };
}
export function expect(actual) { const m = matchers(actual, false); m.not = matchers(actual, true); return m; }
export const vi = { fn: (impl = () => undefined) => { const f = (...a) => { f.mock.calls.push(a); return impl(...a); }; f.mock = { calls: [] }; return f; } };

export async function runAll(log = console.log) {
  const ctx = { pass: 0, fail: 0, failures: [] };
  async function runSuite(s, path) {
    for (const f of s.beforeAll ?? []) await f();
    for (const t of s.tests) {
      const name = [...path, t.name].join(' › ');
      try { for (const b of s.before) await b(); await t.fn(); for (const a of s.after) await a(); ctx.pass++; log(`  ✓ ${name}`); }
      catch (e) { ctx.fail++; ctx.failures.push({ name, e }); log(`  ✗ ${name}\n      ${String(e?.message ?? e).split('\n').join('\n      ')}`); }
    }
    for (const c of s.children ?? []) await runSuite(c, [...path, c.name]);
    for (const f of s.afterAll ?? []) await f();
  }
  ctx.runSuite = runSuite; return ctx;
}
export const __root = root;
export function __reset() { root.tests.length = 0; root.children = []; root.before.length = 0; root.after.length = 0; current = root; }
export async function __run(log) { const ctx = await runAll(log); await ctx.runSuite(root, []); return ctx; }
