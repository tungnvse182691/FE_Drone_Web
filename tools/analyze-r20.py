"""Rebuild the R20 navigation checkpoint without altering source logs."""
import csv
import hashlib
import json
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'artifacts/roadguard-v2-r20'
SOURCES = ['r20-navigation.jsonl', 'r20-navigation-resumed.jsonl', 'r20-navigation-retry.jsonl']
WARNING = 'Chính sách và số liệu khiếm khuyết gốc hiện chỉ PM đọc được. Giám sát xem hạng mục sửa chữa và xác nhận độ phủ tại đây.'
rows = []
hashes = {}
for source in SOURCES:
    path = OUT / source
    if not path.exists():
        continue
    raw = path.read_bytes()
    hashes[source] = hashlib.sha256(raw).hexdigest()
    for line, text in enumerate(raw.decode('utf-8-sig').splitlines(), 1):
        if text.strip():
            rows.append(dict(json.loads(text), source=source, line=line))


def reasons(row):
    result = []
    if row['build'] == 'current' and row['source'] == SOURCES[0]:
        result.append('older current preview 4212; target is 4214')
    expected_warning = (row['role'] == 'sup' and row['route'] == 'fast-track'
                        and row.get('alertText') == [WARNING])
    expected_empty = row['role'] == 'pm' and row['route'] == 'surveys/create' and row.get('emptyCreateScope') is True
    if row['state'] != 'rendered' and not expected_warning and not expected_empty:
        result.append(row['state'])
    if row.get('measureTimeout'):
        result.append('45s/navigation timeout')
    if row.get('pendingApi') != 0:
        result.append('pending or unmeasured GET')
    if row.get('httpErrors'):
        result.append('HTTP error; partial source')
    if row.get('requestFailures'):
        result.append('failed GET')
    if row.get('acceptanceReadError'):
        result.append('acceptance list read error outside role=alert')
    if row['role'] == 'sup' and row['route'] == 'acceptance' and row.get('api') == 50:
        result.append('unverified count divergence 50 vs 130; no DOM list-success evidence')
    if not isinstance(row.get('lastApiMs'), (float, int)) or not row.get('api'):
        result.append('missing timing/count')
    return result


def stats(values):
    return {'median': median(values), 'min': min(values), 'max': max(values)} if values else None


selected = {}
for row in rows:
    # First valid measurement wins. Later failures never erase earlier evidence.
    if not reasons(row):
        selected.setdefault((row['role'], row['route'], row['pass'], row['build']), row)

