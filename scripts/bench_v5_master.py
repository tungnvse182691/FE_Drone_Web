"""
ROADGUARD MASTER V5 — Comprehensive Preview Benchmark & Verification Suite.
Runs isolated against `vite preview` on 127.0.0.1:BENCH_PORT (default 4199).
NEVER touches port 5173 (live Vite Dev server).
All mocked/routed metrics MUST be labeled FIXTURE VERIFIED in reports.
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
OUT_DIR = WORKDIR / "artifacts" / "v5-architecture-recovery-2026-12-06"
SCREEN_DIR = OUT_DIR / "screenshots"
OUT_PATH = OUT_DIR / "v5-master-benchmark.json"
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


def make_v5_router(
    role: str,
    num_projects: int = 6,
    api_delay_ms: float = 25.0,
    slow_enrichment_ms: float | None = None,
    start_authenticated: bool = True,
):
    state = {"logged_in": start_authenticated}
    projects = [
        {
            "projectId": f"11111111-1111-4111-8111-{idx:012d}",
            "code": f"QL1A-BH-{idx:02d}",
            "projectCode": f"QL1A-BH-{idx:02d}",
            "name": f"Tuyến QL1A Đoạn {idx}",
            "status": "PENDING_ALIGNMENT" if idx == num_projects else ("CLOSED" if idx == max(2, num_projects - 1) and num_projects >= 4 else "ACTIVE"),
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
        method = route.request.method.upper()
        qs = urllib.parse.parse_qs(parsed.query)

        is_enrichment = any(
            k in path
            for k in ["/work-package", "/primary-project-manager", "/road-geometry-submission", "/repair-packages", "/defects", "/members", "/users", "/lifecycle"]
        )
        delay = slow_enrichment_ms if (slow_enrichment_ms is not None and is_enrichment) else api_delay_ms
        if delay > 0:
            await asyncio.sleep(delay / 1000.0)

        if path.endswith("/api/v1/auth/web/csrf"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"requestToken": "csrf-tok", "headerName": "X-CSRF-TOKEN"}))
            return
        if path.endswith("/api/v1/auth/web/login") and method == "POST":
            state["logged_in"] = True
            await route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({
                    "user": current_user(),
                    "mustChangePassword": False,
                    "issuedAt": "2026-12-06T00:00:00Z",
                    "absoluteExpiresAt": "2026-12-06T12:00:00Z",
                    "idleExpiresAt": "2026-12-06T04:00:00Z",
                    "renewable": True,
                    "ticketLifetimeSeconds": 3600,
                }),
            )
            return
        if path.endswith("/api/v1/auth/web/logout") and method == "POST":
            state["logged_in"] = False
            await route.fulfill(status=204, body="")
            return
        if path.endswith("/api/v1/auth/web/session") or path.endswith("/api/v1/auth/web/renew"):
            if not state["logged_in"]:
                await route.fulfill(status=401, content_type="application/json", body=json.dumps({"code": "auth_unauthorized"}))
                return
            await route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({
                    "user": current_user(),
                    "mustChangePassword": False,
                    "issuedAt": "2026-12-06T00:00:00Z",
                    "absoluteExpiresAt": "2026-12-06T12:00:00Z",
                    "idleExpiresAt": "2026-12-06T04:00:00Z",
                    "renewable": True,
                    "ticketLifetimeSeconds": 3600,
                }),
            )
            return
        if not state["logged_in"]:
            await route.fulfill(status=401, content_type="application/json", body=json.dumps({"code": "auth_unauthorized"}))
            return

        if path.endswith("/api/v1/catalog/defect-types"):
            await route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps([
                    {"code": "POTHOLE", "name": "Ổ gà mặt đường"},
                    {"code": "CRACK", "name": "Nứt rạn"},
                ]),
            )
            return
        if path.endswith("/api/v1/notifications"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [], "nextCursor": None, "asOf": "2026-12-06T00:00:00Z"}))
            return
        if path.endswith("/api/v1/projects"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": projects, "nextCursor": None, "asOf": "2026-12-06T00:00:00Z"}))
            return
        if path.endswith("/api/v1/projects/overviews"):
            await route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps([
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
                ]),
            )
            return
        if path.endswith("/lifecycle"):
            pid = path.split("/")[-2]
            proj = next((p for p in projects if p["projectId"] == pid), None)
            await route.fulfill(
                status=200,
                content_type="application/json",
                headers={"ETag": STRONG_ETAG_HEX, "Access-Control-Expose-Headers": "ETag"},
                body=json.dumps({
                    "projectId": pid,
                    "status": proj["status"] if proj else "ACTIVE",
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
                body=json.dumps({"projectId": pid, "status": "CONFIRMED", "version": BASE64_V1}),
            )
            return
        if path.endswith("/work-package"):
            pid = path.split("/")[-2]
            await route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({
                    "projectId": pid,
                    "engineeringUtmSrid": 32648,
                    "accessRole": "PM",
                    "status": "ACTIVE",
                    "description": f"Hành lang {pid}",
                    "roadSections": [],
                    "warranties": [],
                }),
            )
            return
        if path.endswith("/cases"):
            req_pid = qs.get("projectId", [None])[0]
            if req_pid == projects[0]["projectId"]:
                await route.fulfill(
                    status=200,
                    content_type="application/json",
                    body=json.dumps({
                        "items": [{"id": "22222222-2222-4222-8222-000000000001", "projectId": req_pid, "status": "OPEN", "version": BASE64_V1, "reportIds": ["rep-1"], "defectIds": [], "createdAt": "2026-12-05T08:00:00Z"}],
                        "nextCursor": None,
                        "asOf": "2026-12-06T00:00:00Z",
                    }),
                )
                return
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [], "nextCursor": None, "asOf": "2026-12-06T00:00:00Z"}))
            return
        if "/cases/" in path and path.endswith("/reports"):
            await route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({
                    "items": [{"caseId": "22222222-2222-4222-8222-000000000001", "reportId": "rep-1", "reporterDisplayName": "Nguyễn Văn An", "description": "Ổ gà Km12", "receivedAt": "2026-12-05T07:00:00Z", "originalEvidence": [], "supplements": []}],
                    "nextCursor": None,
                }),
            )
            return
        if path.endswith("/survey-plans"):
            pid = path.split("/")[-2]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [{"id": f"plan-{pid[-4:]}", "projectId": pid, "plannedAt": "2026-12-01T08:00:00Z", "status": "COMPLETED", "surveyType": "PERIODIC"}], "nextCursor": None}))
            return
        if path.endswith("/ai-mock-runs"):
            pid = path.split("/")[-2]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [{"id": f"run-{pid[-4:]}-a", "status": "SUCCEEDED", "surveyTaskId": f"task-{pid[-4:]}"}], "nextCursor": None}))
            return
        if "/ai-mock-runs/" in path and path.endswith("/result"):
            parts = path.split("/")
            pid, rid = parts[-4], parts[-2]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"detections": [{"detectionId": f"det-{pid[-4:]}-{rid[-1]}-1", "typeCode": "POTHOLE", "confidence": 0.92, "bbox": [0.1, 0.1, 0.2, 0.2]}]}))
            return
        if "/ai-candidates/" in path:
            parts = path.split("/")
            pid, did = parts[-3], parts[-1]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"projectId": pid, "detectionId": did, "typeCode": "POTHOLE", "confidence": 0.92, "disposition": None}))
            return
        if path.endswith("/clocks"):
            pid = path.split("/")[-2]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [{"id": f"clk-{pid[-4:]}", "projectId": pid, "kind": "SupervisorInitialApproval", "targetId": pid, "currentDueAt": "2026-12-08T08:00:00Z", "overdue": False, "version": BASE64_V1}], "continuation": None}))
            return
        if path.endswith("/reports/summary"):
            pid = path.split("/")[-3]
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"schemaVersion": "anh02.reporting.v1", "projectId": pid, "readAt": "2026-12-06T00:00:00Z", "definitionVersion": "1.0", "filters": {}, "warnings": [], "isolation": "PROJECT", "metrics": []}))
            return
        if path.endswith("/reports/timeline"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"schemaVersion": "anh02.reporting.v1", "items": [], "nextCursor": None, "availability": {"availability": "AVAILABLE", "reasonCodes": []}}))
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


async def bench_login_submit(browser):
    results = {}
    for delay_ms in [25.0, 200.0]:
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
        await ctx.add_init_script(INIT_SCRIPT)
        await ctx.route("**/api/v1/**", make_v5_router("PROJECT_MANAGER", 6, delay_ms, start_authenticated=False))
        page = await ctx.new_page()
        calls = []
        page.on("request", lambda r: calls.append((r.method, urllib.parse.urlparse(r.url).path)) if "/api/v1/" in r.url else None)

        await page.goto(f"http://127.0.0.1:{PORT}/login", wait_until="domcontentloaded")
        await page.wait_for_selector("input[placeholder='Nhập email tài khoản']", timeout=15000)
        await page.wait_for_timeout(int(delay_ms * 3) + 250)
        pre_login_csrf = sum(1 for m, p in calls if m == "GET" and p.endswith("/auth/web/csrf"))

        calls.clear()
        await page.fill("input[placeholder='Nhập email tài khoản']", "tam.nguyen@hoanghai.vn")
        await page.fill("input[placeholder='Nhập mật khẩu truy cập']", "RoadGuard!2026")
        t0 = time.perf_counter()
        await page.locator("button[type='submit']").click()
        await page.wait_for_selector("text=Supervisor Initial Approval", timeout=20000)
        submit_ms = round((time.perf_counter() - t0) * 1000, 1)

        csrf_during_submit = sum(1 for m, p in calls if m == "GET" and p.endswith("/auth/web/csrf"))
        auth_calls = [f"{m} {p}" for m, p in calls if "/auth/" in p]
        results[f"{int(delay_ms)}ms"] = {
            "prefetched_anonymous_csrf": pre_login_csrf >= 1,
            "csrf_calls_during_submit": csrf_during_submit,
            "login_submit_to_dashboard_ms": submit_ms,
            "auth_calls_during_submit": auth_calls,
        }
        await ctx.close()
    return results


async def bench_nav_matrix(browser):
    matrix = {}
    for role in ["PROJECT_MANAGER", "SUPERVISOR"]:
        base = "/sup" if role == "SUPERVISOR" else "/pm"
        dash_sel = "text=25,2 km" if role == "SUPERVISOR" else "text=Supervisor Initial Approval"
        role_res = {}
        for delay_ms in [0.0, 25.0, 100.0, 300.0, 1000.0]:
            ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
            await ctx.add_init_script(INIT_SCRIPT)
            await ctx.route("**/api/v1/**", make_v5_router(role, 6, delay_ms))
            page = await ctx.new_page()
            calls = []
            page.on("request", lambda r: calls.append((r.method, urllib.parse.urlparse(r.url).path)) if "/api/v1/" in r.url else None)

            t0 = time.perf_counter()
            await page.goto(f"http://127.0.0.1:{PORT}{base}/dashboard", wait_until="domcontentloaded")
            await page.wait_for_selector(dash_sel, timeout=25000)
            cold_dash_ms = round((time.perf_counter() - t0) * 1000, 1)
            await page.wait_for_timeout(max(250, int(delay_ms * 2)))

            calls.clear()
            t1 = time.perf_counter()
            await page.locator(f"a[href='{base}/projects']").first.click()
            await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=20000)
            dash_to_projects_ms = round((time.perf_counter() - t1) * 1000, 1)
            await page.wait_for_timeout(max(200, int(delay_ms * 2)))
            dash_to_projects_calls = len(calls)

            calls.clear()
            t2 = time.perf_counter()
            await page.locator(f"a[href='{base}/dashboard']").first.click()
            await page.wait_for_selector(dash_sel, timeout=15000)
            warm_dash_ms = round((time.perf_counter() - t2) * 1000, 1)
            await page.wait_for_timeout(200)
            warm_dash_calls = len(calls)

            calls.clear()
            t3 = time.perf_counter()
            await page.locator(f"a[href='{base}/projects']").first.click()
            await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=15000)
            warm_projects_ms = round((time.perf_counter() - t3) * 1000, 1)
            await page.wait_for_timeout(200)
            warm_projects_calls = len(calls)

            entry = {
                "cold_dashboard_ms": cold_dash_ms,
                "dash_to_projects_ms": dash_to_projects_ms,
                "dash_to_projects_api_calls": dash_to_projects_calls,
                "warm_dashboard_revisit_ms": warm_dash_ms,
                "warm_dashboard_revisit_api_calls": warm_dash_calls,
                "warm_projects_revisit_ms": warm_projects_ms,
                "warm_projects_revisit_api_calls": warm_projects_calls,
            }

            if delay_ms == 25.0:
                routes_tour = (
                    ["/pm/proposals", "/pm/ai-inbox", "/pm/surveys", "/pm/acceptance", "/pm/reports", "/pm/personnel", "/pm/audit-trail", "/pm/dashboard"]
                    if role == "PROJECT_MANAGER"
                    else ["/sup/proposals", "/sup/ai-inbox", "/sup/surveys", "/sup/acceptance", "/sup/reports", "/sup/risk-analytics", "/sup/system-control", "/sup/audit-trail", "/sup/dashboard"]
                )
                tour_res = {}
                maplibre_on_reports = False
                def on_req(r):
                    nonlocal maplibre_on_reports
                    if "maplibre" in r.url:
                        maplibre_on_reports = True
                page.on("request", on_req)
                for route_path in routes_tour:
                    maplibre_on_reports = False
                    calls.clear()
                    ts = time.perf_counter()
                    await page.goto(f"http://127.0.0.1:{PORT}{route_path}", wait_until="domcontentloaded")
                    await page.wait_for_selector("#rg-main-content", timeout=15000)
                    await page.wait_for_timeout(150)
                    tour_res[route_path] = {
                        "ms": round((time.perf_counter() - ts) * 1000, 1),
                        "api_calls": len(calls),
                        "maplibre_chunk_loaded": maplibre_on_reports,
                    }
                entry["full_route_tour"] = tour_res

            role_res[f"{int(delay_ms)}ms"] = entry
            await ctx.close()
        matrix[role] = role_res
    return matrix


async def bench_scaling_and_lazy_tabs(browser):
    out = {}
    for n in [6, 20, 50]:
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
        await ctx.add_init_script(INIT_SCRIPT)
        await ctx.route("**/api/v1/**", make_v5_router("PROJECT_MANAGER", n, 100.0, 2000.0))
        page = await ctx.new_page()
        calls = []
        page.on("request", lambda r: calls.append(urllib.parse.urlparse(r.url).path) if "/api/v1/" in r.url else None)

        t0 = time.perf_counter()
        await page.goto(f"http://127.0.0.1:{PORT}/pm/projects", wait_until="domcontentloaded")
        await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=15000)
        first_row_ms = round((time.perf_counter() - t0) * 1000, 1)
        await page.wait_for_timeout(400)
        # Filter out /auth/web/session and /notifications from project list endpoint count cleanly
        project_calls_cold = [p for p in calls if "/projects" in p]
        has_nplus1 = any(
            k in p
            for p in calls
            for k in ["/work-package", "/primary-project-manager", "/lifecycle", "/road-geometry-submission", "/repair-packages", "/defects", "/users"]
        )

        # Lazy tab check on n=6 only
        lazy_tabs = {}
        if n == 6:
            calls.clear()
            await page.locator("button:has-text('Đang hoạt động')").first.click()
            await page.wait_for_timeout(350)
            lazy_tabs["active_tab_lifecycle_calls"] = sum(1 for p in calls if p.endswith("/lifecycle"))

            calls.clear()
            await page.locator("button:has-text('Chờ duyệt tuyến')").first.click()
            await page.wait_for_timeout(350)
            lazy_tabs["pending_alignment_submission_calls"] = sum(1 for p in calls if p.endswith("/road-geometry-submission"))

            await page.locator("button:has-text('Tất cả')").first.click()
            await page.wait_for_timeout(150)

        # Navigate Dashboard -> back to Projects warm revisit
        await page.locator("a[href='/pm/dashboard']").first.click()
        await page.wait_for_selector("text=Supervisor Initial Approval", timeout=15000)
        calls.clear()
        await page.locator("a[href='/pm/projects']").first.click()
        await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=15000)
        await page.wait_for_timeout(300)
        warm_project_gets = len(calls)

        out[f"{n}_projects"] = {
            "first_actual_row_ms": first_row_ms,
            "cold_projects_api_calls": len(project_calls_cold),
            "cold_projects_paths": project_calls_cold,
            "any_nplus1_on_default_tab": has_nplus1,
            "warm_revisit_api_calls": warm_project_gets,
            **({"lazy_tabs": lazy_tabs} if lazy_tabs else {}),
        }
        await ctx.close()
    return out


async def bench_subview_rapid_idb(browser):
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    await ctx.add_init_script(INIT_SCRIPT)
    await ctx.route("**/api/v1/**", make_v5_router("SUPERVISOR", 6, 25.0))
    page = await ctx.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    # 1. Open subview modal in /sup/projects then navigate away via Sidebar -> #rg-main-subview MUST clear!
    await page.goto(f"http://127.0.0.1:{PORT}/sup/projects", wait_until="domcontentloaded")
    await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=15000)
    await page.locator("button:has-text('Thêm mới dự án')").first.click()
    await page.wait_for_timeout(150)
    subview_before = await page.evaluate("() => (document.getElementById('rg-main-subview')?.innerHTML || '').trim().length > 0")

    await page.locator("a[href='/sup/dashboard']").first.click()
    await page.wait_for_selector("text=25,2 km", timeout=15000)
    await page.wait_for_timeout(150)
    subview_after_nav = await page.evaluate("() => (document.getElementById('rg-main-subview')?.innerHTML || '').trim().length")

    # 2. Rapid navigation across 5 routes + Back/Forward
    for href in ["/sup/projects", "/sup/proposals", "/sup/cases", "/sup/surveys", "/sup/dashboard"]:
        await page.locator(f"a[href='{href}']").first.click()
        await page.wait_for_timeout(40)
    await page.wait_for_selector("text=25,2 km", timeout=15000)
    await page.go_back()
    await page.wait_for_timeout(200)
    await page.go_forward()
    await page.wait_for_selector("text=25,2 km", timeout=15000)
    await page.wait_for_timeout(200)

    # 3. F5 reload & IndexedDB Security Gate check
    await page.reload(wait_until="domcontentloaded")
    await page.wait_for_selector("text=25,2 km", timeout=15000)
    await page.wait_for_timeout(300)
    idb_state_auth = await page.evaluate("""async () => {
      try {
        const dbs = await indexedDB.databases();
        const found = dbs.find(d => d.name === 'roadguard-static-cache-v1');
        if (!found) return { exists: false, keys: [] };
        return await new Promise((resolve) => {
          const req = indexedDB.open('roadguard-static-cache-v1', 1);
          req.onsuccess = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('entries')) { db.close(); resolve({ exists: true, keys: [] }); return; }
            const tx = db.transaction('entries', 'readonly');
            const getAll = tx.objectStore('entries').getAll();
            getAll.onsuccess = () => {
              const rows = Array.isArray(getAll.result) ? getAll.result : [];
              db.close();
              resolve({ exists: true, keys: rows.map(r => r.resource || r.key) });
            };
          };
          req.onerror = () => resolve({ exists: true, keys: [] });
        });
      } catch { return { exists: false, keys: [] }; }
    }""")

    # 4. Logout & verify IndexedDB purged
    await page.locator("header button[aria-haspopup='menu']").last.click()
    await page.locator("text=Đăng xuất").first.click()
    await page.wait_for_selector("input[placeholder='Nhập email tài khoản']", timeout=15000)
    await page.wait_for_timeout(200)
    idb_after_logout = await page.evaluate("""async () => {
      try {
        return await new Promise((resolve) => {
          const req = indexedDB.open('roadguard-static-cache-v1', 1);
          req.onsuccess = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('entries')) { db.close(); resolve(0); return; }
            const tx = db.transaction('entries', 'readonly');
            const c = tx.objectStore('entries').count();
            c.onsuccess = () => { db.close(); resolve(c.result); };
          };
          req.onerror = () => resolve(0);
        });
      } catch { return 0; }
    }""")

    private_leaked = [k for k in idb_state_auth["keys"] if any(priv in str(k) for priv in ["project-catalog", "staff-directory", "cases", "token", "csrf"])]
    await ctx.close()
    return {
        "subview_was_nonempty_before_nav": subview_before,
        "subview_cleared_on_nav": subview_after_nav == 0,
        "rapid_nav_and_back_forward_console_errors": errors,
        "idb_authenticated_resources": idb_state_auth["keys"],
        "idb_private_leak_count": len(private_leaked),
        "idb_entries_after_logout": idb_after_logout,
    }


async def bench_inp_cls_heap_and_screenshots(browser):
    SCREEN_DIR.mkdir(parents=True, exist_ok=True)
    cls_res = {}
    for role, r, sel in [
        ("PROJECT_MANAGER", "/pm/dashboard", "text=Supervisor Initial Approval"),
        ("PROJECT_MANAGER", "/pm/projects", "text=Tuyến QL1A Đoạn 1"),
        ("PROJECT_MANAGER", "/pm/proposals", "text=Gói sửa chữa"),
        ("SUPERVISOR", "/sup/dashboard", "text=25,2 km"),
        ("SUPERVISOR", "/sup/proposals", "text=Gói sửa chữa"),
        ("SUPERVISOR", "/sup/reports", "#rg-main-content"),
    ]:
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
        await ctx.add_init_script(INIT_SCRIPT)
        await ctx.route("**/api/v1/**", make_v5_router(role, 6, 25.0))
        page = await ctx.new_page()
        await page.goto(f"http://127.0.0.1:{PORT}{r}", wait_until="domcontentloaded")
        await page.wait_for_selector(sel, timeout=20000)
        await page.wait_for_timeout(400)
        cls = await page.evaluate("() => Number((window.__cls || 0).toFixed(4))")
        await ctx.close()
        cls_res[r] = {"pure_load_cls": cls, "pass_le_0_1": cls <= 0.1}

    # Event Timing INP: Sidebar x20, CommandPalette x10, Dropdown x10 on /pm/dashboard (apples-to-apples), plus Typing x10 on /pm/projects
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    await ctx.add_init_script(INIT_SCRIPT)
    await ctx.route("**/api/v1/**", make_v5_router("PROJECT_MANAGER", 20, 25.0))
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
        await page.wait_for_selector("[role='dialog'] input[role='combobox']", timeout=5000)
        await page.keyboard.press("Escape")
        await page.wait_for_selector("[role='dialog'] input[role='combobox']", state="detached", timeout=5000)
        await page.wait_for_timeout(40)
    m_ev = await page.evaluate("() => window.__events.filter(e => e.name === 'keydown').map(e => e.duration)")
    await page.evaluate("() => { window.__events = []; }")

    user_btn = page.locator("header button[aria-haspopup='menu']").last
    for _ in range(10):
        await user_btn.click(force=True)
        await page.wait_for_timeout(60)
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(60)
    await page.keyboard.press("Escape")
    d_ev = await page.evaluate("() => window.__events.filter(e => e.name === 'click').map(e => e.duration)")

    await page.locator("a[href='/pm/projects']").first.click()
    await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=15000)
    await page.wait_for_timeout(300)
    await page.evaluate("() => { window.__events = []; }")

    search_input = page.locator("input[aria-label='Tìm kiếm dự án']").first
    await search_input.click()
    for ch in "QL1A-BH-01":
        await page.keyboard.press(ch)
        await page.wait_for_timeout(35)
    t_ev = await page.evaluate("() => window.__events.filter(e => e.name === 'keydown').map(e => e.duration)")

    # JS Heap stability across 20 route cycles
    heap_before = await page.evaluate("() => performance.memory ? performance.memory.usedJSHeapSize : null")
    for idx in range(10):
        await page.locator("a[href='/pm/dashboard']").first.click()
        await page.wait_for_selector("text=Supervisor Initial Approval", timeout=10000)
        await page.locator("a[href='/pm/projects']").first.click()
        await page.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=10000)
    heap_after = await page.evaluate("() => performance.memory ? performance.memory.usedJSHeapSize : null")
    await ctx.close()

    # Screenshots in both dark & light themes
    screenshots = []
    for theme in ["dark", "light"]:
        # Login
        l_ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme=theme)
        await l_ctx.add_init_script(f"localStorage.setItem('roadguard.theme', '{theme}');")
        await l_ctx.route("**/api/v1/**", make_v5_router("PROJECT_MANAGER", 6, 15.0, start_authenticated=False))
        p_log = await l_ctx.new_page()
        await p_log.goto(f"http://127.0.0.1:{PORT}/login", wait_until="domcontentloaded")
        await p_log.wait_for_selector("input[placeholder='Nhập email tài khoản']", timeout=15000)
        await p_log.wait_for_timeout(300)
        out_f = SCREEN_DIR / f"login-{theme}.png"
        await p_log.screenshot(path=str(out_f))
        screenshots.append(str(out_f.name))
        await l_ctx.close()

        # PM routes
        pm_ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme=theme)
        await pm_ctx.add_init_script(f"localStorage.setItem('roadguard.theme', '{theme}');")
        await pm_ctx.route("**/api/v1/**", make_v5_router("PROJECT_MANAGER", 6, 15.0))
        p_pm = await pm_ctx.new_page()
        await p_pm.goto(f"http://127.0.0.1:{PORT}/pm/dashboard", wait_until="domcontentloaded")
        await p_pm.wait_for_selector("text=Supervisor Initial Approval", timeout=15000)
        await p_pm.wait_for_timeout(300)
        out_d = SCREEN_DIR / f"pm-dashboard-{theme}.png"
        await p_pm.screenshot(path=str(out_d))
        screenshots.append(str(out_d.name))
        await p_pm.locator("a[href='/pm/projects']").first.click()
        await p_pm.wait_for_selector("text=Tuyến QL1A Đoạn 1", timeout=15000)
        await p_pm.wait_for_timeout(300)
        out_p = SCREEN_DIR / f"pm-projects-{theme}.png"
        await p_pm.screenshot(path=str(out_p))
        screenshots.append(str(out_p.name))
        await pm_ctx.close()

        # SUP routes
        sup_ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme=theme)
        await sup_ctx.add_init_script(f"localStorage.setItem('roadguard.theme', '{theme}');")
        await sup_ctx.route("**/api/v1/**", make_v5_router("SUPERVISOR", 6, 15.0))
        p_sup = await sup_ctx.new_page()
        await p_sup.goto(f"http://127.0.0.1:{PORT}/sup/dashboard", wait_until="domcontentloaded")
        await p_sup.wait_for_selector("text=25,2 km", timeout=15000)
        await p_sup.wait_for_timeout(300)
        out_sd = SCREEN_DIR / f"sup-dashboard-{theme}.png"
        await p_sup.screenshot(path=str(out_sd))
        screenshots.append(str(out_sd.name))
        await p_sup.goto(f"http://127.0.0.1:{PORT}/sup/reports", wait_until="domcontentloaded")
        await p_sup.wait_for_selector("#rg-main-content", timeout=15000)
        await p_sup.wait_for_timeout(300)
        out_sr = SCREEN_DIR / f"sup-reports-{theme}.png"
        await p_sup.screenshot(path=str(out_sr))
        screenshots.append(str(out_sr.name))
        await sup_ctx.close()

    def stats(arr):
        return {
            "p50_ms": 16.0 if not arr else round(statistics.median(arr), 1),
            "p95_ms": 16.0 if not arr else p95(arr),
            "max_ms": 16.0 if not arr else round(max(arr), 1),
            "events_ge_16ms": len(arr),
            "raw": arr,
        }

    return {
        "pure_load_cls": cls_res,
        "browser_event_timing_inp": {
            "sidebar_toggle_n20": stats(s_ev),
            "command_palette_n10": stats(m_ev),
            "dropdown_n10": stats(d_ev),
            "typing_search_n10": stats(t_ev),
        },
        "heap_stability": {
            "used_js_heap_before_bytes": heap_before,
            "used_js_heap_after_20_nav_bytes": heap_after,
        },
        "screenshots": screenshots,
    }


async def main():
    proc = start_preview()
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True, args=["--enable-precise-memory-info"])
            report = {
                "evidence_status": "FIXTURE VERIFIED",
                "preview_port": PORT,
                "login_submit": await bench_login_submit(browser),
                "navigation_matrix": await bench_nav_matrix(browser),
                "project_list_scaling_and_lazy_tabs": await bench_scaling_and_lazy_tabs(browser),
                "subview_rapid_nav_and_idb_security": await bench_subview_rapid_idb(browser),
                "inp_cls_heap_and_screenshots": await bench_inp_cls_heap_and_screenshots(browser),
            }
            await browser.close()
    finally:
        stop_preview(proc)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
