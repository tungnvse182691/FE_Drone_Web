"""Revise only the two completed manual QA R4 slots. Default --check reads only
after login. --apply resumes one command at a time with the same seed state and
adjacent .r4.json journal. Run one writer. No rollback across API commands.
"""
import argparse
import json
import sys
import uuid
from copy import deepcopy

import requests
from seed_geometry import ROOT, STATE, STAGES, Web, etag, geometry, identify, require

JOURNAL = STATE.with_suffix(".r4.json")


def save_progress(progress):
    tmp = JOURNAL.with_suffix(".tmp")
    with tmp.open("x", encoding="utf-8") as file:
        json.dump(progress, file, indent=2)
    tmp.replace(JOURNAL)


def items(pm, path):
    page = pm.get(path).json()
    require(not page.get("nextCursor"), "Unexpected pagination " + path)
    return page["items"]


def profile(rows):
    return [(row["fromM"], row["toM"], row["widthM"]) for row in rows]


def expected(body):
    return [(row["fromOffsetMeters"], row["toOffsetMeters"], row["widthMeters"])
            for row in body["widthProfile"]]


def inspect(pm, sup, state, progress, index):
    require(index in (1, 2), "Outside R4 scope")
    code = f"RG-QA-R4-{index:02d}"
    slot = state[code]
    pid, section, old, original, sid, rid = (identify(slot, field) for field in
        ("projectId", "roadSectionId", "routeVersionId", "draftId", "segmentSetId", "routeId"))
    require(slot["finished"] == pid, "Seed incomplete")
    record = progress.setdefault(code, {"seed": slot})
    require(record["seed"] == slot, "Seed changed")
    projects = [r for r in pm.rows("/projects", search=code) if r["projectCode"] == code]
    name = f"[TEST-TAY {index:02d}] R4 · {STAGES['R4']} · TP.HCM"
    require(len(projects) == 1 and projects[0]["projectId"] == pid and projects[0]["name"] == name
            and projects[0]["primaryProjectManagerUserId"] == pm.uid and projects[0]["status"] == "ACTIVE",
            "Project or PM mismatch")
    base = "/projects/" + pid
    road = base + "/road-sections/" + section
    route_path = base + "/routes/" + rid
    reason = "QA " + code + " 10m"
    target = geometry("R4", index, code)
    target["changeReason"] = reason
    legacy = deepcopy(target)
    legacy["widthProfile"][2 if index == 1 else 1]["widthMeters"] = 5 if index == 1 else 6
    legacy["surveyWidthMeters"] = 7 if index == 1 else 14

    def key(step):
        return str(uuid.uuid5(uuid.UUID(state["run"]), code + "/10m/" + old + "/" + step))

    def version_path(version):
        return road + "/versions/" + version

    def check_geometry(version, draft_id, current, number):
        row = pm.get(version_path(version) + "/geometry").json()
        require(row["projectId"] == pid and row["roadSectionId"] == section and row["routeVersionId"] == version
                and row["isCurrent"] is current and row["sourceDraftId"] == draft_id and row["approvedBy"] == sup.uid
                and row["versionNo"] == number and row["sourceCrs"] == row["engineeringSrid"] == 32648
                and row["stationOriginMeters"] == 0 and row["metricCenterline"]["coordinates"] ==
                [[p["x"], p["y"]] for p in target["coordinates"]], "Geometry changed")
        body = legacy if number == 1 and expected(row) == expected(legacy) else target
        require(expected(row) == expected(body) and row["surveyWidthMeters"] == body["surveyWidthMeters"],
                "Unexpected widths")
        return body

    def check_set(version, set_id, allow_draft=False):
        path = version_path(version) + "/segment-sets"
        require([r["id"] for r in items(pm, path)] == [set_id], "Unexpected segment sets")
        response = pm.get(path + "/" + set_id)
        row = response.json()
        definition = row["definition"]
        require(row["id"] == set_id and row["routeVersionId"] == version and
                definition["targetLengthMeters"] == 100 and definition["remainderMode"] == "KEEP" and
                [(s["fromOffsetMeters"], s["toOffsetMeters"]) for s in row["segments"]] ==
                [(m, m + 100) for m in range(0, expected(target)[-1][1], 100)], "Unexpected segmentation")
        require((row["status"] == "PUBLISHED" and row["publishedBy"] == pm.uid) or
                (allow_draft and row["status"] == "DRAFT" and etag(response) == record["setTag"]),
                "Unowned segment set")
        return row["status"]

    def candidate(version, set_id, body):
        rows = items(pm, base + "/route-candidates")
        require(len(rows) == 1 and rows[0]["roadSectionId"] == section and
                rows[0]["roadSectionVersionId"] == version and rows[0]["segmentSetId"] == set_id
                and profile(rows[0]["widthProfile"]) == expected(body), "Unexpected route candidate")

    for path in ("/drone-missions", "/operations/tasks", "/operations/defects",
                 "/field-inspection-tasks", "/survey-tasks", "/survey-plans"):
        require(items(pm, base + path) == [], "Existing work " + path)
    require(items(pm, version_path(old) + "/segment-sets/" + sid + "/pavement-layouts") == [], "Existing layout")
    review = sup.get(base + "/road-geometry-submission")
    sub = review.json()
    require(sub["projectId"] == pid and sub["roadSectionId"] == section and sub["submittedBy"] == pm.uid,
            "Unexpected submission")
    draft = record.get("draftId")
    if sub["draftId"] == original:
        require(sub["status"] == "CONFIRMED" and sub["confirmedRouteVersionId"] == old, "Seed review changed")
        new = None
    else:
        require(draft and sub["draftId"] == draft and sub["status"] in ("SUBMITTED", "CONFIRMED")
                and sub["submittedContentVersion"] == record["draftTag"][1:-1], "Unexpected revision")
        new = identify(sub, "confirmedRouteVersionId") if sub["status"] == "CONFIRMED" else None
    require(record.get("version", new) == new, "Version changed")
    initial = check_geometry(old, original, new is None, 1)
    check_set(old, sid)
    require([r["routeId"] for r in items(pm, base + "/routes")] == [rid], "Route registry changed")
    response = pm.get(route_path)
    route = response.json()
    rows = route["sections"]
    require(route["routeId"] == rid and not route.get("requiredStrips") and rows and route["centerline"]
            and all(r["sectionId"] == section for r in rows), "Route changed or strips configured")
    bound = rows[0]["roadSectionVersionId"]
    require(bound in (old, new) and bound and all(r["roadSectionVersionId"] == bound for r in rows)
            and profile(rows) == expected(initial if bound == old else target)
            and route["sourceCurrent"] is (bound == (new or old)), "Unexpected W39 mapping")
    if bound == old:
        require(record.setdefault("routeTag", etag(response)) == etag(response), "Route ETag changed")
    if not new:
        candidate(old, sid, initial)
        if initial == target:
            require(not draft, "Unexpected draft")
            return "ready", None
        if not draft:
            def create():
                result = pm.post(road + "/geometry-drafts", key("draft"), target)
                record.update(draftId=identify(result.json(), "id"), draftTag=etag(result))
            return "draft", create
        path = base + "/road-geometry-drafts/" + identify(record, "draftId")
        if sub["draftId"] == original:
            result = pm.get(path)
            row = result.json()
            require(row["id"] == draft and row["projectId"] == pid and row["roadSectionId"] == section
                    and row["createdBy"] == row["updatedBy"] == pm.uid and row["status"] == "DRAFT"
                    and row["roadCode"] == code and row["editedCoordinates"] == target["coordinates"]
                    and expected(row) == expected(target) and etag(result) == record["draftTag"], "Draft changed")
            return "submit", lambda: pm.post(path + "/submit", key("submit"), match=etag(result))
        return "confirm", lambda: sup.post(path + "/confirm", key("confirm"), {
            "expectedCurrentVersionId": old, "effectiveFrom": sub["submittedAt"], "reason": reason}, etag(review))

    record["version"] = new
    check_geometry(new, draft, True, 2)
    impacts = sup.get(base + "/geometry-location-impacts", previousRouteVersionId=old, newRouteVersionId=new).json()
    require(len(impacts) == 1 and impacts[0]["references"] == [], "Unexpected geometry impacts")
    sets = version_path(new) + "/segment-sets"
    if "segmentSetId" not in record:
        require(bound == old and not items(pm, sets), "Untracked segmentation")
        def segment():
            result = pm.post(sets, key("segments"), {"targetLengthMeters": 100, "remainderMode": "KEEP"})
            record.update(segmentSetId=identify(result.json(), "id"), setTag=etag(result))
        return "segments", segment
    new_set = identify(record, "segmentSetId")
    set_path = sets + "/" + new_set
    if check_set(new, new_set, True) == "DRAFT":
        require(bound == old, "Route already changed")
        return "publish", lambda: pm.post(set_path + "/publish", key("publish"),
            {"expectedPublishedSetId": None, "reason": reason}, record["setTag"])
    require(items(pm, set_path + "/pavement-layouts") == [], "New layout")
    candidate(new, new_set, target)
    if bound == new:
        return "ready", None
    headers = {"Idempotency-Key": key("route"), "If-Match": record["routeTag"]}
    body = {"sections": [{"roadSectionId": section, "roadSectionVersionId": new,
                          "segmentSetId": new_set, "reverseSection": False}]}
    return "route", lambda: pm.call("PUT", route_path, headers=headers, json=body)