groups = []
pairs = []
for role, route in sorted({(r['role'], r['route']) for r in rows}):
    group_pairs = []
    missing = []
    for run in (1, 2):
        before = selected.get((role, route, run, 'baseline'))
        after = selected.get((role, route, run, 'current'))
        if before and after:
            pair = {'role': role, 'route': route, 'pass': run,
                    'beforeMs': before['lastApiMs'], 'afterMs': after['lastApiMs'],
                    'beforeApi': before['api'], 'afterApi': after['api'],
                    'beforeRef': f"{before['source']}:{before['line']}",
                    'afterRef': f"{after['source']}:{after['line']}"}
            pairs.append(pair)
            group_pairs.append((before, after))
        else:
            missing.append({'pass': run, 'builds': [b for b, r in [('baseline', before), ('current', after)] if not r]})
    group = {'role': role, 'route': route, 'pairedSamples': len(group_pairs), 'missing': missing,
             'businessDataVisibleMs': None, 'functionalReadyMs': None}
    for side, index in [('before', 0), ('after', 1)]:
        group[side] = {metric: stats([pair[index][metric] for pair in group_pairs if isinstance(pair[index].get(metric), (float, int))])
                       for metric in ['lastApiMs', 'api', 'duplicateApi', 'apiBytes', 'scriptBytes',
                                      'apiTtfbMs', 'apiBeforeSendMs', 'navigationTtfbMs', 'cls',
                                      'longTaskCount', 'longTaskTotalMs', 'heapBytes', 'firstHeadingMs']}
    if group_pairs:
        a = group['after']['lastApiMs']['median']
        b = group['before']['lastApiMs']['median']
        group['changePct'] = round((a / b - 1) * 100, 1)
        group['observation'] = 'faster' if a < b else 'slower' if a > b else 'equal'
    else:
        group['observation'] = 'insufficient evidence'
    groups.append(group)
    # Persist each role/route independently for interrupted sessions.
    group_path = OUT / 'groups' / (role + '-' + route.replace('/', '-') + '.json')
    group_path.parent.mkdir(exist_ok=True)
    group_path.write_text(json.dumps(group, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

checkpoint = {'sourceSha256': hashes, 'rawRows': len(rows), 'pairedSamples': len(pairs),
              'excluded': [{'source': r['source'], 'line': r['line'], 'role': r['role'], 'route': r['route'],
                            'build': r['build'], 'pass': r['pass'], 'reasons': reasons(r)} for r in rows if reasons(r)],
              'groups': groups}
(OUT / 'checkpoint.json').write_text(json.dumps(checkpoint, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
with (ROOT / 'reports/ROADGUARD-R20-PAIRS.csv').open('w', newline='', encoding='utf-8') as f:
    writer = csv.DictWriter(f, fieldnames=['role', 'route', 'pass', 'beforeMs', 'afterMs', 'beforeApi', 'afterApi', 'beforeRef', 'afterRef'])
    writer.writeheader()
    writer.writerows(pairs)


def cell(value):
    if value is None:
        return '—'
    return f"{value['median']:g} ({value['min']:g}–{value['max']:g})"


report = ['# R20 — Navigation evidence checkpoint', '',
          'Date: 2026-12-01. Source target: `b9b6f00`; baseline `b549799`. Production Ubuntu, Chrome headless, 1920×1080, default browser cache, 45 s window, 1 s GET idle. Baseline port 4213; current port 4214. The initial log used current port 4212 (older build); those current samples are excluded. Backend revision was not independently verified.', '',
          '**Timing limitation:** `lastApiMs` is the final recorded API resource responseEnd relative to navigation. It is not time to visible main data, First Business Data, Functional Ready or Full Ready. `firstHeadingMs` only measures a heading. All business-ready values remain unmeasured. API counts come from Resource Timing (non-image API resources); the legacy logs do not retain HTTP methods or failed requests. Treat these as the runner’s GET proxy, not an independently audited exact critical-GET count.', '',
          'Pair key: role + route + pass. Use the first valid sample for each build; keep all errors and duplicates in the raw logs and exclusion ledger. Require rendered/recognized role warning, no timeout, zero pending API, no recorded HTTP/request error, timing/count present. FastTrack Supervisor’s exact PM-only policy warning is verified in source and is accepted only when captured verbatim by the retry. HTTP 404 samples remain partial; they are not silently accepted.', '',
          'Two pairs per route are exploratory. Faster/slower describes the observed median, not a statistically established regression or acceptance. Parentheses show min–max; all times are ms.', '',
          '| Role | Route | Pairs / 2 | API end before | API end after | API count before | API count after | Observation |',
          '| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |']
for g in groups:
    report.append(f"| {g['role']} | {g['route']} | {g['pairedSamples']} | {cell(g['before']['lastApiMs'])} | {cell(g['after']['lastApiMs'])} | {cell(g['before']['api'])} | {cell(g['after']['api'])} | {g['observation']} |")
report += ['', f"Raw rows: {len(rows)}. Valid pairs: {len(pairs)} / 80. Route/role groups with two pairs: {sum(g['pairedSamples'] == 2 for g in groups)} / {len(groups)}.", '',
           '## Missing pairs', '']
for g in groups:
    if g['missing']:
        report.append(f"- {g['role']}/{g['route']}: " + '; '.join(f"pass {m['pass']}: {', '.join(m['builds'])}" for m in g['missing']))
report += ['', '## Files', '',
           '- `ROADGUARD-R20-PAIRS.csv`: exact samples and source line references.',
           '- `artifacts/roadguard-v2-r20/checkpoint.json`: hashes, full metric summaries and exclusions.',
           '- `artifacts/roadguard-v2-r20/groups/`: saved independently per role/route.',
           '- Rebuild with `python tools/analyze-r20.py`; resume missing/error measurements with `node tools/benchmark-r20-resume.mjs`. Never overwrite the original logs.', '']
(ROOT / 'reports/ROADGUARD-R20-NAVIGATION.md').write_text('\n'.join(report), encoding='utf-8')
print(json.dumps({'rows': len(rows), 'pairs': len(pairs), 'fullGroups': sum(g['pairedSamples'] == 2 for g in groups), 'missing': [{k: g[k] for k in ['role', 'route', 'missing']} for g in groups if g['missing']]}))
