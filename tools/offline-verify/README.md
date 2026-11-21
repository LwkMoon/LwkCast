# offline-verify

Used ONLY because the environment this project was built in had no npm registry access (so Vite, Vitest and `@mediapipe/tasks-vision` could not be installed). Ignore this folder on a normal machine and use `npm test`, `npm run build` and `npm run test:e2e`.

- `vitest-shim.mjs` / `run-tests.mjs`: bundles each `tests/**/*.test.ts` with esbuild, aliases `vitest` to a minimal compatible shim, and runs it.
- `build.mjs` / `serve.mjs`: an esbuild production-style bundle into `dist-offline/` and a static server (MediaPipe is stubbed to fail like a missing model if the package is absent).
- `playwright.offline.config.ts`: runs the real E2E specs against that build.
- `tsconfig.json`, `vitest.d.ts`, `react-stub.d.ts`: stand-in typings so the project can be strictly type-checked without `@types/react` / Vitest.
