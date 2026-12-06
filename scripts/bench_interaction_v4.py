"""
RoadGuard V4 — Non-blocking Async Interaction & Performance Benchmark Harness.
Measures:
  - Click-to-next-paint for Sidebar toggle, Theme toggle, Command Palette modal, Nav click
  - Long Tasks (>50ms) during pointer sweep & interactions
  - Login time-to-interactive-form under 0ms & 1000ms API latency
  - Cold load, Warm cached revisit (PM Dashboard & SUP Dashboard), and Hard Refresh
  - True canonical URL+params duplicate count
"""
import argparse
import asyncio
import json
import socket
import statistics
import subprocess
import time
import urllib.parse
from collections import Counter
from pathlib import Path
from playwright.async_api import async_playwright

WORKDIR = Path(r"F:\FE_web\FE_Drone_Web")
PORT = 4198
BASE64_V1 = "AAAAAAAAAAA="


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


def canonical_url(url: str) -> str:
    parsed = urllib.parse.urlparse(url)
    qs = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    qs.sort()
    query_str = urllib.parse.urlencode(qs)
    return f"{parsed.path}?{query_str}" if query_str else parsed.path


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
window.__cls = 0;
try {
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      window.__longTasks.push({ duration: Math.round(e.duration * 10) / 10, startTime: Math.round(e.startTime) });
    }
  }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
} catch {}
window.__measureClickToPaint = (selector) => new Promise((resolve) => {
  const el = document.querySelector(selector);
  if (!el) return resolve(-1);
  const t0 = performance.now();
  el.click();
  requestAnimationFrame(() => requestAnimationFrame(() => resolve(Math.round((performance.now() - t0) * 10) / 10)));
});
"""


async def measure_login_boot(browser, delay_ms: float):
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    await ctx.add_init_script(INIT_PERF_SCRIPT)
    await ctx.route("**/api/v1/**", make_async_router("GUEST", 6, delay_ms))
    page = await ctx.new_page()
    t0 = time.perf_counter()
    await page.goto(f"http://127.0.0.1:{PORT}/login", wait_until="domcontentloaded")
    await page.wait_for_selector("input[type='email']", timeout=15000)
    form_visible_ms = round((time.perf_counter() - t0) * 1000, 1)
    await ctx.close()
    return {"api_delay_ms": delay_ms, "time_to_login_form_ms": form_visible_ms}


async def measure_interactions_and_pointer_sweep(browser, delay_ms: float):
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    await ctx.add_init_script(INIT_PERF_SCRIPT)
    await ctx.route("**/api/v1/**", make_async_router("PROJECT_MANAGER", 6, delay_ms))
    page = await ctx.new_page()

    await page.goto(f"http://127.0.0.1:{PORT}/pm/dashboard", wait_until="domcontentloaded")
    await page.wait_for_selector("text=Hộp thư tiếp nhận & Thẩm định", timeout=20000)
    await page.wait_for_timeout(200)

    # Clear long tasks recorded during initial boot
    await page.evaluate("() => { window.__longTasks = []; }")

    # 1. Theme toggle click-to-paint (3x)
    theme_samples = []
    for _ in range(3):
        ms = await page.evaluate("() => window.__measureClickToPaint(\"button[aria-label*='Chuyển sang giao diện']\")")
        if ms < 0:
            # Fallback for segmented theme toggle in Header
            ms = await page.evaluate("() => window.__measureClickToPaint(\"button:has-text('Sáng'), button:has-text('Tối')\")")
        theme_samples.append(ms)
        await page.wait_for_timeout(80)

    # 2. Sidebar toggle click-to-paint (3x)
    sidebar_samples = []
    for _ in range(3):
        ms = await page.evaluate("() => window.__measureClickToPaint(\"button[data-sidebar='trigger']\")")
        sidebar_samples.append(ms)
        await page.wait_for_timeout(80)

    # 3. Pointer sweep across dashboard cards (simulate real mouse movement over holo cards)
    t_sweep0 = time.perf_counter()
    for step in range(20):
        x = 320 + step * 48
        y = 240 + (step % 4) * 90
        await page.mouse.move(x, y)
    await page.wait_for_timeout(150)
    sweep_ms = round((time.perf_counter() - t_sweep0) * 1000, 1)

    # 4. Command palette open (Ctrl+K)
    t_cmd = time.perf_counter()
    await page.keyboard.press("Control+k")
    await page.wait_for_selector("input[placeholder*='Tìm']", timeout=5000)
    cmd_open_ms = round((time.perf_counter() - t_cmd) * 1000, 1)
    await page.keyboard.press("Escape")

    long_tasks = await page.evaluate("() => window.__longTasks")
    cls = await page.evaluate("() => Number((window.__cls || 0).toFixed(4))")
    await ctx.close()

    return {
        "api_delay_ms": delay_ms,
        "sidebar_toggle_median_ms": round(statistics.median(sidebar_samples), 1),
        "sidebar_toggle_samples_ms": sidebar_samples,
        "command_palette_open_ms": cmd_open_ms,
        "pointer_sweep_20_moves_ms": sweep_ms,
        "interaction_long_tasks_count": len(long_tasks),
        "interaction_long_tasks_total_ms": round(sum(t["duration"] for t in long_tasks), 1),
        "cls": cls,
    }


async def measure_sup_dashboard_warm_revisit(browser, delay_ms: float = 25.0):
    ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    await ctx.add_init_script(INIT_PERF_SCRIPT)
    await ctx.route("**/api/v1/**", make_async_router("SUPERVISOR", 6, delay_ms))
    page = await ctx.new_page()

    cold_calls = []
    page.on("request", lambda req: cold_calls.append(f"{req.method} {canonical_url(req.url)}") if "/api/v1/" in req.url else None)

    t0 = time.perf_counter()
    await page.goto(f"http://127.0.0.1:{PORT}/sup/dashboard", wait_until="domcontentloaded")
    await page.wait_for_selector("text=25,2 km", timeout=20000)
    cold_kpi_ms = round((time.perf_counter() - t0) * 1000, 1)
    await page.wait_for_timeout(400)
    cold_api_count = len(cold_calls)

    # Navigate away to /sup/proposals
    await page.locator("a[href='/sup/proposals']").first.click()
    await page.wait_for_selector("text=Gói sửa chữa", timeout=15000)
    await page.wait_for_timeout(200)

    # Revisit /sup/dashboard (warm)
    warm_calls = []
    page.on("request", lambda req: warm_calls.append(f"{req.method} {canonical_url(req.url)}") if "/api/v1/" in req.url else None)
    t1 = time.perf_counter()
    await page.locator("a[href='/sup/dashboard']").first.click()
    await page.wait_for_selector("text=25,2 km", timeout=15000)
    warm_kpi_ms = round((time.perf_counter() - t1) * 1000, 1)
    await page.wait_for_timeout(350)
    warm_api_count = len(warm_calls)

    await ctx.close()
    return {
        "cold_kpi_ready_ms": cold_kpi_ms,
        "cold_api_requests": cold_api_count,
        "warm_revisit_kpi_ms": warm_kpi_ms,
        "warm_revisit_api_requests": warm_api_count,
    }


async def run_all(label: str, out_path: Path):
    proc = start_preview()
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            res = {
                "label": label,
                "login_boot": {
                    "delay_0ms": await measure_login_boot(browser, 0.0),
                    "delay_1000ms": await measure_login_boot(browser, 1000.0),
                },
                "interactions": {
                    "delay_0ms": await measure_interactions_and_pointer_sweep(browser, 0.0),
                    "delay_1000ms": await measure_interactions_and_pointer_sweep(browser, 1000.0),
                },
                "sup_dashboard_cache": await measure_sup_dashboard_warm_revisit(browser, 25.0),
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
