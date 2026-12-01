# R20 continuation — findings and remaining acceptance

Date: 2026-12-01. Branch `feature/roadguard-ui-performance`. Starting HEAD `b9b6f00`; no tracked changes at resume, only existing untracked `artifacts/`. No R20 benchmark process remained; existing preview servers were reused. No reset, stash, cleanup or merge was performed.

## Evidence and measurement boundaries

- Baseline checkout is `b54979962708cf6603b757d20d49e3aa6c1a9115`, port 4213. Current port 4214 serves `roadguard-r02-form`. A fresh production Ubuntu build at `b9b6f00` matched every output file byte-for-byte. See `artifacts/roadguard-v2-r20/provenance.json`.
- The initial log's current port 4212 predates `7c8dc99` and `b9b6f00`. Those current samples are retained but excluded, never pooled with current 4214. Baseline samples can still supply the matching role/route/pass.
- `ROADGUARD-R20-NAVIGATION.md` and `ROADGUARD-R20-PAIRS.csv` give the navigation comparison for all 40 role/route groups. Group summaries and exclusions are checkpointed individually. Source logs are append-only.
- These logs do **not** contain time to visible main data. Final API response time and heading time cannot substitute for it. First Business Data, Functional Ready and Full Ready remain unmeasured; R20 is not full acceptance. Cold/F5/warm modes, render commits, peak heap and independent Backend revision verification remain open. Recorded heap is one end-of-navigation snapshot, not a peak or leak measurement. Request-start minus resource-start is not a complete DevTools Queueing/Stalled breakdown. Script transfer bytes depend on cache and are not bundle size.
- Legacy API counts are non-image Resource Timing entries under `/api/v1/`. Targeted diagnostics recorded actual GETs: Dashboard 62→61, AI inbox 34→33 and Audit 6→6. Legacy failed requests and methods cannot be reconstructed. A heading and no `role=alert` do not establish successful main-data loading.
- Retained R16 evidence: five samples per build/role; PM 7→5–6 API reads, Supervisor 10→10. Retained R17: five pairs per role, 9→9 GET; final segment-response medians PM 6,773→6,219 ms and Supervisor 6,265→5,712 ms. See the existing CSVs; none were remeasured.
- RPT-09 PM's 10→6 GET over five prior pairs is retained as the user's previous-session handoff. Those five raw pairs were not found in the two supplied logs or existing sample CSVs, so no timings or missing rows are reconstructed. R20 independently supports 10→6 over two pairs, 5,646→3,757 ms final API response median. Supervisor R20 supports 6→4 over two pairs. This is request reduction, not proof of available validation result data.

## Measurement errors resolved

- The old metric extraction attempted `new URL()` on resource names and produced `tool_error`. The resumed runner's guarded resource-name filter is retained.
- Offline uses PanelKit `h4`, outside the old h1/h2 heading selector. Added h3/h4 to the benchmark selector; both roles now have measured pairs. No product UI was changed.
- CreateSurvey without selected scope deliberately renders a paragraph and project/route selectors, with no heading. Captured the exact existing scope-selection state and selectors rather than inventing a heading or accepting any blank page. This only verifies scope selection, not the populated survey form.
- FastTrack Supervisor deliberately shows the PM-only policy warning in `useFastTrackPolicy.ts`. The retry captures the exact warning and accepts this documented role state only when no request error/timeout/pending GET remains. No permission or warning was changed.
- Supervisor Acceptance's legacy 50-resource sample diverged from the 130-resource fixture and did not retain list-success/error DOM. It is excluded. The targeted current pass-2 retry returned 130 resources, no request failure and no list-error text, with final API response at 36,432 ms. The two complete pairs therefore retain 130→130 resources, not 130→50. Acceptance's existing error element lacks `role=alert`; the retry checks its actual text. No claim of a 130→50 optimization is made.

## Suspected timing regressions investigated

Targeted diagnostics used the same ports, Chrome, viewport, cache and 45 s window; two alternating pairs per affected route. Kept separately in `r20-regression-diagnostics.jsonl`, not substituted into the initial results.

| Route | Baseline API-end median | Current API-end median | Finding |
| --- | ---: | ---: | --- |
| PM Dashboard | 13,843 ms | 16,209.5 ms | One current GET clocks ended after 15,011 ms with zero bytes and `net::ERR_ABORTED`; the other pair was 14,076→15,158 ms. No observed long task. |
| PM AI inbox | 11,413 ms | 15,329.5 ms | Current pass 2 GET Case reports lasted 15,016 ms, zero bytes, `net::ERR_ABORTED`. Successful pass 1 was 11,423→10,532 ms. No observed long task. |
| PM Audit | 6,944.5 ms | 6,216 ms | Both builds retained six actual GETs; original slower median did not reproduce in aggregate. |
| Supervisor Audit | 7,206 ms | 6,179.5 ms | Both builds retained six actual GETs; original slower median did not reproduce in aggregate. |

The timeout observations match the existing Axios 15,000 ms limit (`src/api/client.ts`). They identify failed request paths, not whether Backend, network or client scheduling caused the delay. Failed diagnostic samples are not successful-data benchmarks. No service, concurrency, timeout or cache change is justified from these samples. Smaller slower medians on FIELD, profile, calendar and retention remain observations with two samples; they are not labeled proven FE regressions.

## R17–R19 independent work after navigation consolidation

