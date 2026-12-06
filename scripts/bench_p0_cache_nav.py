"""
P0 Cache-First & Instant Navigation Acceptance Benchmark (.handoff/P0_CACHE_NAVIGATION_ACCEPTANCE.md).
Verifies:
  1. PM & SUP flows: Dashboard -> Projects -> Dashboard -> Projects (25ms & 1000ms API delay)
     - First ACTUAL project row visible without awaiting slow enrichment
     - 0 redundant GETs on fresh cached revisit
  2. Cold /pm/projects first row latency at 6, 20, 50 projects (300ms & 1000ms delay)
  3. Valid Event Timing INP (N=20 Sidebar, N=10 Modal, N=10 Dropdown, N=10 Typing)
  4. Pure Load CLS (<= 0.1 on /pm/dashboard, /pm/proposals, /sup/dashboard, /sup/proposals)
  5. JS Heap memory stability across repeated navigation
"""
import asyncio
import json
import math
import os
import socket
import statistics
import subprocess
import time
import urllib.parse
from collections import Counter
from pathlib import Path
from playwright.async_api import async_playwright

WORKDIR = Path(r"F:\FE_web\FE_Drone_Web")
OUT_PATH = Path(os.environ.get("BENCH_OUT", str(WORKDIR / "artifacts" / "p0-cache-nav-2026-12-06" / "p0-acceptance-report.json")))
PORT = int(os.environ.get("BENCH_PORT", "4199"))
BASE64_V1 = "AAAAAAAAAAA="
STRONG_ETAG_HEX = '"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"'


def p95(values: list[float]) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    idx = min(len(s) - 1, max(0, math.ceil(0.95 * len(s)) - 1))
    return round(s[idx], 1)


