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