def main():
    group = argparse.ArgumentParser(description=__doc__)
    mode = group.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--apply", action="store_true")
    args = group.parse_args()
    require(ROOT not in STATE.parents and JOURNAL != STATE and not JOURNAL.is_symlink(), "Invalid external state")
    state = json.loads(STATE.read_text("utf-8"))
    progress = json.loads(JOURNAL.read_text("utf-8")) if JOURNAL.exists() else {"run": state["run"]}
    require(progress["run"] == state["run"], "Run changed")
    pm, sup = Web("PM"), Web("SUP")
    require(pm.uid == state["pm"] and sup.uid == state["supervisor"], "Actor changed")
    for i in (1, 2):
        print("R4", i, inspect(pm, sup, state, progress, i)[0], flush=True)
    if args.apply:
        for i in (1, 2):
            seen = set()
            while True:
                step, action = inspect(pm, sup, state, progress, i)
                print("R4", i, step, flush=True)
                if not action:
                    break
                require(step not in seen, "No progress")
                seen.add(step)
                save_progress(progress)
                action()
                save_progress(progress)


if __name__ == "__main__":
    try:
        main()
    except requests.RequestException:
        sys.exit("Transport error. Check again with the same state.")
    except RuntimeError as exc:
        sys.exit(str(exc))
    except (KeyError, ValueError, TypeError, OSError) as exc:
        sys.exit("Invalid configuration or response: " + type(exc).__name__ + (" " + str(exc) if isinstance(exc, KeyError) else ""))
