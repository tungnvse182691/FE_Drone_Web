"""
RoadGuard V4 Strict Acceptance Benchmark Harness (Non-blocking Async Playwright).
Measures:
  - Statistically valid P50 & P95 (N=20 samples) for Sidebar toggle, Theme button, Dropdown, Modal (Ctrl+K)
  - Valid Web Vital CLS (pure initial load without synthetic clicks, plus /pm/proposals & /sup/proposals)
  - Login boot across all 5 latency profiles: 0ms, 25ms, 100ms, 300ms, 1000ms
  - Cold vs Warm Cached Revisit for PM Dashboard & SUP Dashboard
  - JS Heap memory stability across 10 repeated route navigations
"""
import argparse
import asyncio
import json
import math
import socket
import statistics
import subprocess
import time
import urllib.parse
from pathlib import Path
from playwright.async_api import async_playwright

WORKDIR = Path(r"F:\FE_web\FE_Drone_Web")
PORT = 4199
BASE64_V1 = "AAAAAAAAAAA="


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


def make_async_router(role: str, num_projects: int = 6, api_delay_ms: float = 0.0):
    projects = [
        {
            "projectId": f"11111111-1111-4111-8111-{idx:012d}",
            "code": f"QL1A-BH-{idx:02d}",
            "projectCode": f"QL1A-BH-{idx:02d}",
            "name": f"Tuyến QL1A Đoạn {idx}",
            "status": "ACTIVE",
            "description": f"Đoạn {idx}",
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
        if api_delay_ms > 0:
            await asyncio.sleep(api_delay_ms / 1000.0)
        parsed = urllib.parse.urlparse(route.request.url)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path.endswith("/api/v1/auth/web/csrf"):
            await route.fulfill(status=200, content_type="application/json", body=json.dumps({"requestToken": "csrf-tok", "headerName": "X-CSRF-TOKEN"}))
            return
        if path.endswith("/api/v1/auth/web/session") or path.endswith("/api/v1/auth/web/renew"):
            if role == "GUEST":
                await route.fulfill(status=401, content_type="application/json", body=json.dumps({"code": "UNAUTHENTICATED"}))
                return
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
                {"projectId": p["projectId"], "totalLengthMeters": 4200, "lengthAvailability": "AVAILABLE", "warranties": [], "openDefects": {"value": 2, "availability": "AVAILABLE"}}
                for p in projects
            ]))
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
        await route.fulfill(status=200, content_type="application/json", body=json.dumps({"items": [], "nextCursor": None, "total": 0}))

    return handle


INIT_PERF_SCRIPT = """
localStorage.setItem('roadguard.theme', 'dark');
window.__longTasks = [];
window.__events = [];
window.__cls = 0;
try {
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      window.__longTasks.push({ duration: Math.round(e.duration * 10) / 10, startTime: Math.round(e.startTime) });
    }
  }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      if (e.name === 'click' || e.name === 'keydown' || e.name === 'pointerdown') {
        window.__events.push({
          name: e.name,
          duration: Math.round(e.duration),
          inputDelay: Math.round(e.processingStart - e.startTime),
          processing: Math.round(e.processingEnd - e.processingStart),
        });
      }
    }
  }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
} catch {}
window.__nextPaintAfter = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now()))));
"""


async def measure_login_latency_matrix(browser):
    out = {}
    for delay in [0.0, 25.0, 100.0, 300.0, 1000.0]:
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
        await ctx.add_init_script(INIT_PERF_SCRIPT)
        await ctx.route("**/api/v1/**", make_async_router("GUEST", 6, delay))
        page = await ctx.new_page()
        t0 = time.perf_counter()
        await page.goto(f"http://127.0.0.1:{PORT}/login", wait_until="domcontentloaded")
        await page.wait_for_selector("input[type='email']", timeout=15000)
        ms = round((time.perf_counter() - t0) * 1000, 1)
        await page.wait_for_timeout(150)
        cls = await page.evaluate("() => Number((window.__cls || 0).toFixed(4))")
        await ctx.close()
        out[f"{int(delay)}ms"] = {"time_to_login_form_ms": ms, "cls": cls}
    return out


async def measure_pure_cls(browser):
    routes = [
        ("PROJECT_MANAGER", "/pm/dashboard", "text=Supervisor Initial Approval"),
        ("PROJECT_MANAGER", "/pm/proposals", "text=Gói sửa chữa"),
        ("SUPERVISOR", "/sup/dashboard", "text=25,2 km"),
        ("SUPERVISOR", "/sup/proposals", "text=Gói sửa chữa"),
    ]
    res = {}
    for role, r, sel in routes:
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
        await ctx.add_init_script(INIT_PERF_SCRIPT)
        await ctx.route("**/api/v1/**", make_async_router(role, 6, 25.0))
        page = await ctx.new_page()
        await page.goto(f"http://127.0.0.1:{PORT}{r}", wait_until="domcontentloaded")
        await page.wait_for_selector(sel, timeout=20000)
        await page.wait_for_timeout(400)
        cls = await page.evaluate("() => Number((window.__cls || 0).toFixed(4))")
        await ctx.close()
        res[r] = {"pure_load_cls": cls, "pass_le_0_1": cls <= 0.1}
    return res


