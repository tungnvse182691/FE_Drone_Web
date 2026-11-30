# ROADGUARD TEST RESULTS

## UI-0 baseline

- npx tsc --noEmit: PASS
- Vite build mode ubuntu: PASS
- node --test tests/*.test.mjs: 31 passed, 0 failed
- git diff --check: PASS
- Runtime role checks: BLOCKED_ENV because the available browser session is expired.
- Screenshot: login route captured in the browser tool. Protected PM/Supervisor screenshots remain pending a valid session.

## UI-1A/UI-1B

- npx tsc --noEmit: PASS
- Vite build mode ubuntu: PASS
- node --test tests/*.test.mjs: 31 passed, 0 failed
- git diff --check: PASS
- Live authenticated role regression: BLOCKED_ENV.

## UI-1 checkpoint

- Tokens and shell changed in commits 545c59c and 04f68a3.
- Build mode ubuntu: PASS.
- TypeScript noEmit: PASS before commit. A second noEmit process became unresponsive during the follow-up invocation and was stopped. The successful build also ran TypeScript compilation.
- Node tests: 31 passed, 0 failed.
- git diff --check: PASS.
- Authenticated PM/Supervisor runtime: BLOCKED_ENV.

## UI-2A checkpoint

- Presentation and Vite build are successful.
- Node tests: 31 passed, 0 failed.
- Diff check: PASS.
- Standalone TypeScript process did not terminate in repeated runs after UI-2A and was stopped. The next checkpoint must rerun TypeScript from a clean process before acceptance.
- Authenticated PM/Supervisor runtime remains BLOCKED_ENV.

## UI-2B/UI-2C checkpoint

- Vite build: PASS.
- Node tests: 31 passed, 0 failed.
- git diff --check: PASS.
- Authenticated PM/Supervisor runtime: BLOCKED_ENV.
- TypeScript standalone invocation remains an environment limitation after repeated hangs. Vite transpilation and prior successful typecheck are recorded, with a clean typecheck required before final project completion.

## UI-3A checkpoint

- Vite build: PASS.
- Node tests: 31 passed, 0 failed.
- git diff --check: PASS.
- Dashboard runtime screenshots and metric source checks require an authenticated role session.
