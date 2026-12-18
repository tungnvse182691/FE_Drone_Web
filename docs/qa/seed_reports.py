"""Seed S1 on the authorized QA host only. Run with --apply, reuse RG_STATE for retries.

RG_SUP, RG_RP point to temporary password files. Set RG_SUP_EMAIL, RG_RP_EMAIL,
RG_PROJECT_ID, RG_ROUTE_ID (W07 road section version), RG_PHOTO (authorized
synthetic PNG/JPEG), RG_INSIDE=lon,lat and RG_OUTSIDE=lon,lat. RG_INSIDE may
contain three semicolon-separated pairs (manual, auto 1, auto 2).
Only AUTO rows can be assigned. Coordinates simulate CAPTURE for QA only.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import time
from urllib.parse import urlsplit
import uuid

import requests

QA = "https://roadguardsystem.tail79aea8.ts.net/api/v1"
ROOT = Path(__file__).resolve().parents[2]
MANUAL = ("[TEST-TAY 01]", "[TEST-TAY 02]")
AUTO = ("[TEST-AUTO 01]", "[TEST-AUTO 02]")


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def uid(value):
    return str(uuid.UUID(value))


def checked(response):
    if not 200 <= response.status_code < 300:
        try:
            code = str(response.json().get("code", ""))
        except (ValueError, AttributeError):
            code = ""
        safe = code if re.fullmatch(r"[a-zA-Z0-9_]{1,64}", code) else ""
        raise RuntimeError(f"HTTP {response.status_code} {safe}")
    return response


class Actor:
    def __init__(self, role):
        self.http = requests.Session()
        self.http.trust_env = False
        credentials = {"email": os.environ[f"RG_{role}_EMAIL"],
                       "password": Path(os.environ[f"RG_{role}"]).read_text("utf-8-sig").rstrip("\r\n")}
        if role == "SUP":
            self.csrf()
            self.post("/auth/web/login", credentials)
            self.csrf()
            info = self.get("/auth/web/session")
        else:
            info = self.post("/auth/login", credentials)
            self.http.headers["Authorization"] = "Bearer " + info["accessToken"]
        expected = "SUPERVISOR" if role == "SUP" else "REPORTER"
        require(info["user"]["role"] == expected and info["mustChangePassword"] is False,
                "Wrong actor or password change required")
        self.id = uid(info["user"]["id"])

    def csrf(self):
        self.http.headers["X-CSRF-TOKEN"] = self.get("/auth/web/csrf")["requestToken"]

    def get(self, path, **params):
        return checked(self.http.get(QA + path, params=params, timeout=30, allow_redirects=False)).json()

    def post(self, path, data, key=None, version=None):
        headers = {"Idempotency-Key": str(key)} if key else {}
        if version:
            headers["If-Match"] = '"' + version + '"'
        return checked(self.http.post(QA + path, headers=headers, json=data,
                                      timeout=45, allow_redirects=False)).json()


def upload(rp, slot, key, data, mime, save):
    sha = hashlib.sha256(data).hexdigest()
    if "uploadId" not in slot:
        created = rp.post("/reporter-evidence/uploads", {
            "fileName": "qa-road." + ("png" if mime == "image/png" else "jpg"),
            "mediaType": mime, "sizeBytes": len(data), "checksumSha256": sha}, key("create"))
        slot.update(uploadId=uid(created["id"]), fileId=uid(created["fileId"]))
        save()
    path = "/reporter-evidence/uploads/" + slot["uploadId"]
    session = rp.get(path)
    require(session["fileId"] == slot["fileId"], "Upload changed")
    if session["status"] not in ("VERIFIED", "VERIFYING", "COMPLETED"):
        require(session["status"] not in ("FAILED", "REJECTED", "CANCELLED", "EXPIRED"),
                "Upload no longer usable")
        require(len(data) <= session["partSizeBytes"], "Use one small QA photo")
        parts = rp.post(path + "/part-urls", {"partNumbers": [1]}, uuid.uuid4())["parts"]
        require(len(parts) == 1 and parts[0]["partNumber"] == 1, "Expected one part")
        url = parts[0]["url"]
        require(urlsplit(url).scheme == "https", "Expected HTTPS storage")
        # A separate session never forwards reporter credentials to the signed URL.
        with requests.Session() as storage:
            storage.trust_env = False
            response = checked(storage.put(url, data=data, headers={"Content-Type": mime},
                                           timeout=45, allow_redirects=False))
        tag = response.headers["ETag"].strip('"')
        require(tag, "Missing part ETag")
        rp.post(path + "/complete", {"parts": [{"partNumber": 1, "eTag": tag}],
                                     "checksumSha256": sha}, key("complete"), rp.get(path)["version"])
    for _ in range(60):
        current = rp.get(path)
        if current["status"] == "VERIFIED":
            file = rp.get("/reporter-evidence/files/" + slot["fileId"])
            require(file["id"] == slot["fileId"] and file["status"] == "VERIFIED"
                    and file["checksumSha256"] == sha and file["sizeBytes"] == len(data),
                    "Evidence did not match uploaded bytes")
            return file["version"]
        require(current["status"] not in ("FAILED", "REJECTED", "CANCELLED", "EXPIRED"),
                "Photo verification failed")
        time.sleep(2)
    raise RuntimeError("Photo verification pending. Resume with the same state.")


def point(value):
    lon, lat = map(float, value.split(","))
    require(-180 <= lon <= 180 and -90 <= lat <= 90, "Invalid longitude or latitude")
    return {"longitude": lon, "latitude": lat, "accuracyMeters": 5}


def pending(sup, slot):
    page = sup.get("/operations/routing-inbox", search=slot["reportId"].replace("-", ""), limit=2)
    rows = page["items"]
    require(len(rows) == 1 and rows[0]["reportId"] == slot["reportId"]
            and rows[0]["state"] == "AWAITING_ROUTING", "Expected exactly one pending report")
    row = rows[0]
    require(row.get("photoFileId") == slot["fileId"], "Unexpected S1 photo")
    require(slot.setdefault("caseId", uid(row["caseId"])) == row["caseId"], "Case changed")
    return row


def assess(sup, slot, project, route, outside):
    row = pending(sup, slot)
    assessment = sup.get("/cases/" + slot["caseId"] + "/routing", reportId=slot["reportId"])
    require(assessment["caseId"] == slot["caseId"] and assessment["reportId"] == slot["reportId"]
            and assessment["version"] == row["version"], "W07 scope or version changed")
    eligible = [c for c in assessment["candidates"] if c["eligible"] is True]
    if outside:
        require(not eligible, "Outside point is eligible for a route")
    else:
        require(any(c["projectId"] == project and c["routeId"] == route for c in eligible),
                "W07 did not approve the requested route")
    return assessment


def dispatch(sup, slots, label, project, route, key):
    require(label in AUTO, "Manual rows cannot be routed")
    slot = slots[label]
    require(all(slot["caseId"] != s["caseId"] and slot["reportId"] != s["reportId"]
                for name, s in slots.items() if name != label), "Reports must have independent cases")
    assessment = assess(sup, slot, project, route, False)
    # W08 affects the whole case. Check active link count and fence subsequent changes with If-Match.
    row = pending(sup, slot)
    require(row.get("reportCount") == 1 and row["version"] == assessment["version"],
            "Refusing W08 without an unchanged, single-report case")
    assigned = sup.post("/cases/" + slot["caseId"] + "/route", {
        "reportId": slot["reportId"], "projectId": project, "routeId": route,
        "evaluationVersion": assessment["evaluationVersion"]}, key, assessment["version"])
    require(assigned["caseId"] == slot["caseId"] and assigned["state"] == "ROUTED",
            "W08 did not confirm this case")
    slot["routedCaseId"] = slot["caseId"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", required=True)
    parser.parse_args()
    require(os.getenv("RG_API", QA).rstrip("/") == QA, "Only the configured QA API is supported")
    project, route = uid(os.environ["RG_PROJECT_ID"]), uid(os.environ["RG_ROUTE_ID"])
    inside = [point(pair) for pair in os.environ["RG_INSIDE"].split(";")]
    require(len(inside) in (1, 3), "Supply one or three inside coordinates")
    if len(inside) == 1:
        inside *= 3
    coords = [inside[0], point(os.environ["RG_OUTSIDE"]), *inside[1:]]
    data = Path(os.environ["RG_PHOTO"]).read_bytes()
    require(data.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")) and len(data) <= 8 * 1024**2,
            "Use an authorized PNG or JPEG under 8 MiB")
    mime = "image/png" if data.startswith(b"\x89PNG") else "image/jpeg"
    path = Path(os.getenv("RG_STATE", Path.home() / ".roadguard-qa" / "report-ids.json")).resolve()
    require(not path.is_relative_to(ROOT) and path.suffix.lower() == ".json", "Keep RG_STATE outside the repo")
    path.parent.mkdir(parents=True, exist_ok=True)
    sup, rp = Actor("SUP"), Actor("RP")
    scope = str(uuid.uuid5(uuid.NAMESPACE_URL, json.dumps(
        [QA, project, route, sup.id, rp.id, coords, hashlib.sha256(data).hexdigest()])))
    state = json.loads(path.read_text("utf8")) if path.exists() else {
        "scopeId": scope, "runId": str(uuid.uuid4()), "slots": {}}
    require(state["scopeId"] == scope, "Inputs changed. Do not reuse an unrelated state.")
    run = uuid.UUID(state["runId"])
    slots = state["slots"]

    def save():
        temp = path.with_suffix(".tmp")
        temp.write_text(json.dumps(state, indent=2), encoding="utf8")
        temp.replace(path)

    save()
    for label, location in zip(MANUAL + AUTO, coords):
        slot = slots.setdefault(label, {})
        if "routedCaseId" in slot:
            continue
        if "reportId" not in slot:
            def key(action):
                return uuid.uuid5(run, label + action)

            version = upload(rp, slot, key, data, mime, save)
            report = rp.post("/reports", {
                "description": label + " Dữ liệu mô phỏng kiểm thử QA, không phải sự cố thực tế.",
                "evidence": [{"fileId": slot["fileId"], "fileVersion": version,
                              "locationSource": "CAPTURE", "location": location}]}, key("report"))
            slot["reportId"] = uid(report["id"])
            save()
        pending(sup, slot)
        save()
        assess(sup, slot, project, route, label == MANUAL[1])
        print(label, "S1 verified")
    for label in AUTO:
        if "routedCaseId" not in slots[label]:
            dispatch(sup, slots, label, project, route, uuid.uuid5(run, label + "W08"))
            save()
            print(label, "W08 ROUTED")
    for label in MANUAL:
        pending(sup, slots[label])
    print("Two manual reports remain pending. Check both automatic reports via PM verification inbox.")


if __name__ == "__main__":
    try:
        main()
    except requests.RequestException:
        raise SystemExit("Transport failure. Inspect the saved IDs before retrying.") from None
    except (OSError, KeyError, ValueError, TypeError):
        raise SystemExit("Check environment, state file and API response schema.") from None
    except RuntimeError as error:
        raise SystemExit(str(error)) from None
