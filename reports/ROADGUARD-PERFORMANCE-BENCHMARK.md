# ROADGUARD PERFORMANCE BENCHMARK

## UI-0

- Server/profile: Vite Ubuntu profile at localhost:3000, proxy target is the configured RoadGuard server.
- Authenticated PM/Supervisor samples: BLOCKED_ENV with the available browser session.
- Existing prior measurements remain historical evidence and are not reused as this baseline.
- Production build completed. Vite reports chunks above 500 kB. This is recorded for PERF-0 and is not changed by UI-1.
- No performance claim is made from the UI-1 build alone.

## UI-1 gate

- Functional Ready comparison: pending authenticated role samples.
- Critical GET, bundle, CLS, long tasks and peak heap: pending focused runtime measurement.