- Inspected the retained 1920×1080 PM Reports and Supervisor Risk screenshots: real project KPI, map and segment table are visible. The old screenshot-tool timeout blocker is resolved for these captures. This does not accept all below-fold content or export workflows.
- Checked previously uncovered report aliases on current 4214: PM `risk-analytics`, Supervisor `reports`. Both mounted a real MapLibre canvas with no observed HTTP error or page alert. Alias screenshots at 1920, 1366 and 390 px plus the incremental result file are in `artifacts/roadguard-v2-r20/coverage/`.
- RPT-09 in both roles showed the exact unavailable-results message and unavailable KPI dashes; no fabricated zero-result acceptance. No validation run, annotation, export or training ZIP was created.
- At 1366 px, all four checked pages had no document-level horizontal overflow. At 390 px, Reports aliases had document width 523 px, RPT-09 PM 458 px and Supervisor 469 px. The shared sticky 224 px Sidebar consumes most of the viewport; the screenshots preserve the defect. This fails the narrow-layout part of B3. A responsive navigation redesign is pending, not hidden with overflow clipping or removal of navigation.

## Verification and remaining work

- Fresh `npx tsc --noEmit --pretty false --diagnostics`: exit 0.
- Fresh `node --test tests/*.test.mjs`: 37 passed, zero failed.
- Initial npm/PowerShell build invocation lost option flags and tried `ubuntu/index.html`: failed as an invocation error. Direct `node node_modules/vite/bin/vite.js build --mode ubuntu --outDir C:/Users/Admin/AppData/Local/Temp/roadguard-r20-final-verify`: exit 0, 2,168 modules; existing >500 kB warnings remain.
- R06 list projection is still blocked by the previously captured missing fields; existing evidence was reused.
- Occurrence write, role/account revocation, upload/resume, approved-label export, ZIP/checksum, repair/acceptance mutations and storage tests remain fixture-dependent. No supplied approved mutation fixture was identified. No business mutation, storage write, proxy or Backend change was made.
- R20 navigation consolidation is a partial checkpoint. The V2 ledger must retain `IMPLEMENTED_UNVERIFIED`; no group is promoted to PASS from this sweep alone.

NEXT=R19_NARROW_LAYOUT_AND_R20_BUSINESS_READY. Resolve the captured narrow shell/content overflow with preserved navigation; add explicit per-screen business-ready/error markers before measuring missing business-ready metrics. Revisit Supervisor projects' 404 response code and Supervisor proposals only when its timeout condition can be investigated with response/Backend evidence. Resume the existing fixture-dependent list when fixtures are supplied. Do not repeat accepted R16/R17/RPT-09 request reductions. Merge into `hoang` still requires user approval.

## Checkpoint continuation — 2026-12-02

- Added clean business-ready markers for PM/Supervisor Audit Trail, PM Risk Analytics and Supervisor Reports using 4225/4226. Audit retained `partial` source state with 271/272 visible rows. PM Risk selected DS2 and matched 14 KPI cards to the server metric count plus six segment rows in both builds. Supervisor Reports rendered nine project choices and the same KPI/segment state, while preserving the server's 403 export denial and 404 empty geometry response.
- Added `r06-fixed-seek-pm-6` with the same 100 → 105 second seek and Range `bytes=454230016-` in both builds. Current was faster after the first byte in this pair. The preceding pair showed the opposite direction, so the transport/decoder split remains unresolved.
- Raw rows are append-only in `artifacts/roadguard-r20-business-ready/samples.jsonl`. No source/API/permission change was made in this checkpoint.

NEXT=R06_MEDIA_DELIVERY_AND_R20_FULL_MATRIX. Continue proxy/Storage/decoder timing, fill remaining route markers and retain export, mutation, upload and ZIP gaps as fixture-dependent blockers.

## F5 continuation — 2026-12-02

Cặp F5 PM Risk Analytics và Supervisor Reports đã được append vào JSONL. PM Risk đạt marker sạch. Supervisor Reports giữ lỗi quyền export và một request bị hủy ở current, vì vậy chưa nâng nhóm.

NEXT=R06_MEDIA_DELIVERY_AND_R20_FULL_MATRIX.

## Targeted supplemental routes — 2026-12-02

Hai route Giám sát còn thiếu trong bảng navigation lịch sử đã được chạy riêng và giữ raw rows append-only trong `artifacts/roadguard-r20-business-ready/samples.jsonl`.

- `projects`: baseline hiện 9 thẻ sau 24.559 s với 49 GET, có 404 `road_geometry_submission_not_found`, GET `work-package` bị hủy và cảnh báo một phần dữ liệu. Current hiện 9 thẻ sau 12.329 s với 50 GET, có cùng 404 hình học rỗng nhưng không có request failure. Do baseline không sạch, không ghép cặp định lượng.
- `proposals`: baseline/current đều hiện 10 dòng, không HTTP error, timeout hoặc request failure. Mốc dữ liệu chính 48.855 → 38.427 ms, với 145 → 144 GET và 42 → 42 GET kế hoạch hạng mục. Đây là cặp bổ sung hợp lệ cho marker dữ liệu chính, không phải bằng chứng full Functional Ready.

Các lượt này dùng mode `document` trên 4213/4214. Bảng `ROADGUARD-R20-NAVIGATION.md` vẫn giữ nguyên ledger 76/80 cặp lịch sử, vì các mốc business-ready được lưu ở JSONL riêng và không được tráo vào số liệu `lastApiMs` cũ.

NEXT=R06_MEDIA_DELIVERY_AND_R20_FULL_MATRIX. Tiếp tục proxy/Storage/decoder timing và F5/warm markers. Giữ 404 hình học rỗng, lỗi hủy `work-package`, 403 export và các ca fixture-dependent làm evidence/blocker tương ứng.
