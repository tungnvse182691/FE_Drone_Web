# PERFORMANCE REPORT — PROJECT TIMELINE V2.7

## 1. Bundle Impact (Measured from `vite build` output)
- `dist/assets/ProjectTimelinePage-CPSKAA6v.js`: **74.79 kB** (`17.00 kB` gzip) — lazy-loaded on demand only when visiting `/{role}/project-timeline` (zero impact on `/login`, Dashboard, or `ProjectOverview` initial load).
- `dist/assets/ProjectTimelinePage-Dxy9oHFF.css`: **10.29 kB** (`2.64 kB` gzip).
- Legacy `AuditTrail` chunk removed from active router graph.

## 2. Request & Caching Architecture
- **Tier 1 (Initial Page Load):** Reuses already-cached `projectCatalogQuery` (0 extra calls), plus 4 lightweight JSON queries scoped by `[authEpoch, userId, role, projectId]` (`project-detail`, `project-closure`, `survey-records`, `project-summary`, `staleTime: 60s`). Zero eager loading of videos, images, maps, datasets, or N+1 item histories.
- **Tier 2 (Lazy Popup & Branch Expansion):**
  - `projectReportingService.timeline` runs lazily only when a stage popup is opened (`enabled: !!activeStageId`).
  - Stage 02 (`alignment-context`), Stage 04 (`jobs`, `cases`, `defects`, `field-observations`), Stage 05 (`repair-packages`, `field-tasks`), Stage 06 (`repair-packages` cache reuse + per-item `history` on expand), and Stage 03 (`datasets` per expanded task) load strictly on demand.
- **Request Cancellation & Stale Protection:** All queries receive TanStack Query `AbortSignal`, scoped by `authEpoch + userId + role + projectId`, and `<Outlet key={scope} />` in `OfficeProjectOutlet` isolates project switches.

## 3. Animation & Rendering Budget
- Pure CSS GPU-composited animations (`transform` + `opacity` only on 2px wires and active node ring).
- Zero `requestAnimationFrame` loops and zero JS timers per node/wire.
- Automatically pauses all animations when tab is hidden (`visibilitychange`), component leaves viewport (`IntersectionObserver`), `prefers-reduced-motion: reduce`, or user clicks "Dừng hiệu ứng".

## 4. Runtime Telemetry Note
- Cold/warm popup paint timing and live API waterfall timings on authenticated production-like datasets will be recorded once an authenticated PM/SUP session is active in the browser pane.
