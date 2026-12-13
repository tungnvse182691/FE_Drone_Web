# SOURCE BASELINE — HOÀNG HẢI PROJECT TIMELINE V2.7

## Git & Workspace Baseline
- **Repository:** `https://github.com/khoa025ne/FE_Drone_Web`
- **Primary workspace (preserved untouched, dirty):** `F:\FE_web\FE_Drone_Web` (local `main` at `aa62a6e`, had uncommitted changes + untracked files)
- **Clean implementation worktree:** `F:\FE_web\FE_Drone_Web_timeline_v27`
- **Implementation branch:** `feat/project-timeline-v2.7`
- **Verified `origin/main` commit used as baseline:** `5549010` (`fix(layout): constrain project selector and remove redundant project filters`)
- **Official Design Reference:** `f:\Fake_admin\Downloads\Timeline-Hoang-Hai-V2.7.html`
- **Backend changes:** None (0 backend edits, 0 Docker changes).
- **Dependency changes:** None (reused React 19, React Router v7, TanStack Query v5, `@radix-ui/react-dialog`, `lucide-react`).

## Replaced Legacy Surface
- **Replaced page:** Legacy Activity Log (`src/pages/(sup)/AuditTrail.tsx` & `src/pages/(sup)/audit-trail/ProjectAuditTrail.tsx`) removed from active routes and navigation.
- **Preserved backend/audit services:** `projectReportingService.timeline()` (`GET /projects/{p}/reports/timeline`), `projectSummaryOptions()`, and all backend audit/retention/legal-hold endpoints remain 100% intact and are reused inside the V2.7 timeline popups.
