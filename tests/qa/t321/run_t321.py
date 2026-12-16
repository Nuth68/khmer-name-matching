#!/usr/bin/env python3
"""T321 QA orchestration and evidence collector.

The runner intentionally has no third-party dependency. It executes suites
that are available, records blocked prerequisites, and returns non-zero when
an executed suite fails. It does not change application code or infrastructure.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_EVIDENCE = ROOT / "docs" / "qa" / "T321" / "evidence"


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def run_command(name: str, command: list[str], log_dir: Path, timeout: int = 300) -> dict:
    started = time.monotonic()
    log_path = log_dir / f"{name}.log"
    log_reference = str(log_path.relative_to(ROOT)) if log_path.is_relative_to(ROOT) else str(log_path)
    try:
        proc = subprocess.run(command, cwd=ROOT, text=True, capture_output=True, timeout=timeout)
        output = proc.stdout + ("\n" + proc.stderr if proc.stderr else "")
        log_path.write_text(output, encoding="utf-8")
        return {"name": name, "status": "PASS" if proc.returncode == 0 else "FAIL",
                "exit_code": proc.returncode, "duration_seconds": round(time.monotonic() - started, 3),
                "command": command, "log": log_reference}
    except FileNotFoundError as exc:
        log_path.write_text(str(exc) + "\n", encoding="utf-8")
        return {"name": name, "status": "BLOCKED", "reason": f"Executable unavailable: {command[0]}",
                "duration_seconds": round(time.monotonic() - started, 3), "command": command,
                "log": log_reference}
    except subprocess.TimeoutExpired as exc:
        output = (exc.stdout or "") + "\nTIMEOUT\n"
        log_path.write_text(output, encoding="utf-8")
        return {"name": name, "status": "FAIL", "reason": "Timed out", "duration_seconds": round(time.monotonic() - started, 3),
                "command": command, "log": log_reference}


def blocked(name: str, reason: str) -> dict:
    return {"name": name, "status": "BLOCKED", "reason": reason, "command": [], "duration_seconds": 0}


def static_contract_checks() -> dict:
    identities = (ROOT / "backend/src/integration/identities.controller.ts").read_text(encoding="utf-8")
    names = (ROOT / "backend/src/integration/names.controller.ts").read_text(encoding="utf-8")
    app = (ROOT / "backend/src/app.module.ts").read_text(encoding="utf-8")
    required = {
        "identity_list": "@Get()" in identities,
        "identity_create": "@Post()" in identities,
        "identity_update": "@Patch(" in identities,
        "identity_archive": "/archive" in identities,
        "identity_restore": "/restore" in identities,
        "intelligent_search": "search" in identities.lower(),
        "name_compare": "@Post('compare')" in names,
        "auth_module_or_guard": bool(re.search(r"Auth|Guard|CanActivate", app)),
        "duplicate_controller": (ROOT / "backend/src/integration/duplicates.controller.ts").exists(),
    }
    missing = [key for key, present in required.items() if not present]
    return {"name": "contract-surface", "status": "PASS" if not missing else "FAIL",
            "checks": required, "missing": missing,
            "reason": "Static contract surface check; runtime endpoint behavior requires backend dependencies."}


def evaluate_counts(summary_path: Path) -> dict:
    if not summary_path.exists():
        return {}
    summary = json.loads(summary_path.read_text(encoding="utf-8"))
    return {"commit": summary.get("git_commit"), "overall": summary.get("overall", {}),
            "datasets": summary.get("datasets", {}), "thresholds": summary.get("thresholds", [])}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--suite", choices=["all", "datasets", "algorithm", "evaluation", "regressions"], default="all")
    parser.add_argument("--evidence-dir", default=str(DEFAULT_EVIDENCE))
    args = parser.parse_args()
    evidence = Path(args.evidence_dir).resolve()
    evidence.mkdir(parents=True, exist_ok=True)
    logs = evidence / "logs"
    logs.mkdir(exist_ok=True)
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    initial_status = subprocess.check_output(["git", "status", "--short"], cwd=ROOT, text=True).strip()
    results: list[dict] = []

    if args.suite in {"all", "datasets"}:
        results.append(run_command("dataset-validation", [sys.executable, "data/validate_dataset.py"], logs))
    if args.suite in {"all", "algorithm"}:
        results.append(run_command("algorithm-unittest", [sys.executable, "-m", "unittest", "discover", "-s", "matching-algorithm", "-p", "test_*.py", "-v"], logs))
    if args.suite in {"all", "evaluation"}:
        eval_dir = evidence / "evaluation"
        eval_dir.mkdir(exist_ok=True)
        results.append(run_command("baseline-evaluation", [sys.executable, "matching-algorithm/run_baseline_eval.py", "--outdir", str(eval_dir)], logs, timeout=600))
    if args.suite in {"all", "regressions"}:
        results.append({**static_contract_checks(), "status": "PASS" if not static_contract_checks()["missing"] else "FAIL"})
        results.append(blocked("backend-tests", "Node/npm is unavailable in the QA environment; install dependencies and run backend npm test/build/e2e suites.")) if not shutil.which("npm") else results.append(run_command("backend-tests", ["npm", "test", "--", "--run"], ROOT / "backend"))
        results.append(blocked("frontend-build", "Node/npm is unavailable in the QA environment; run npm build in web when available.")) if not shutil.which("npm") else results.append(run_command("frontend-build", ["npm", "run", "build"], ROOT / "web"))
        results.append(blocked("docker-integration", "Docker daemon access is denied; no containers were started or altered.")) if not shutil.which("docker") else results.append(blocked("docker-integration", "Docker CLI exists but daemon access must be verified separately; runner does not mutate services."))

    evaluation = evaluate_counts(evidence / "evaluation" / "T34_baseline_summary.json")
    counts = {status: sum(1 for result in results if result.get("status") == status) for status in ["PASS", "FAIL", "BLOCKED", "SKIPPED", "REVIEW"]}
    executed = counts["PASS"] + counts["FAIL"]
    summary = {"task": "T321", "generated_at": now(), "repository": str(ROOT), "commit": commit,
               "initial_worktree_status": initial_status, "python": sys.version,
               "environment": {"node": shutil.which("node"), "npm": shutil.which("npm"), "docker": shutil.which("docker")},
               "results": results, "counts": counts,
               "executed_pass_rate_percent": round(counts["PASS"] / executed * 100, 2) if executed else None,
               "evaluation": evaluation}
    (evidence / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    with (evidence / "suite-results.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=["name", "status", "exit_code", "duration_seconds", "reason"])
        writer.writeheader()
        for result in results:
            writer.writerow({field: result.get(field, "") for field in writer.fieldnames})
    return 1 if counts["FAIL"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
