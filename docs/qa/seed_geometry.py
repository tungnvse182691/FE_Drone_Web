"""Prepare isolated QA projects via the web-cookie API. Run with --apply only.
RG_{SUP,PM} point to UTF-8 password files. RG_{SUP,PM}_EMAIL identify the users.
RG_SEED_STATE optionally overrides the external checkpoint. Keep it for retries.
No mission commands, direct DB access, cleanup, or changes to completed projects.
"""
import argparse
import hashlib
import json
import os
import re
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

import requests

ROOT = Path(__file__).resolve().parents[2]
API = "https://roadguardsystem.tail79aea8.ts.net/api/v1"
STATE = Path(os.getenv("RG_SEED_STATE", Path.home() / ".roadguard-qa" / "geometry-ids.json")).resolve()
STAGES = {"R1": "Chưa lập hình học", "R2": "Chờ duyệt hình học",
          "R3": "Đã duyệt, chờ phân đoạn", "R4": "Đã công bố, chờ giao bay",
          "AUTO": "Kiểm thử giao bay"}
PM_ROLES = {"PM", "PROJECT_MANAGER"}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def save(state):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2), encoding="utf-8")
    tmp.replace(STATE)


def identify(data, field):
    return str(uuid.UUID(data[field]))


def checked(response):
    if not 200 <= response.status_code < 300:
        try:
            code = response.json().get("code", "")
        except (ValueError, AttributeError):
            code = ""
        code = code if re.fullmatch(r"[A-Za-z0-9_]{1,80}", str(code)) else ""
        raise RuntimeError(f"HTTP {response.status_code} {code}")
    return response


def etag(response):
    value = response.headers.get("ETag")
    require(value and value.startswith('"') and value.endswith('"'), "Missing strong ETag")
    return value


class Web:
    def __init__(self, role):
        self.session = requests.Session()
        self.session.trust_env = False
        self.csrf()
        credentials = {"email": os.environ[f"RG_{role}_EMAIL"],
                       "password": Path(os.environ[f"RG_{role}"]).read_text("utf-8-sig").rstrip("\r\n")}
        self.call("POST", "/auth/web/login", json=credentials)
        self.csrf()
        info = self.get("/auth/web/session").json()
        roles = {"SUPERVISOR"} if role == "SUP" else PM_ROLES
        require(info["user"]["role"] in roles and info["mustChangePassword"] is False, "Wrong role or restricted login")
        self.uid = identify(info["user"], "id")

    def csrf(self):
        token = self.get("/auth/web/csrf").json()
        self.session.headers["X-CSRF-TOKEN"] = token["requestToken"]

    def call(self, method, path, **kwargs):
        try:
            return checked(self.session.request(method, API + path, allow_redirects=False, timeout=45, **kwargs))
        except RuntimeError as exc:
            raise RuntimeError(f"{method} {path} {exc}") from None

    def get(self, path, **params):
        return self.call("GET", path, params=params)

    def post(self, path, key, body=None, match=None):
        headers = {"Idempotency-Key": str(key)}
        if match:
            headers["If-Match"] = match
        return self.call("POST", path, headers=headers, json=body)

    def rows(self, path, **params):
        seen = set()
        while True:
            page = self.get(path, limit=100, **params).json()
            yield from page["items"]
            cursor = page.get("nextCursor")
            if not cursor:
                return
            require(cursor not in seen, "Repeated cursor")
            seen.add(cursor)
            params["cursor"] = cursor