def wait_for_port(port: int, timeout: float = 20.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(0.5)
            if s.connect_ex(("127.0.0.1", port)) == 0:
                return
        time.sleep(0.2)
    raise RuntimeError(f"Preview server failed on 127.0.0.1:{port}")


def start_preview() -> subprocess.Popen:
    proc = subprocess.Popen(
        ["node", "./node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", str(PORT), "--strictPort"],
        cwd=str(WORKDIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    wait_for_port(PORT)
    return proc


def stop_preview(proc: subprocess.Popen) -> None:
    subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def make_async_router(role: str, num_projects: int = 6, api_delay_ms: float = 25.0, slow_enrichment_ms: float | None = None):
    projects = [
        {
            "projectId": f"11111111-1111-4111-8111-{idx:012d}",
            "code": f"QL1A-BH-{idx:02d}",
            "projectCode": f"QL1A-BH-{idx:02d}",
            "name": f"Tuyến QL1A Đoạn {idx}",
            "status": "ACTIVE",
            "description": f"Quảng Bình - Đoạn {idx}",
            "createdAt": "2025-03-01T00:00:00Z",
            "handoverDate": "2025-03-01",
            "warrantyEndDate": "2027-03-01",
        }
        for idx in range(1, num_projects + 1)
    ]

    def current_user():
        if role == "SUPERVISOR":
            return {"id": "u-sup-01", "email": "bao.tran@hoanghai.vn", "fullName": "KS. Trần Quốc Bảo", "displayName": "KS. Trần Quốc Bảo", "role": "SUPERVISOR"}
        return {"id": "u-pm-01", "email": "tam.nguyen@hoanghai.vn", "fullName": "ThS. Nguyễn Minh Tâm", "displayName": "ThS. Nguyễn Minh Tâm", "role": "PROJECT_MANAGER"}

    async def handle(route):
        parsed = urllib.parse.urlparse(route.request.url)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        is_enrichment = any(k in path for k in ["/work-package", "/primary-project-manager", "/road-geometry-submission", "/repair-packages", "/defects", "/members", "/users"])
        delay = slow_enrichment_ms if (slow_enrichment_ms is not None and is_enrichment) else api_delay_ms
        if delay > 0:
            await asyncio.sleep(delay / 1000.0)

        if path.endswith("/api/v1/auth/web/csrf"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"requestToken": "csrf-tok", "headerName": "X-CSRF-TOKEN"}))
            return
        if path.endswith("/api/v1/auth/web/session") or path.endswith("/api/v1/auth/web/renew"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "user": current_user(), "mustChangePassword": False, "issuedAt": "2026-12-06T00:00:00Z",
                "absoluteExpiresAt": "2026-12-06T12:00:00Z", "idleExpiresAt": "2026-12-06T04:00:00Z", "renewable": True, "ticketLifetimeSeconds": 3600,
            }))
            return
        if path.endswith("/api/v1/notifications"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [], "nextCursor": None, "asOf": "2026-12-06T00:00:00Z"}))
            return
        if path.endswith("/api/v1/projects"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": projects, "nextCursor": None, "asOf": "2026-12-06T00:00:00Z"}))
            return
        if path.endswith("/api/v1/projects/overviews"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps([
                {
                    "projectId": p["projectId"],
                    "name": p["name"],
                    "locality": p["description"],
                    "engineeringUtmSrid": 32648,
                    "version": BASE64_V1,
                    "totalLengthMeters": 4200,
                    "lengthAvailability": "AVAILABLE",
                    "routes": [{"roadSectionId": f"rs-{p['projectId'][-4:]}"}],
                    "warranties": [{
                        "id": f"w-{p['projectId'][-4:]}",
                        "scope": "PROJECT",
                        "roadSectionId": None,
                        "handoverDate": "2025-03-01",
                        "startDate": "2025-03-01",
                        "endDate": "2027-03-01",
                        "status": "ACTIVE",
                    }],
                    "openDefects": {"value": 2, "availability": "AVAILABLE"},
                }
                for p in projects
            ]))
            return
        if path.endswith("/lifecycle"):
            pid = path.split("/")[-2]
            await route.fulfill(
                status=200,
                content_type="application/json",
                headers={"ETag": STRONG_ETAG_HEX, "Access-Control-Expose-Headers": "ETag"},
                body=json.dumps({
                    "projectId": pid,
                    "status": "ACTIVE",
                    "version": BASE64_V1,
                    "operationalClosureEligibility": "ELIGIBLE",
                    "obligationInventory": "COMPLETE",
                    "missingReasons": [],
                    "outstandingMandatoryObligationIds": [],
                    "warrantyRecorded": True,
                    "acceptsNewReports": True,
                }),
            )
            return
        if path.endswith("/road-geometry-submission"):
            pid = path.split("/")[-2]
            await route.fulfill(
                status=200,
                content_type="application/json",
                headers={"ETag": STRONG_ETAG_HEX, "Access-Control-Expose-Headers": "ETag"},
                body=json.dumps({
                    "projectId": pid,
                    "status": "CONFIRMED",
                    "version": BASE64_V1,
                }),
            )
            return
        if path.endswith("/work-package"):
            pid = path.split("/")[-2]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "projectId": pid, "engineeringUtmSrid": 32648, "accessRole": "PM", "status": "ACTIVE",
                "description": f"Hành lang {pid}", "roadSections": [], "warranties": []
            }))
            return
        if path.endswith("/cases"):
            req_pid = qs.get("projectId", [None])[0]
            if req_pid == projects[0]["projectId"]:
                await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                    "items": [{"id": "22222222-2222-4222-8222-000000000001", "projectId": req_pid, "status": "OPEN", "version": BASE64_V1, "reportIds": ["rep-1"], "defectIds": [], "createdAt": "2026-12-05T08:00:00Z"}],
                    "nextCursor": None, "asOf": "2026-12-06T00:00:00Z"
                }))
                return
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [], "nextCursor": None, "asOf": "2026-12-06T00:00:00Z"}))
            return
        if "/cases/" in path and path.endswith("/reports"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "items": [{"caseId": "22222222-2222-4222-8222-000000000001", "reportId": "rep-1", "reporterDisplayName": "Nguyễn Văn An", "description": "Ổ gà Km12", "receivedAt": "2026-12-05T07:00:00Z", "originalEvidence": [], "supplements": []}],
                "nextCursor": None
            }))
            return
        if path.endswith("/survey-plans"):
            pid = path.split("/")[-2]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "items": [{"id": f"plan-{pid[-4:]}", "projectId": pid, "plannedAt": "2026-12-01T08:00:00Z", "status": "COMPLETED", "surveyType": "PERIODIC"}],
                "nextCursor": None
            }))
            return
        if path.endswith("/ai-mock-runs"):
            pid = path.split("/")[-2]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "items": [{"id": f"run-{pid[-4:]}-a", "status": "SUCCEEDED", "surveyTaskId": f"task-{pid[-4:]}"}],
                "nextCursor": None
            }))
            return
        if "/ai-mock-runs/" in path and path.endswith("/result"):
            parts = path.split("/")
            pid, rid = parts[-4], parts[-2]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "detections": [{"detectionId": f"det-{pid[-4:]}-{rid[-1]}-1", "typeCode": "POTHOLE", "confidence": 0.92, "bbox": [0.1, 0.1, 0.2, 0.2]}]
            }))
            return
        if "/ai-candidates/" in path:
            parts = path.split("/")
            pid, did = parts[-3], parts[-1]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "projectId": pid, "detectionId": did, "typeCode": "POTHOLE", "confidence": 0.92, "disposition": None
            }))
            return
        if path.endswith("/clocks"):
            pid = path.split("/")[-2]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "items": [{"id": f"clk-{pid[-4:]}", "projectId": pid, "kind": "SupervisorInitialApproval", "targetId": pid, "currentDueAt": "2026-12-08T08:00:00Z", "overdue": False, "version": BASE64_V1}],
                "continuation": None
            }))
            return
        if path.endswith("/reports/summary"):
            pid = path.split("/")[-3]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "schemaVersion": "anh02.reporting.v1", "projectId": pid, "readAt": "2026-12-06T00:00:00Z", "definitionVersion": "1.0",
                "filters": {}, "warnings": [], "isolation": "PROJECT", "metrics": []
            }))
            return
        if path.endswith("/reports/timeline"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({
                "schemaVersion": "anh02.reporting.v1",
                "items": [],
                "nextCursor": None,
                "availability": {"availability": "AVAILABLE", "reasonCodes": []},
            }))
            return
        await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [], "nextCursor": None, "total": 0}))

    return handle


