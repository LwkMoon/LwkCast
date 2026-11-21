// Stand-in types so tests typecheck offline. Real runs use Vitest's own types.
declare module 'vitest' {
  export const describe: (name: string, fn: () => void) => void;
  export const it: ((name: string, fn: () => void | Promise<void>) => void) & { each: (rows: unknown[]) => (name: string, fn: (...a: any[]) => void) => void };
  export const test: typeof it;
  export const expect: (actual: any) => any;
  export const beforeEach: (fn: () => void | Promise<void>) => void;
  export const afterEach: (fn: () => void | Promise<void>) => void;
  export const beforeAll: (fn: () => void | Promise<void>) => void;
  export const afterAll: (fn: () => void | Promise<void>) => void;
  export const vi: { fn: <T extends (...a: any[]) => any>(impl?: T) => T & { mock: { calls: any[][] } } };
}
declare module '@mediapipe/tasks-vision' { const x: unknown; export = x; }
interface ImportMeta { glob(pattern: string, opts?: unknown): Record<string, unknown> }
