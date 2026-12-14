# CODEX HANDOFF — HOÀNG HẢI CREATIVE UI V3.0

## 1. Worktree & Branch Isolation (Zero File Collision)
- **Antigravity Worktree:** `F:\FE_web\FE_Drone_Web_creative_v3`
- **Antigravity Branch:** `feat/hoang-hai-creative-ui-v3` (branched from `origin/main` @ `2b018ee`)
- **Codex Worktree (untouched by Antigravity):** `F:\FE_web\FE_Drone_Web_ui_v3` (`feat/hoang-hai-ui-v3`)
- **Original Workspace (untouched):** `F:\FE_web\FE_Drone_Web`

## 2. Files Modified by Antigravity (UI/Presentation Only — 0 API/Service Mutations)
- `src/components/layout/Sidebar.tsx` — Collapsed icon rail hides direct link text span cleanly.
- `src/components/layout/officeLayout.css` — Added `container: main-workspace / inline-size` on `#main-content`.
- `src/components/ui/PageSubView.tsx` — Escape key guard prevents closing subview when a modal/popover is open.
- `src/components/ui/OverlayKit.tsx` — Standardized S/M/L/XL max widths (`420 / 640 / 980 / 1280px`).
- `src/components/common/ImageComparisonSlider.tsx`, `src/pages/(pm)/ai-review/DrawerMergedReportsList.tsx`, `src/pages/(pm)/ai-review/CitizenTriageRow.tsx` — Fixed 5 broken `bg-[var(--cta-bg)]` → `[background:var(--cta-bg)]`.
- `src/pages/(pm)/fast-track/FastTrackDispatchModal.tsx` — Added ARIA dialog semantics and replaced hardcoded colors with semantic tokens.
- `src/pages/(pm)/project-timeline/*` — Upgraded to Living Project Timeline V3 (6 stages + separate warranty/closure lifecycle strip, zero neon/progress bar/decorative arrows, inline datasets, human-readable AI job titles, clean event history).
- `tests/projectTimelineV27.test.mjs` — Updated unit contract for 6-stage chain + separate `deriveClosureStatus`.

## 3. Integration Notes & RC4.1 Data Requests for Codex
1. **Shared App Shell Merge:** Codex also touched `Sidebar.tsx` and `officeLayout.css` on `feat/hoang-hai-ui-v3`. When integrating both branches, keep our `Sidebar.tsx` collapsed span hide + `#main-content` container query alongside Codex's header/breadcrumb changes.
2. **RC4.1 Proposed Data Gaps (do NOT enable until BE ships):**
   - Multi-leg Drone survey legs (`routes[]` / legs per mission) — Timeline Drone popup is ready to render inline rows once BE exposes leg DTOs.
   - Multi-defect NORMAL repair packages — Repair/Acceptance popups already group `pkg → items[]`.
   - `ProcessingJob` list DTO currently lacks `surveyTaskId`/`datasetId` for direct job deep-linking in Stage 04.
3. **Tests to Re-run After Integration:**
   - `node --test tests/projectTimelineV27.test.mjs tests/navigationShell.test.mjs tests/officeProjectRoute.test.mjs tests/projectOverviewUxContract.test.mjs tests/appShellViewportLayout.test.mjs tests/uiDialogAndHygiene.test.mjs tests/webQueryCache.test.mjs tests/v5ArchitectureRecovery.test.mjs`
   - `npm run build`