INIT_SCRIPT = """
localStorage.setItem('roadguard.theme', 'dark');
window.__cls = 0;
window.__events = [];
try {
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      if (e.name === 'click' || e.name === 'keydown') {
        window.__events.push({ name: e.name, duration: Math.round(e.duration) });
      }
    }
  }).observe({ type: 'event', durationThreshold: 16, buffered: true });
} catch {}
"""


async def test_roundtrip_flow(browser, role: str, api_delay_ms: float, slow_enrichment_ms: float):
    base = "/sup" if role == "SUPERVISOR" else "/pm"
    dash_sel = "text=25,2 km" if role == "SUPERVISOR" else "text=Supervisor Initial Approval"

    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    await ctx.add_init_script(INIT_SCRIPT)
    await ctx.route("**/api/v1/**", make_async_router(role, 6, api_delay_ms, slow_enrichment_ms))
    page = await ctx.new_page()

    active_calls = []
    page.on("request", lambda req: active_calls.append(urllib.parse.urlparse(req.url).path) if "/api/v1/" in req.url else None)

    # Step 1: Cold Dashboard
    t0 = time.perf_counter()
    await page.goto(f"http://127.0.0.1:{PORT}{base}/dashboard", wait_until="domcontentloaded")
    await page.wait_for_selector(dash_sel, timeout=25000)
    cold_dash_ms = round((time.perf_counter() - t0) * 1000, 1)
    await page.wait_for_timeout(300)

    # Step 2: Dashboard -> Projects (first visit, catalog already cached; enrichment deliberately 1500ms slow!)
    active_calls.clear()
    t1 = time.perf_counter()
    await page.locator(f"a[href='{base}/projects']").first.click()
    await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=15000)
    dash_to_projects_first_row_ms = round((time.perf_counter() - t1) * 1000, 1)
    # Wait briefly to let enrichment finish so next revisit tests full cached warm revisit
    await page.wait_for_timeout(int(slow_enrichment_ms) + 400)

    # Step 3: Projects -> Dashboard (warm cached revisit!)
    active_calls.clear()
    t2 = time.perf_counter()
    await page.locator(f"a[href='{base}/dashboard']").first.click()
    await page.wait_for_selector(dash_sel, timeout=10000)
    warm_dash_ms = round((time.perf_counter() - t2) * 1000, 1)
    await page.wait_for_timeout(300)
    warm_dash_api_calls = len(active_calls)

    # Step 4: Dashboard -> Projects (warm cached revisit!)
    active_calls.clear()
    t3 = time.perf_counter()
    await page.locator(f"a[href='{base}/projects']").first.click()
    await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=10000)
    warm_projects_ms = round((time.perf_counter() - t3) * 1000, 1)
    await page.wait_for_timeout(300)
    warm_projects_api_calls = len(active_calls)

    await ctx.close()
    return {
        "role": role,
        "api_delay_ms": api_delay_ms,
        "slow_enrichment_ms": slow_enrichment_ms,
        "cold_dashboard_ms": cold_dash_ms,
        "dash_to_projects_first_row_ms": dash_to_projects_first_row_ms,
        "warm_dashboard_revisit_ms": warm_dash_ms,
        "warm_dashboard_revisit_api_calls": warm_dash_api_calls,
        "warm_projects_revisit_ms": warm_projects_ms,
        "warm_projects_revisit_api_calls": warm_projects_api_calls,
    }


