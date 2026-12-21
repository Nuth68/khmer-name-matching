"""Fit abstention thresholds on a validation split and report held-out metrics."""

from __future__ import annotations

import argparse
from collections import defaultdict
from itertools import product
import json
from pathlib import Path
from statistics import median, quantiles
from time import perf_counter

from column_detection import BgeEncoder, ColumnDetector, MODEL_ID, MODEL_REVISION, NAME_FIELDS, SCORING_VERSION

DATA = Path(__file__).with_name("evaluation")


def fit_thresholds(detections, labels, minimum_precision=.95, minimum_support=3):
    by_target = defaultdict(list)
    for detection, label in zip(detections, labels, strict=True):
        if detection["eligible"]:
            by_target[detection["policyKey"]].append((detection["score"], detection["margin"], detection["field"] == label))

    fitted = {}
    for field, candidates in by_target.items():
        best = (0, 0.0, 0.0, 0.0)
        scores = sorted({score for score, _, _ in candidates if score >= .45})
        margins = sorted({margin for _, margin, _ in candidates if margin >= .008})
        for score, margin in product(scores, margins):
            # Use a small tolerance so a stored threshold rounds consistently.
            hit = [correct for s, m, correct in candidates if s >= score - 1e-6 and m >= margin - 1e-6]
            if len(hit) < minimum_support:
                continue
            precision = sum(hit) / len(hit)
            if precision >= minimum_precision:
                best = max(best, (len(hit), precision, score, margin))
        if best[0]:
            fitted[field] = {"score": best[2] - 1e-6, "margin": best[3] - 1e-6}
    return fitted


def evaluate(detections, labels):
    predicted = [item["field"] for item in detections]
    accepted = [(item, label) for item, label in zip(detections, labels, strict=True) if item["automatic"]]
    labeled = [(guess, label) for guess, label in zip(predicted, labels, strict=True) if label is not None]
    tp = sum(guess in NAME_FIELDS and label in NAME_FIELDS for guess, label in labeled)
    fp = sum(guess in NAME_FIELDS and label not in NAME_FIELDS for guess, label in labeled)
    fn = sum(guess not in NAME_FIELDS and label in NAME_FIELDS for guess, label in labeled)
    incorrect = sum(item["field"] != label for item, label in accepted)
    precision = tp / (tp + fp) if tp + fp else 0
    recall = tp / (tp + fn) if tp + fn else 0
    return {
        "columns": len(labels),
        "namePrecision": precision,
        "nameRecall": recall,
        "nameF1": 2 * precision * recall / (precision + recall) if precision + recall else 0,
        "fieldAccuracy": sum(guess == label for guess, label in labeled) / len(labeled),
        "automaticMappings": len(accepted),
        "automaticMappingCoverage": len(accepted) / len(labels),
        "incorrectAutomaticMappings": incorrect,
        "incorrectAutomaticMappingRate": incorrect / len(accepted) if accepted else None,
        "ambiguousColumnsAutomaticallyMapped": sum(label is None for _, label in accepted),
    }


def read_cases(path):
    cases = json.loads(path.read_text(encoding="utf-8"))
    return [dict(header=c["header"], samples=c["samples"], index=i) for i, c in enumerate(cases)], [c["field"] for c in cases]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--validation", type=Path, default=DATA / "columns_validation.json")
    parser.add_argument("--test", type=Path, default=DATA / "columns_test.json")
    parser.add_argument("--calibration-out", type=Path)
    parser.add_argument("--minimum-precision", type=float, default=.95)
    parser.add_argument("--minimum-support", type=int, default=3)
    parser.add_argument("--latency-runs", type=int, default=3)
    args = parser.parse_args()
    if args.latency_runs < 1 or args.minimum_support < 1 or not 0 < args.minimum_precision <= 1:
        parser.error("Invalid minimum support, precision, or latency runs.")
    validation, expected_validation = read_cases(args.validation)
    test, expected_test = read_cases(args.test)

    start = perf_counter()
    detector = ColumnDetector(BgeEncoder())
    startup = perf_counter() - start
    thresholds = fit_thresholds(detector.detect(validation), expected_validation, args.minimum_precision, args.minimum_support)
    detector.thresholds = thresholds
    times = []
    for _ in range(args.latency_runs):
        start = perf_counter()
        predictions = detector.detect(test)
        times.append(1000 * (perf_counter() - start))
    report = {
        "model": MODEL_ID, "revision": MODEL_REVISION, "scoringVersion": SCORING_VERSION, "thresholds": thresholds,
        "validation": evaluate(detector.detect(validation), expected_validation),
        "test": evaluate(predictions, expected_test),
        "modelStartupSeconds": startup,
        "testBatchMedianMs": median(times),
        "testBatchP95Ms": quantiles(times, n=20, method="inclusive")[-1] if len(times) > 1 else times[0],
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if args.calibration_out:
        args.calibration_out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
