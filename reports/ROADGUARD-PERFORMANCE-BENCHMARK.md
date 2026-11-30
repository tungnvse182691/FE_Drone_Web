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

## UI-1 checkpoint

- Shared token and shell changes are pushed separately.
- Build still reports large chunks over 500 kB. This remains a PERF-0 observation.
- Functional Ready, critical GET, bundle, CLS, long tasks and peak heap comparison for authenticated PM/Supervisor remain pending.

## UI-2A checkpoint

- No performance claim is made from calendar rendering.
- Affected route requires authenticated runtime measurement for Functional Ready, critical GET, render and heap.