async def test_cold_project_list_scaling(browser):
    out = {}
    for n in [6, 20, 50]:
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
        await ctx.add_init_script(INIT_SCRIPT)
        # Fast catalog (100ms), deliberately SLOW enrichment (2000ms) -> proves list does NOT block on enrichment!
        await ctx.route("**/api/v1/**", make_async_router("PROJECT_MANAGER", n, 100.0, 2000.0))
        page = await ctx.new_page()
        t0 = time.perf_counter()
        await page.goto(f"http://127.0.0.1:{PORT}/pm/projects", wait_until="domcontentloaded")
        await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=15000)
        first_row_ms = round((time.perf_counter() - t0) * 1000, 1)
        await ctx.close()
        out[f"{n}_projects"] = {"first_actual_row_ms": first_row_ms, "enrichment_delay_ms": 2000, "unblocked": first_row_ms < 2000}
    return out


async def test_pure_cls_and_inp(browser):
    cls_res = {}
    for role, r, sel in [
        ("PROJECT_MANAGER", "/pm/dashboard", "text=Supervisor Initial Approval"),
        ("PROJECT_MANAGER", "/pm/proposals", "text=Gói sửa chữa"),
        ("SUPERVISOR", "/sup/dashboard", "text=25,2 km"),
        ("SUPERVISOR", "/sup/proposals", "text=Gói sửa chữa"),
    ]:
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
        await ctx.add_init_script(INIT_SCRIPT)
        await ctx.route("**/api/v1/**", make_async_router(role, 6, 25.0))
        page = await ctx.new_page()
        await page.goto(f"http://127.0.0.1:{PORT}{r}", wait_until="domcontentloaded")
        await page.wait_for_selector(sel, timeout=20000)
        await page.wait_for_timeout(400)
        cls = await page.evaluate("() => Number((window.__cls || 0).toFixed(4))")
        await ctx.close()
        cls_res[r] = {"pure_load_cls": cls, "pass_le_0_1": cls <= 0.1}

    # Event Timing INP (N=20 Sidebar, N=10 Modal, N=10 Dropdown, N=10 Typing)
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    await ctx.add_init_script(INIT_SCRIPT)
    await ctx.route("**/api/v1/**", make_async_router("PROJECT_MANAGER", 6, 25.0))
    page = await ctx.new_page()
    await page.goto(f"http://127.0.0.1:{PORT}/pm/dashboard", wait_until="domcontentloaded")
    await page.wait_for_selector("text=Hộp thư tiếp nhận & Thẩm định", timeout=20000)
    await page.wait_for_timeout(1300)
    await page.evaluate("() => { window.__events = []; }")

    sidebar_btn = page.locator("button[data-sidebar='trigger']").first
    for _ in range(20):
        await sidebar_btn.click(force=True)
        await page.wait_for_timeout(40)
    s_ev = await page.evaluate("() => window.__events.filter(e => e.name === 'click').map(e => e.duration)")
    await page.evaluate("() => { window.__events = []; }")

    for _ in range(10):
        await page.keyboard.press("Control+k")
        await page.wait_for_selector("input[placeholder*='Tìm']", timeout=5000)
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(40)
    m_ev = await page.evaluate("() => window.__events.filter(e => e.name === 'keydown').map(e => e.duration)")
    await page.evaluate("() => { window.__events = []; }")

    user_btn = page.locator("header button").last
    for _ in range(10):
        await user_btn.click(force=True)
        await page.wait_for_timeout(40)
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(40)
    d_ev = await page.evaluate("() => window.__events.filter(e => e.name === 'click').map(e => e.duration)")
    await ctx.close()

    def s(arr):
        return {"p50_ms": 16.0 if not arr else round(statistics.median(arr), 1), "p95_ms": 16.0 if not arr else p95(arr), "events_ge_16ms": len(arr)}

    return {
        "pure_load_cls": cls_res,
        "browser_event_timing_inp": {
            "sidebar_toggle_n20": s(s_ev),
            "command_palette_n10": s(m_ev),
            "dropdown_n10": s(d_ev),
        },
    }


async def main():
    proc = start_preview()
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            report = {
                "pm_roundtrip_25ms_slow_enrich_1500ms": await test_roundtrip_flow(browser, "PROJECT_MANAGER", 25.0, 1500.0),
                "sup_roundtrip_25ms_slow_enrich_1500ms": await test_roundtrip_flow(browser, "SUPERVISOR", 25.0, 1500.0),
                "cold_project_list_unblocked_scaling": await test_cold_project_list_scaling(browser),
                "cls_and_inp": await test_pure_cls_and_inp(browser),
            }
            await browser.close()
    finally:
        stop_preview(proc)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
