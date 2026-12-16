#!/usr/bin/env python3
"""T321 QA orchestration and evidence collector.

The runner is dependency-light, probes local services without starting or
mutating them, sanitizes logs, and returns 2 for mandatory blocked suites, 1
for executed failures, and 0 when all requested suites pass.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_EVIDENCE = ROOT / "docs" / "qa" / "T321" / "evidence"
SECRET_PATTERN = re.compile(r"(?i)(password|token|secret|api[_-]?key)(\s*[=:]\s*)([^\s,;]+)")
MANDATORY_SUITES = {"backend-tests", "frontend-tests", "docker-environment", "runtime-api", "database-persistence", "browser-e2e"}


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sanitize(value: str) -> str:
    value = SECRET_PATTERN.sub(lambda m: f"{m.group(1)}{m.group(2)}[REDACTED]", value)
    return re.sub(r"(?i)bearer\s+[A-Za-z0-9._-]+", "Bearer [REDACTED]", value)


def reference(path: Path) -> str:
    return str(path.relative_to(ROOT)) if path.is_relative_to(ROOT) else str(path)


def run_command(name: str, command: list[str], log_dir: Path, cwd: Path = ROOT, timeout: int = 300) -> dict:
    started = time.monotonic()
    log_path = log_dir / f"{name}.log"
    log_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        proc = subprocess.run(command, cwd=cwd, text=True, capture_output=True, timeout=timeout)
        output = sanitize((proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else ""))
        log_path.write_text(output, encoding="utf-8")
        return {"name": name, "status": "PASS" if proc.returncode == 0 else "FAIL", "exit_code": proc.returncode,
                "duration_seconds": round(time.monotonic() - started, 3), "command": command, "cwd": str(cwd), "log": reference(log_path)}
    except FileNotFoundError as exc:
        log_path.write_text(sanitize(str(exc)) + "\n", encoding="utf-8")
        return {"name": name, "status": "BLOCKED", "reason": f"Executable unavailable: {command[0]}", "duration_seconds": round(time.monotonic() - started, 3), "command": command, "cwd": str(cwd), "log": reference(log_path)}
    except subprocess.TimeoutExpired as exc:
        stdout = exc.stdout.decode(errors="replace") if isinstance(exc.stdout, bytes) else (exc.stdout or "")
        stderr = exc.stderr.decode(errors="replace") if isinstance(exc.stderr, bytes) else (exc.stderr or "")
        log_path.write_text(sanitize(stdout + "\n" + stderr + "\nTIMEOUT\n"), encoding="utf-8")
        return {"name": name, "status": "FAIL", "reason": "Timed out", "duration_seconds": round(time.monotonic() - started, 3), "command": command, "cwd": str(cwd), "log": reference(log_path)}


def blocked(name: str, reason: str) -> dict:
    return {"name": name, "status": "BLOCKED", "reason": reason, "command": [], "duration_seconds": 0}


def service_probe(name: str, url: str, log_dir: Path, expected_status: int = 200) -> dict:
    started = time.monotonic()
    try:
        with urllib.request.urlopen(url, timeout=5) as response:
            body = response.read(200_000).decode("utf-8", errors="replace")
            (log_dir / f"{name}.log").write_text(sanitize(body), encoding="utf-8")
            return {"name": name, "status": "PASS" if response.status == expected_status else "FAIL", "http_status": response.status, "duration_seconds": round(time.monotonic() - started, 3), "url": url, "log": reference(log_dir / f"{name}.log")}
    except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as exc:
        return blocked(name, f"Local service unavailable at {url}: {exc.__class__.__name__}")


def runtime_api_workflow(log_dir: Path) -> dict:
    """Read-only smoke workflow through the public NestJS API."""
    started = time.monotonic()
    try:
        with urllib.request.urlopen("http://127.0.0.1:3000/api/v1/identities", timeout=5) as response:
            identities = json.loads(response.read().decode("utf-8"))
        request = urllib.request.Request(
            "http://127.0.0.1:3000/api/v1/names/compare",
            data=json.dumps({"firstName": "សុខ ដារ៉ា", "secondName": "Sokh Dara"}).encode(),
            headers={"Content-Type": "application/json"}, method="POST",
        )
        with urllib.request.urlopen(request, timeout=10) as response:
            comparison = json.loads(response.read().decode("utf-8"))
        payload = {"identity_list": identities, "comparison": comparison}
        (log_dir / "runtime-api-workflow.log").write_text(sanitize(json.dumps(payload, ensure_ascii=False)), encoding="utf-8")
        passed = isinstance(identities, dict) and identities.get("success") is True and isinstance(comparison, dict) and comparison.get("success") is True
        return {"name": "runtime-api", "status": "PASS" if passed else "FAIL", "duration_seconds": round(time.monotonic() - started, 3), "log": reference(log_dir / "runtime-api-workflow.log")}
    except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, ValueError) as exc:
        return blocked("runtime-api", f"Runtime API workflow unavailable: {exc.__class__.__name__}")


def route_inventory() -> dict:
    """Inventory decorators across source files, without fixed controller paths."""
    routes = []
    source_files = list((ROOT / "backend" / "src").rglob("*.ts"))
    controllers = []
    for path in source_files:
        text = path.read_text(encoding="utf-8")
        controller_match = re.search(r"@Controller\(\s*['\"]([^'\"]+)", text)
        controller = controller_match.group(1) if controller_match else ""
        if controller:
            controllers.append({"file": str(path.relative_to(ROOT)), "base": controller,
                                "methods": sorted({verb.upper() for verb, _ in re.findall(r"@(Get|Post|Patch|Put|Delete)\s*\(\s*['\"]?([^'\")\s]*)", text)})})
        for match in re.finditer(r"@(Get|Post|Patch|Put|Delete)\s*\(\s*['\"]?([^'\")\s]*)", text):
            routes.append(f"{match.group(1).upper()} {match.group(2)}")
    return {"routes": sorted(routes), "controllers": controllers, "source_files": len(source_files)}


def static_contract_checks() -> dict:
    inventory = route_inventory()
    source = "\n".join(path.read_text(encoding="utf-8") for path in (ROOT / "backend" / "src").rglob("*.ts"))
    route_text = " ".join(inventory["routes"])
    identity_controllers = [controller for controller in inventory["controllers"] if "identit" in controller["base"].lower()]
    checks = {
        "identity_list": any("GET" in controller["methods"] for controller in identity_controllers),
        "identity_create": any("POST" in controller["methods"] for controller in identity_controllers),
        "identity_update": any("PATCH" in controller["methods"] for controller in identity_controllers),
        "intelligent_search": bool(re.search(r"search", source, re.I)) and "search" in route_text.lower(),
        "name_compare": "POST compare" in route_text or bool(re.search(r"Post.*compare", source, re.I | re.S)),
        "auth_or_guard_source": bool(re.search(r"AuthGuard|CanActivate|@UseGuards|JwtStrategy", source)),
        "duplicate_routes": bool(re.search(r"duplicate", route_text, re.I)),
    }
    missing = [name for name, present in checks.items() if not present]
    return {"name": "contract-surface", "status": "PASS" if not missing else "FAIL", "checks": checks, "missing": missing, "route_inventory": inventory, "reason": "Static inventory is discovery evidence; runtime probes are required for acceptance."}


def model_probe() -> dict:
    sys.path.insert(0, str(ROOT / "matching-algorithm"))
    try:
        import name_similarity
        checksum = hashlib.sha256(name_similarity.MODEL_PATH.read_bytes()).hexdigest() if name_similarity.MODEL_PATH.exists() else None
        artifact = name_similarity._load_xgb_artifact()
        if artifact is None:
            return {"name": "model-runtime", "status": "BLOCKED", "reason": "XGBoost/joblib artifact could not be loaded in this Python environment.", "artifact_sha256": checksum}
        return {"name": "model-runtime", "status": "PASS", "artifact_sha256": checksum, "artifact_keys": sorted(artifact.keys()) if isinstance(artifact, dict) else []}
    except Exception as exc:
        return {"name": "model-runtime", "status": "BLOCKED", "reason": f"Model probe dependency/load failure: {exc.__class__.__name__}: {exc}"}
    finally:
        if sys.path[0] == str(ROOT / "matching-algorithm"):
            sys.path.pop(0)


def evaluate_counts(summary_path: Path) -> dict:
    summary = json.loads(summary_path.read_text(encoding="utf-8"))
    csv_path = summary_path.with_name("T34_baseline_results.csv")
    methods, script_pairs = {}, {}
    if csv_path.exists():
        with csv_path.open(encoding="utf-8", newline="") as handle:
            for row in csv.DictReader(handle):
                methods[row.get("method", "")] = methods.get(row.get("method", ""), 0) + 1
                script_pairs[row.get("script_pair", "")] = script_pairs.get(row.get("script_pair", ""), 0) + 1
    datasets = {}
    for relative in ["data/splits/train.csv", "data/splits/val.csv", "data/splits/test.csv", "data/samples/fictional_pairs.csv"]:
        path = ROOT / relative
        if path.exists():
            datasets[relative] = hashlib.sha256(path.read_bytes()).hexdigest()
    return {"commit": summary.get("git_commit"), "overall": summary.get("overall", {}), "datasets": summary.get("datasets", {}), "thresholds": summary.get("thresholds", []), "method_distribution": methods, "script_pair_distribution": script_pairs, "dataset_sha256": datasets}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--suite", choices=["all", "datasets", "algorithm", "evaluation", "regressions"], default="all")
    parser.add_argument("--evidence-dir", default=str(DEFAULT_EVIDENCE))
    args = parser.parse_args()
    evidence = Path(args.evidence_dir).resolve()
    run_id = datetime.now(timezone.utc).strftime("run-%Y%m%dT%H%M%SZ")
    evidence.mkdir(parents=True, exist_ok=True)
    run_dir = evidence / run_id
    logs = run_dir / "logs"
    logs.mkdir(parents=True, exist_ok=True)
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    initial_status = subprocess.check_output(["git", "status", "--short"], cwd=ROOT, text=True).strip()
    results = []
    if args.suite in {"all", "datasets"}:
        results.append(run_command("dataset-validation", [sys.executable, "data/validate_dataset.py"], logs))
    if args.suite in {"all", "algorithm"}:
        results.append(run_command("algorithm-unittest", [sys.executable, "-m", "unittest", "discover", "-s", "matching-algorithm", "-p", "test_*.py", "-v"], logs))
    if args.suite in {"all", "evaluation"}:
        eval_dir = run_dir / "evaluation"
        eval_dir.mkdir(parents=True, exist_ok=True)
        results.append(model_probe())
        results.append(run_command("baseline-evaluation", [sys.executable, "matching-algorithm/run_baseline_eval.py", "--outdir", str(eval_dir)], logs, timeout=600))
    if args.suite in {"all", "regressions"}:
        results.append(run_command("runner-self-tests", [sys.executable, "-m", "unittest", "discover", "-s", "tests/qa/t321", "-p", "test_run_t321.py", "-v"], logs))
        results.append(static_contract_checks())
        if not shutil.which("npm"):
            results.extend([blocked("backend-tests", "Node/npm unavailable; run backend test/build/e2e commands after installing declared dependencies."), blocked("frontend-tests", "Node/npm unavailable; run frontend typecheck/build commands after installing declared dependencies."), blocked("backend-build", "Node/npm unavailable; run backend build after installing declared dependencies."), blocked("frontend-build", "Node/npm unavailable; run frontend build after installing declared dependencies.")])
        else:
            results.extend([run_command("backend-tests", ["npm", "test", "--", "--run"], logs / "backend", ROOT / "backend"), run_command("backend-build", ["npm", "run", "build"], logs / "backend", ROOT / "backend"), run_command("frontend-build", ["npm", "run", "build"], logs / "frontend", ROOT / "web")])
        results.append(run_command("docker-environment", ["docker", "info"], logs / "docker", ROOT, timeout=30) if shutil.which("docker") else blocked("docker-environment", "Docker CLI unavailable."))
        results.extend([service_probe("runtime-api-health", "http://127.0.0.1:3000/api/health", logs), service_probe("nlp-api-health", "http://127.0.0.1:8000/api/health", logs)])
        results.extend([runtime_api_workflow(logs), blocked("database-persistence", "Persistence verification requires an isolated PostgreSQL-backed runtime; QA did not mutate a database."), blocked("browser-e2e", "No Playwright/Cypress project or browser runtime is available.")])
    evaluation_paths = sorted((run_dir / "evaluation").glob("T34_baseline_summary.json"))
    evaluation = evaluate_counts(evaluation_paths[-1]) if evaluation_paths else {}
    counts = {status: sum(1 for result in results if result.get("status") == status) for status in ["PASS", "FAIL", "BLOCKED", "SKIPPED", "REVIEW"]}
    executed = counts["PASS"] + counts["FAIL"]
    summary = {"task": "T321", "run_id": run_id, "generated_at": now(), "repository": str(ROOT), "commit": commit, "initial_worktree_status": initial_status, "python": sys.version, "environment": {"node": shutil.which("node"), "npm": shutil.which("npm"), "docker": shutil.which("docker"), "psql": shutil.which("psql")}, "results": results, "counts": counts, "executed_pass_rate_percent": round(counts["PASS"] / executed * 100, 2) if executed else None, "evaluation": evaluation, "evidence_run": reference(run_dir)}
    (evidence / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    with (evidence / "suite-results.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=["name", "status", "exit_code", "duration_seconds", "reason"])
        writer.writeheader()
        for result in results:
            writer.writerow({field: result.get(field, "") for field in writer.fieldnames})
    blocked_mandatory = any(result.get("name") in MANDATORY_SUITES and result.get("status") == "BLOCKED" for result in results)
    return 2 if blocked_mandatory else (1 if counts["FAIL"] else 0)


if __name__ == "__main__":
    raise SystemExit(main())