def handover(sup, code, key):
    data = (ROOT / "tools/e2e/fixtures/test-handover.pdf").read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    upload = sup.post("/projects/handover-upload-intents", key("intent"), {
        "purpose": "DOCUMENT", "fileName": code + ".pdf", "sizeBytes": len(data),
        "mediaType": "application/pdf", "checksumSha256": sha}).json()
    path = "/uploads/" + identify(upload, "id")
    snapshot = sup.get(path)
    status = snapshot.json()["status"]
    if status not in ("VERIFIED", "VERIFYING"):
        require(status not in ("FAILED", "REJECTED", "EXPIRED", "CANCELLED"), "Staging closed")
        require(len(data) <= snapshot.json()["partSizeBytes"], "Expected a single PDF part")
        lease = sup.post(path + "/part-urls", uuid.uuid4(), {"partNumbers": [1]}).json()["parts"][0]
        require(lease["partNumber"] == 1 and urlsplit(lease["url"]).scheme == "https", "Invalid upload lease")
        with requests.Session() as storage:
            storage.trust_env = False
            part = checked(storage.put(lease["url"], data=data, timeout=45, allow_redirects=False))
        sup.post(path + "/complete", key("complete"), {
            "parts": [{"partNumber": 1, "eTag": etag(part)}], "checksumSha256": sha}, etag(sup.get(path)))
    for _ in range(45):
        snapshot = sup.get(path)
        row = snapshot.json()
        require(row["fileId"] == upload["fileId"], "Upload changed")
        if row["status"] == "VERIFIED":
            return identify(row, "fileId"), etag(snapshot)
        require(row["status"] not in ("FAILED", "REJECTED", "EXPIRED", "CANCELLED"), "Verification failed")
        time.sleep(2)
    raise RuntimeError("Verification pending. Resume with the same state file.")


def geometry(stage, index, code):
    offset = list(STAGES).index(stage) * 2 + index - 1
    x, y = 680000, 1185000 + 1800 * offset
    if index == 1:
        cuts, widths = [0, 2600, 3400, 9000], [3, 4, 10 if stage in ("R4", "AUTO") else 5]
        vertices = [(0, 0), (2600, 0), (3240, 480), (8840, 480)]
    else:
        cuts, widths = [0, 250, 780, 1280, 1800], [3, 10 if stage == "R4" else 6, 12, 4]
        vertices = [(0, 0), (250, 0), (780, 0), (1180, -300), (1700, -300)]
    return {"sourceKind": "COORDINATES", "sourceCrs": 32648, "roadCode": code,
            "stationOriginMeters": 0, "changeReason": "QA " + code,
            "coordinates": [{"x": x + dx, "y": y + dy} for dx, dy in vertices],
            "surveyWidthMeters": max(widths) + 2,
            "widthProfile": [{"fromOffsetMeters": start, "toOffsetMeters": end, "widthMeters": width}
                             for start, end, width in zip(cuts, cuts[1:], widths)]}


