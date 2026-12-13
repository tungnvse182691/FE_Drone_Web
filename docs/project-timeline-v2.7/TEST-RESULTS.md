# TEST RESULTS — PROJECT TIMELINE V2.7

## 1. Build & TypeScript Verification
- **Command:** `npm run build` (`tsc -b && vite build`)
- **Result:** PASS (0 TypeScript errors, 0 Vite build errors, built in `26.14s`)

## 2. Unit & Regression Test Suites (51/51 PASS)
Executed via `node --test`:
- `tests/projectTimelineV27.test.mjs`: **7/7 PASS**
  - Parallel active stages aggregation without single `currentStep`
  - Supplement task chain via `parentTaskId` / `supplementTaskId`
  - API failure → `unknown` (never `not_started` or `completed`)
  - `vi-VN` / `Asia/Ho_Chi_Minh` timestamp & date-only formatting (no fake dates)
  - 2px `FlowConnector` state mapping (`filled`, `moving`, `blocked`, `idle`)
  - RBAC-safe title-based deep link builder (PM & SUP routes, null on missing ID/unauthorized role)
  - Full Activity Log replacement check across `navigationCore.ts`, `App.tsx`, `officeProjectRoute.ts`
- `tests/navigationShell.test.mjs`: **9/9 PASS** (100% route registry coverage, breadcrumbs, RBAC command isolation)
- `tests/officeProjectRoute.test.mjs`: **6/6 PASS** (project context scoping & switching)
- `tests/projectOverviewUxContract.test.mjs`: **5/5 PASS**
- `tests/appShellViewportLayout.test.mjs`: **3/3 PASS**
- `tests/uiDialogAndHygiene.test.mjs`: **4/4 PASS**
- `tests/v5ArchitectureRecovery.test.mjs`: **7/7 PASS**
- `tests/webQueryCache.test.mjs`: **10/10 PASS**

## 3. Live Browser Visual QA Status
- **Dev Server:** `http://localhost:5173/` (Vite 6.4.3, proxy `/api` → Backend Docker `http://localhost:18081` active)
- **Unauthenticated Route Guard Check:** Navigating to `http://localhost:5173/pm/project-timeline` at `1440×900` redirected cleanly to `/login` (`GET /api/v1/auth/web/session` → `401`), 0 console errors.
- **Pending Live Authenticated Walkthrough:** Requires owner sign-in with PM/SUP credentials in the open browser pane to capture live authenticated screenshots (Light/Dark, Drone/AI/Repair/Acceptance popups, responsive viewports).
