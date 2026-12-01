# R20 — Navigation evidence checkpoint

Date: 2026-12-01. Source target: `b9b6f00`; baseline `b549799`. Production Ubuntu, Chrome headless, 1920×1080, default browser cache, 45 s window, 1 s GET idle. Baseline port 4213; current port 4214. The initial log used current port 4212 (older build); those current samples are excluded. Backend revision was not independently verified.

**Timing limitation:** `lastApiMs` is the final recorded API resource responseEnd relative to navigation. It is not time to visible main data, First Business Data, Functional Ready or Full Ready. `firstHeadingMs` only measures a heading. All business-ready values remain unmeasured. API counts come from Resource Timing (non-image API resources); the legacy logs do not retain HTTP methods or failed requests. Treat these as the runner’s GET proxy, not an independently audited exact critical-GET count.

Pair key: role + route + pass. Use the first valid sample for each build; keep all errors and duplicates in the raw logs and exclusion ledger. Require rendered/recognized role warning, no timeout, zero pending API, no recorded HTTP/request error, timing/count present. FastTrack Supervisor’s exact PM-only policy warning is verified in source and is accepted only when captured verbatim by the retry. HTTP 404 samples remain partial; they are not silently accepted.

Two pairs per route are exploratory. Faster/slower describes the observed median, not a statistically established regression or acceptance. Parentheses show min–max; all times are ms.

