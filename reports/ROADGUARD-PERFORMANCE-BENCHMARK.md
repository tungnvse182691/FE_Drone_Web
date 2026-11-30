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

## Backend revalidation 610d9f5

- PM/Supervisor authenticated runtime is available.
- Telemetry server response and notification metadata are healthy. The prior telemetry auth blocker is RESOLVED_VERIFIED.
- Occurrence version benchmark is blocked by missing occurrences in the selected fixture.

## PERF-1

- Survey project catalog reads are scoped by session actor and role with a short freshness window. Runtime request counts still include a second catalog read when the auth epoch changes during bootstrap. This is retained as a separate revalidation path rather than treated as a duplicate within one stable session.

## V2 queue status

- R00 runtime authenticated checks are available on BE revision 610d9f5.
- R01/R02/R03 require authenticated visual and performance samples before PASS.
- PERF-1 shows scoped catalog dedupe for stable session reads. A second catalog request can occur when authEpoch changes during bootstrap. This remains a measured partial result.
- Full benchmark has not run.

## R04/R05 benchmark

- No performance commit was justified from current source audit. Existing project/alignment reads require dedicated baseline and multi-sample measurement.
- Status is PASS_NO_PERF_CHANGE for source-only performance review, pending authenticated runtime benchmark.

## R06

- UI workspace layout changed in commit ddaac19 and is pushed.
- PERF-2A: BLOCKED_BE. Current list DTO does not expose all fields needed to render bbox/frame/timestamp, so removing candidate reads would lose required data. Required BE evidence is a list projection with bbox/frame/timestamp and source identity, or an approved summary contract.

## R07 benchmark

- No additional read/perf optimization was justified by source audit. Intake list, matching and mutation flows retain existing service/guard behavior.
- Runtime benchmark and visual screenshot matrix remain pending.

## R08 benchmark

- No separate performance optimization justified from this presentation-only change. FIELD readers retain scoped pagination/abort behavior.
- Runtime benchmark remains pending.