def seed(sup, pm, state, stage, index):
    code = f"RG-QA-{stage}-{index:02d}"
    prefix = "TEST-AUTO" if stage == "AUTO" else "TEST-TAY"
    name = f"[{prefix} {index:02d}] {stage} · {STAGES[stage]} · TP.HCM"
    slot = state.setdefault(code, {})
    if "finished" in slot:
        print(code, "protected")
        return
    print(code, "checking", flush=True)
    run = uuid.UUID(state["run"])
    # Preserve command bodies and idempotency keys across midnight without storing payloads.
    day = datetime.fromtimestamp((run.time - 0x01B21DD213814000) / 10**7, timezone.utc).date()

    def key(step):
        return uuid.uuid5(run, code + "/" + step)

    if "projectId" not in slot:
        existing = [r for r in sup.rows("/projects", search=code) if r["projectCode"] == code]
        require(not existing, "Existing project without checkpoint. Refusing to adopt it.")
        file_id, match = handover(sup, code, key)
        created = sup.post("/projects", key("project"), {
            "code": code, "name": name, "primaryPmId": pm.uid, "engineeringUtmSrid": 32648,
            "handoverDate": day.isoformat(), "warrantyEndDate": (day + timedelta(days=365)).isoformat(),
            "handoverFileIds": [file_id]}, match).json()
        slot["projectId"] = identify(created, "id")
        save(state)
    pid = identify(slot, "projectId")
    project = next((r for r in pm.rows("/projects", search=code) if r["projectId"] == pid), None)
    require(project and project["projectCode"] == code and project["name"] == name and
            project["primaryProjectManagerUserId"] == pm.uid and project["status"] == "ACTIVE",
            "Project, status or PM mismatch")
    base = "/projects/" + pid
    if stage != "R1":
        drafts = base + "/road-geometry-drafts"
        draft = pm.post(drafts, key("draft"), geometry(stage, index, code))
        draft_id = identify(draft.json(), "id")
        path = drafts + "/" + draft_id
        submitted = pm.post(path + "/submit", key("submit"), match=etag(draft))
        require(submitted.json()["draftId"] == draft_id, "Draft mismatch")
        slot["draftId"] = draft_id
        review = sup.get(base + "/road-geometry-submission")
        require(review.json()["draftId"] == draft_id, "Submission changed")
        if stage == "R2":
            require(review.json()["status"] == "SUBMITTED", "Submission no longer pending")
        else:
            if review.json()["status"] == "SUBMITTED":
                require(etag(review) == etag(submitted), "Submission changed")
                sup.post(path + "/confirm", key("confirm"), {"expectedCurrentVersionId": None,
                         "effectiveFrom": day.isoformat() + "T00:00:00Z", "reason": "QA " + code}, etag(review))
                review = sup.get(base + "/road-geometry-submission")
            record = review.json()
            require(record["draftId"] == draft_id and record["status"] == "CONFIRMED", "Unexpected review")
            section = slot["roadSectionId"] = identify(record, "roadSectionId")
            version = slot["routeVersionId"] = identify(record, "confirmedRouteVersionId")
            sets = f"{base}/road-sections/{section}/versions/{version}/segment-sets"
            if stage == "R3":
                require(not pm.get(sets).json()["items"], "Segment sets already present")
            else:
                draft_set = pm.post(sets, key("set"), {"targetLengthMeters": 100, "remainderMode": "KEEP"})
                set_id = slot["segmentSetId"] = identify(draft_set.json(), "id")
                target = sets + "/" + set_id
                pm.post(target + "/publish", key("publish"), {"expectedPublishedSetId": None,
                        "reason": "QA " + code}, etag(draft_set))
                require(pm.get(target).json()["status"] == "PUBLISHED", "Publish not confirmed")
                routes = pm.get(base + "/routes").json()["items"]
                require(len(routes) == 1, "Expected one automatic route")
                route_id = slot["routeId"] = identify(routes[0], "routeId")
                route = pm.get(base + "/routes/" + route_id).json()
                require(route["routeId"] == route_id and route["sourceCurrent"] and route["sections"] and
                        all(s["roadSectionVersionId"] == version for s in route["sections"]), "Route mismatch")
                require(not pm.get(base + "/drone-missions").json()["items"], "Mission already exists")
                print(code, "requiredStrips", len(route.get("requiredStrips") or []))
    slot["finished"] = pid
    save(state)
    print(code, "ready", pid, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", required=True)
    parser.add_argument("--stage", choices=STAGES)
    parser.add_argument("--index", type=int, choices=(1, 2))
    args = parser.parse_args()
    require(ROOT not in STATE.parents and STATE != ROOT, "Checkpoint must be outside checkout")
    sup, pm = Web("SUP"), Web("PM")
    require(any(r["userId"] == pm.uid and r["role"] in PM_ROLES and r["status"] == "ACTIVE"
                for r in sup.rows("/users", role="PM", status="ACTIVE")), "PM not active")
    state = json.loads(STATE.read_text("utf-8")) if STATE.exists() else {
        "run": str(uuid.uuid1(node=0)), "supervisor": sup.uid, "pm": pm.uid}
    require(state["supervisor"] == sup.uid and state["pm"] == pm.uid, "Actor changed")
    save(state)
    for stage in [args.stage] if args.stage else STAGES:
        for index in [args.index] if args.index else (1, 2):
            seed(sup, pm, state, stage, index)


if __name__ == "__main__":
    try:
        main()
    except requests.RequestException:
        sys.exit("Transport error. Resume with the same checkpoint.")
    except RuntimeError as exc:
        sys.exit(str(exc))
    except (KeyError, ValueError, TypeError, OSError) as exc:
        sys.exit("Invalid local configuration or response: " + type(exc).__name__)
