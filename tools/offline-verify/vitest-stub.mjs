// Bundled into each test; forwards to the single shim instance the runner installs on globalThis.
const s = globalThis.__vitestShim;
export const describe = s.describe, it = s.it, test = s.test, expect = s.expect, vi = s.vi;
export const beforeEach = s.beforeEach, afterEach = s.afterEach, beforeAll = s.beforeAll, afterAll = s.afterAll;
