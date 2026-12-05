#!/usr/bin/env python3
"""Verify one already-installed, isolated Android QA APK starts and stays visible.
Does not install/uninstall, clear logs, change device settings, or print raw logs.
Only run on a test device you are authorized to launch this package on.
"""
import argparse
from collections import Counter
import hashlib
import json
import re
import subprocess
import time

PACKAGE = re.compile(r"com\.tonplaygram\.app\.privateqa(?:\.[A-Za-z][A-Za-z0-9_]*)*\Z")
CLASS = re.compile(r"(?:\.[A-Za-z][\w.]*|com\.tonplaygram\.app\.[A-Za-z][\w.]*)\Z")
DEVICE = re.compile(r"[A-Za-z0-9._:-]{1,100}\Z")
DIGEST = re.compile(r"[0-9a-f]{64}\Z")
APK_PATH = re.compile(r"/data/app/[A-Za-z0-9_./=~+-]+/base\.apk\Z")


class GateError(Exception):
    pass


def crash_signatures(snapshot, package):
    """Keep only dedupe data for exact app-process failures; never return log lines."""
    result = Counter()
    # Buffer records include timestamp, PID and stable fatal traces.
    header = re.compile(r"(?m)^\d\d-\d\d \d\d:\d\d:\d\d\.\d+ +\d+ +\d+ [A-Z] [^\n]*FATAL EXCEPTION:")
    starts = [m.start() for m in header.finditer(snapshot)]
    for start, stop in zip(starts, starts[1:] + [len(snapshot)]):
        block = snapshot[start:stop]
        if not re.search(r"Process: " + re.escape(package) + r", PID: \d+\b", block):
            continue
        kind = re.search(r"\b((?:[a-z][\w]*\.)+[A-Z][\w]*(?:Exception|Error))\s*:", block)
        key = hashlib.sha256(block.splitlines()[0].encode()).hexdigest(), kind.group(1) if kind else "JAVA_FATAL"
        result[key] += 1
    return result


def resumed(activity_dump, package):
    token = re.compile(r"(?<![\w.])" + re.escape(package) + r"/")
    return any(("mResumedActivity" in line or "topResumedActivity" in line) and token.search(line)
               for line in activity_dump.splitlines())


def verify(run, package, activity, digest, sleep=time.sleep):
    if not PACKAGE.fullmatch(package) or not CLASS.fullmatch(activity) or not DIGEST.fullmatch(digest):
        raise GateError("Expected an isolated private QA package, component and SHA-256 digest.")
    state = run("get-state").strip()
    if state != "device":
        raise GateError("Selected Android test device is not ready.")
    paths = run("shell", "pm", "path", package).splitlines()
    if len(paths) != 1 or not paths[0].startswith("package:") or not APK_PATH.fullmatch(paths[0][8:]):
        raise GateError("The selected QA app must already be installed as exactly one APK.")
    on_device = run("shell", "sha256sum", paths[0][8:]).split()
    if not on_device or on_device[0] != digest:
        raise GateError("Installed APK does not match the expected SHA-256.")
    if run("shell", "pidof", package, allow_missing=True).strip():
        raise GateError("QA app is already running; a cold launch cannot be verified.")
    prior = crash_signatures(run("logcat", "-d", "-b", "crash", "-v", "threadtime", "-t", "300"), package)
    output = run("shell", "am", "start", "-W", "-a", "android.intent.action.MAIN",
                 "-c", "android.intent.category.LAUNCHER", "-n", f"{package}/{activity}", allow_missing=True)
    pids = []
    visible = []
    for delay in (3, 12):
        sleep(delay)
        pids.append(run("shell", "pidof", package, allow_missing=True).strip())
        visible.append(resumed(run("shell", "dumpsys", "activity", "activities"), package))
    new = crash_signatures(run("logcat", "-d", "-b", "crash", "-v", "threadtime", "-t", "300"), package) - prior
    if new:
        raise GateError("New fatal exception: " + ", ".join(sorted({kind for _, kind in new})))
    if not re.search(r"(?m)^Status: ok\s*$", output) or re.search(r"(?mi)^(Error|Warning):", output):
        raise GateError("Android did not confirm a successful cold launcher start.")
    if not pids[0].isdigit() or pids[0] != pids[1] or not all(visible):
        raise GateError("The same QA process was not resumed at both the 3s and 15s checks.")
    return {"apk_sha256": digest, "package": package, "resumed_checks_seconds": [3, 15],
            "cold_activity_start": "passed", "webview_and_gameplay": "not tested"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--package", required=True)
    parser.add_argument("--activity", required=True, help="Launcher Activity from the verified merged manifest")
    parser.add_argument("--sha256", required=True)
    args = parser.parse_args()
    if not DEVICE.fullmatch(args.serial):
        parser.error("Provide the exact ADB serial of the authorized QA device.")
    def run(*command, allow_missing=False):
        try:
            value = subprocess.run(["adb", "-s", args.serial, *command], capture_output=True,
                                   encoding="utf-8", errors="replace", timeout=30)
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise GateError("Could not run the ADB check.") from exc
        if value.returncode not in ((0, 1) if allow_missing else (0,)):
            raise GateError("ADB reported a failed test step.")
        return value.stdout
    try:
        print(json.dumps(verify(run, args.package, args.activity, args.sha256), sort_keys=True))
    except GateError as exc:
        parser.exit(1, f"Startup proof failed: {exc}\n")


if __name__ == "__main__":
    main()