| Role | Route | Pairs / 2 | API end before | API end after | API count before | API count after | Observation |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| pm | acceptance | 2 | 31061.5 (30478–31645) | 18272.5 (18194–18351) | 66 (66–66) | 66 (66–66) | faster |
| pm | ai-inbox | 2 | 10860.5 (10560–11161) | 15738 (9553–21923) | 34 (34–34) | 33 (33–33) | slower |
| pm | alignment | 2 | 15865.5 (15353–16378) | 14717.5 (14129–15306) | 35 (35–35) | 30 (30–30) | faster |
| pm | audit-trail | 2 | 5129 (5004–5254) | 6606.5 (5808–7405) | 6 (6–6) | 6 (6–6) | slower |
| pm | dashboard | 2 | 12409 (11859–12959) | 22412.5 (19381–25444) | 62 (62–62) | 61 (61–61) | slower |
| pm | fast-track | 2 | 34330 (33573–35087) | 35367.5 (34983–35752) | 45 (45–45) | 45 (45–45) | slower |
| pm | field-tasks | 2 | 6623.5 (6582–6665) | 6812 (6558–7066) | 21 (21–21) | 21 (21–21) | slower |
| pm | notifications | 2 | 3519.5 (3034–4005) | 3474.5 (2840–4109) | 5 (5–5) | 4 (4–4) | faster |
| pm | offline | 2 | 3224 (3191–3257) | 3584 (3577–3591) | 4 (4–4) | 4 (4–4) | slower |
| pm | personnel | 2 | 3043 (2989–3097) | 3204 (3073–3335) | 9 (9–9) | 9 (9–9) | slower |
| pm | profile | 2 | 4884 (4588–5180) | 3815 (3727–3903) | 6 (6–6) | 5 (5–5) | faster |
| pm | project-detail | 2 | 11399 (11184–11614) | 9055 (9000–9110) | 19 (19–19) | 17 (17–17) | faster |
| pm | projects | 2 | 6979 (6960–6998) | 6712 (6454–6970) | 19 (19–19) | 19 (19–19) | faster |
| pm | proposals | 2 | 25538.5 (24307–26770) | 20290.5 (18880–21701) | 69 (69–69) | 69 (69–69) | faster |
| pm | repair-batches/assign | 2 | 23842 (23715–23969) | 11393 (10873–11913) | 26 (26–26) | 26 (26–26) | faster |
| pm | reports | 2 | 6102 (5938–6266) | 5111.5 (4946–5277) | 9 (9–9) | 9 (9–9) | faster |
| pm | research-validation | 2 | 12303.5 (11799–12808) | 6796 (6615–6977) | 18 (18–18) | 18 (18–18) | faster |
| pm | retention | 2 | 3190 (2862–3518) | 3387.5 (3122–3653) | 7 (7–7) | 6 (6–6) | slower |
| pm | rpt-09 | 2 | 5646 (5333–5959) | 3757 (3718–3796) | 10 (10–10) | 6 (6–6) | faster |
| pm | surveys | 2 | 3027.5 (2841–3214) | 3194.5 (2978–3411) | 9 (9–9) | 9 (9–9) | slower |
| pm | surveys/create | 2 | 2562 (2529–2595) | 2437.5 (2226–2649) | 3 (3–3) | 3 (3–3) | faster |
| sup | acceptance | 2 | 37027 (33848–40206) | 33370 (30308–36432) | 130 (130–130) | 130 (130–130) | faster |
| sup | alignment | 2 | 17300.5 (14767–19834) | 14681 (13930–15432) | 34 (34–34) | 29 (29–29) | faster |
| sup | audit-trail | 2 | 5452 (5101–5803) | 6120.5 (5280–6961) | 6 (6–6) | 6 (6–6) | slower |
| sup | cases | 2 | 24227 (23987–24467) | 21942 (21677–22207) | 86 (86–86) | 85 (85–85) | faster |
| sup | dashboard | 2 | 6425 (6314–6536) | 6323.5 (5916–6731) | 18 (18–18) | 18 (18–18) | faster |
| sup | fast-track | 2 | 34633 (33059–36207) | 34507 (33829–35185) | 39 (39–39) | 39 (39–39) | faster |
| sup | field-tasks | 2 | 6661.5 (6424–6899) | 7108 (6606–7610) | 22 (22–22) | 22 (22–22) | slower |
| sup | notifications | 2 | 3266 (3222–3310) | 3296 (3198–3394) | 7 (7–7) | 7 (7–7) | slower |
| sup | offline | 2 | 4136 (4127–4145) | 3801.5 (3640–3963) | 6 (6–6) | 6 (6–6) | faster |
| sup | personnel | 2 | 3924 (3674–4174) | 3758 (3553–3963) | 12 (12–12) | 12 (12–12) | faster |
| sup | profile | 2 | 3627.5 (3493–3762) | 3922.5 (3818–4027) | 5 (5–5) | 5 (5–5) | slower |
| sup | project-detail | 2 | 10938 (10224–11652) | 10149.5 (10081–10218) | 21 (21–21) | 19 (19–19) | faster |
| sup | projects | 0 | — | — | — | — | insufficient evidence |
| sup | proposals | 0 | — | — | — | — | insufficient evidence |
| sup | research-validation | 2 | 11420 (10770–12070) | 6651 (6142–7160) | 14 (14–14) | 14 (14–14) | faster |
| sup | risk-analytics | 2 | 6751 (6677–6825) | 5630 (5508–5752) | 9 (9–9) | 9 (9–9) | faster |
| sup | rpt-09 | 2 | 4123 (3629–4617) | 3002 (2656–3348) | 6 (6–6) | 4 (4–4) | faster |
| sup | surveys | 2 | 5447 (5341–5553) | 5217 (4652–5782) | 17 (17–17) | 17 (17–17) | faster |
| sup | system-control | 2 | 4244.5 (4219–4270) | 4206.5 (4095–4318) | 10 (10–10) | 10 (10–10) | faster |

Raw rows: 246. Valid pairs: 76 / 80. Route/role groups with two pairs: 38 / 40.

## Missing pairs

- sup/projects: pass 1: baseline, current; pass 2: baseline, current
- sup/proposals: pass 1: baseline, current; pass 2: baseline

## Files

- `ROADGUARD-R20-PAIRS.csv`: exact samples and source line references.
- `artifacts/roadguard-v2-r20/checkpoint.json`: hashes, full metric summaries and exclusions.
- `artifacts/roadguard-v2-r20/groups/`: saved independently per role/route.
- Rebuild with `python tools/analyze-r20.py`; resume missing/error measurements with `node tools/benchmark-r20-resume.mjs`. Never overwrite the original logs.