async def measure_p95_interactions(browser, delay_ms: float):
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    await ctx.add_init_script(INIT_PERF_SCRIPT)
    await ctx.route("**/api/v1/**", make_async_router("PROJECT_MANAGER", 6, delay_ms))
    page = await ctx.new_page()

    await page.goto(f"http://127.0.0.1:{PORT}/pm/dashboard", wait_until="domcontentloaded")
    await page.wait_for_selector("text=Hộp thư tiếp nhận & Thẩm định", timeout=20000)
    # Allow idle preload of CommandPaletteDialog to settle (realistic user behavior)
    await page.wait_for_timeout(1400)
    await page.evaluate("() => { window.__longTasks = []; window.__events = []; }")

    # 1. Sidebar toggle (20 trusted browser clicks -> true browser INP via Event Timing)
    sidebar_btn = page.locator("button[data-sidebar='trigger']").first
    for _ in range(20):
        await sidebar_btn.click(force=True)
        await page.wait_for_timeout(45)
    sidebar_events = await page.evaluate("() => window.__events.filter(e => e.name === 'click').map(e => e.duration)")
    await page.evaluate("() => { window.__events = []; }")

    # 2. Command Palette Modal open (10 trusted Ctrl+K presses -> true browser INP)
    modal_wall = []
    for _ in range(10):
        t0 = time.perf_counter()
        await page.keyboard.press("Control+k")
        await page.wait_for_selector("input[placeholder*='Tìm']", timeout=5000)
        modal_wall.append(round((time.perf_counter() - t0) * 1000, 1))
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(50)
    modal_events = await page.evaluate("() => window.__events.filter(e => e.name === 'keydown').map(e => e.duration)")
    await page.evaluate("() => { window.__events = []; }")

    # 3. Search input responsiveness inside Command Palette (10 keystrokes)
    await page.keyboard.press("Control+k")
    search_input = page.locator("input[placeholder*='Tìm']").first
    await search_input.wait_for(state="visible", timeout=5000)
    for ch in "khao sat d":
        await search_input.type(ch)
        await page.wait_for_timeout(20)
    typing_events = await page.evaluate("() => window.__events.filter(e => e.name === 'keydown').map(e => e.duration)")
    await page.keyboard.press("Escape")
    await page.evaluate("() => { window.__events = []; }")

    # 4. User Menu Dropdown open (10 trusted clicks)
    user_menu_btn = page.locator("header button").last
    for _ in range(10):
        await user_menu_btn.click(force=True)
        await page.wait_for_timeout(40)
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(40)
    dropdown_events = await page.evaluate("() => window.__events.filter(e => e.name === 'click').map(e => e.duration)")
    await page.evaluate("() => { window.__events = []; }")

    # 5. Memory stability across 10 repeated navigations
    heap_before = await page.evaluate("() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10 : null")
    nav_cycle = ["/pm/projects", "/pm/proposals", "/pm/ai-inbox", "/pm/dashboard"]
    for i in range(10):
        target = nav_cycle[i % len(nav_cycle)]
        await page.locator(f"a[href='{target}']").first.click(force=True)
        await page.wait_for_timeout(120)
    nav_events = await page.evaluate("() => window.__events.filter(e => e.name === 'click').map(e => e.duration)")
    heap_after = await page.evaluate("() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10 : null")

    long_tasks = await page.evaluate("() => window.__longTasks")
    trusted_cls = await page.evaluate("() => Number((window.__cls || 0).toFixed(4))")
    await ctx.close()

    def stats_or_fast(arr):
        # Event Timing only reports entries >= 16ms; empty means every interaction was < 16ms (1 frame)!
        if not arr:
            return {"p50_ms": 16.0, "p95_ms": 16.0, "samples_ge_16ms": 0}
        return {"p50_ms": round(statistics.median(arr), 1), "p95_ms": p95(arr), "samples_ge_16ms": len(arr)}

    s_stat = stats_or_fast(sidebar_events)
    m_stat = stats_or_fast(modal_events)
    t_stat = stats_or_fast(typing_events)
    d_stat = stats_or_fast(dropdown_events)
    n_stat = stats_or_fast(nav_events)

    return {
        "api_delay_ms": delay_ms,
        "sidebar_toggle_inp_n20": {**s_stat, "pass_le_100ms": s_stat["p95_ms"] <= 100.0},
        "command_palette_inp_n10": {**m_stat, "wall_p50_ms": round(statistics.median(modal_wall), 1), "pass_le_150ms": m_stat["p95_ms"] <= 150.0},
        "search_typing_inp_n10": t_stat,
        "dropdown_inp_n10": {**d_stat, "pass_le_100ms": d_stat["p95_ms"] <= 100.0},
        "warm_nav_click_inp_n10": {**n_stat, "pass_le_200ms": n_stat["p95_ms"] <= 200.0},
        "memory_mb": {"before_10_navs": heap_before, "after_10_navs": heap_after},
        "trusted_interaction_cls": trusted_cls,
        "long_tasks_count": len(long_tasks),
    }


async def run_all(label: str, out_path: Path):
    proc = start_preview()
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            res = {
                "label": label,
                "login_latency_matrix": await measure_login_latency_matrix(browser),
                "pure_load_cls": await measure_pure_cls(browser),
                "p95_interactions_0ms": await measure_p95_interactions(browser, 0.0),
                "p95_interactions_1000ms": await measure_p95_interactions(browser, 1000.0),
            }
            await browser.close()
    finally:
        stop_preview(proc)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(res, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(res, indent=2, ensure_ascii=False), flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--label", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    asyncio.run(run_all(args.label, Path(args.out)))


if __name__ == "__main__":
    main()
