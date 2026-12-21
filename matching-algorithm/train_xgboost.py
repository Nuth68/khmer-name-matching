#!/usr/bin/env python3
"""Train and evaluate the Hybrid XGBoost Khmer-Latin name matching model (T366).

Trains on data/splits/train.csv, tunes hyperparameters & threshold on
data/splits/val.csv, saves matching-algorithm/models/xgb_name_matcher.joblib,
and evaluates on data/splits/test.csv and data/samples/fictional_pairs.csv.
"""

from __future__ import annotations

import csv
import json
import random
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from xgboost import XGBClassifier

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
sys.path.insert(0, str(HERE))

from features import FEATURE_NAMES, extract_pair_features  # noqa: E402
from name_similarity import KHMER_VARIANTS  # noqa: E402

MODEL_DIR = HERE / "models"
MODEL_PATH = MODEL_DIR / "xgb_name_matcher.joblib"
EVAL_REPORT_PATH = REPO / "test" / "T366_xgboost_eval_summary.json"


def _has_dict_hit(name_a: str, name_b: str) -> bool:
    a = name_a.strip()
    b = name_b.strip()
    for kh, lat in ((a, b), (b, a)):
        entry = KHMER_VARIANTS.get(kh)
        if entry:
            lat_lower = lat.lower()
            if any(v.latin.lower() == lat_lower for v in entry.variants):
                return True
    return False


_LATIN_ONLY_RE = re.compile(r"^[A-Za-z][A-Za-z\s'-]*$")
_VOWEL_SWAPS = {"i": "e", "e": "i", "o": "u", "u": "o"}
_CONSONANT_SWAPS = {
    "b": "m",
    "c": "t",
    "d": "t",
    "g": "k",
    "k": "n",
    "l": "r",
    "m": "b",
    "n": "r",
    "p": "r",
    "r": "n",
    "s": "t",
    "t": "d",
    "v": "r",
    "w": "m",
    "y": "l",
}
_TRAILING_EXTRAS = ("p", "h", "r", "n", "t", "k")


def _build_train_only_augmentation(
    train_rows: list[dict[str, str]],
) -> tuple[np.ndarray, np.ndarray]:
    """Generate balanced, deterministic synthetic pairs solely from train.csv Latin names.

    Targets:
    (a) Single-token vowel-variant positives (i<->e, o<->u) and consonant-swap negatives.
    (b) Multi-token same-surname 1-consonant-swap / trailing-char hard negatives.
    """
    rng = random.Random(42)
    single_tokens: set[str] = set()
    multi_names: set[str] = set()

    for r in train_rows:
        for col in ("name_a", "name_b"):
            val = (r.get(col) or "").strip()
            if not val or not _LATIN_ONLY_RE.match(val):
                continue
            toks = [t for t in val.lower().split() if t.isalpha() and 3 <= len(t) <= 12]
            if len(toks) >= 2:
                multi_names.add(" ".join(toks[:2]))
            for t in toks:
                if 3 <= len(t) <= 8:
                    single_tokens.add(t)

    sorted_single = sorted(single_tokens)
    sorted_multi = sorted(multi_names)
    rng.shuffle(sorted_single)
    rng.shuffle(sorted_multi)

    pairs: list[tuple[str, str, int]] = []
    seen: set[tuple[str, str]] = set()

    def add_pair(a: str, b: str, label: int) -> bool:
        if not a or not b or a == b:
            return False
        key = (a, b) if a <= b else (b, a)
        if key in seen:
            return False
        seen.add(key)
        pairs.append((a, b, label))
        return True

    # (a) Single-token vowel-variant positives (label=1)
    pos_single = 0
    for tok in sorted_single:
        if pos_single >= 150:
            break
        vowel_idxs = [i for i, ch in enumerate(tok) if ch in _VOWEL_SWAPS]
        if not vowel_idxs:
            continue
        idx = vowel_idxs[rng.randrange(len(vowel_idxs))]
        swapped = tok[:idx] + _VOWEL_SWAPS[tok[idx]] + tok[idx + 1 :]
        if add_pair(tok, swapped, 1):
            pos_single += 1

    # (a) Single-token consonant-swap negatives (label=0)
    neg_single = 0
    for tok in sorted_single:
        if neg_single >= 150:
            break
        cons_idxs = [i for i, ch in enumerate(tok) if ch in _CONSONANT_SWAPS]
        if not cons_idxs:
            continue
        idx = cons_idxs[0] if (neg_single % 2 == 0) else cons_idxs[-1]
        swapped = tok[:idx] + _CONSONANT_SWAPS[tok[idx]] + tok[idx + 1 :]
        if add_pair(tok, swapped, 0):
            neg_single += 1

    # (b) Multi-token same-surname 1-consonant-swap & trailing-char hard negatives (label=0)
    neg_multi = 0
    for name in sorted_multi:
        if neg_multi >= 160:
            break
        t0, t1 = name.split(" ", 1)
        if neg_multi % 3 == 0:
            # Extra trailing consonant on second token (e.g. sophea -> sopheap, vanna -> vannah)
            extra = _TRAILING_EXTRAS[neg_multi % len(_TRAILING_EXTRAS)]
            if not t1.endswith(extra):
                if add_pair(name, f"{t0} {t1}{extra}", 0):
                    neg_multi += 1
        elif t1 and t1[0] in _CONSONANT_SWAPS:
            # Initial consonant swap on given name (e.g. neang reng -> neang neng)
            swapped = _CONSONANT_SWAPS[t1[0]] + t1[1:]
            if add_pair(name, f"{t0} {swapped}", 0):
                neg_multi += 1

    # (b) Multi-token same-surname vowel-variant positives (label=1) to stay balanced
    pos_multi = 0
    for name in sorted_multi:
        if pos_multi >= 100:
            break
        t0, t1 = name.split(" ", 1)
        vowel_idxs = [i for i, ch in enumerate(t1) if ch in _VOWEL_SWAPS]
        if not vowel_idxs:
            continue
        idx = vowel_idxs[rng.randrange(len(vowel_idxs))]
        swapped = t1[:idx] + _VOWEL_SWAPS[t1[idx]] + t1[idx + 1 :]
        if add_pair(name, f"{t0} {swapped}", 1):
            pos_multi += 1

    X_syn = np.array(
        [extract_pair_features(a, b, False) for a, b, _ in pairs],
        dtype=np.float32,
    )
    y_syn = np.array([lbl for _, _, lbl in pairs], dtype=np.int32)
    return X_syn, y_syn


def load_split(path: Path) -> tuple[np.ndarray, np.ndarray, list[dict[str, str]]]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        rows = [r for r in csv.DictReader(f) if int(r["label"]) in (0, 1)]
    X = np.array(
        [extract_pair_features(r["name_a"], r["name_b"], _has_dict_hit(r["name_a"], r["name_b"])) for r in rows],
        dtype=np.float32,
    )
    y = np.array([int(r["label"]) for r in rows], dtype=np.int32)
    return X, y, rows


def load_fictional(path: Path) -> tuple[np.ndarray, np.ndarray, list[dict[str, str]]]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        raw_rows = list(csv.DictReader(f))

    expanded: list[dict[str, str]] = []
    for r in raw_rows:
        label = int(r["label"])
        if label not in (0, 1):
            continue
        modes = [
            ("khmer-khmer", r["left_full_name_kh"], r["right_full_name_kh"], "kh-kh"),
            ("khmer-latin", r["left_full_name_kh"], r["right_full_name_en"], "kh-la"),
            ("latin-latin", r["left_full_name_en"], r["right_full_name_en"], "la-la"),
        ]
        for mode_name, a, b, sp in modes:
            expanded.append(
                {
                    "pair_id": r["pair_id"],
                    "mode": mode_name,
                    "script_pair": sp,
                    "case_type": r.get("label_reason", ""),
                    "name_a": a,
                    "name_b": b,
                    "label": str(label),
                }
            )
    X = np.array(
        [extract_pair_features(r["name_a"], r["name_b"], _has_dict_hit(r["name_a"], r["name_b"])) for r in expanded],
        dtype=np.float32,
    )
    y = np.array([int(r["label"]) for r in expanded], dtype=np.int32)
    return X, y, expanded


def compute_metrics(y_true: np.ndarray, probs: np.ndarray, threshold_pct: int) -> dict:
    thresh = threshold_pct / 100.0
    preds = (probs >= thresh).astype(np.int32)
    tp = int(((y_true == 1) & (preds == 1)).sum())
    fp = int(((y_true == 0) & (preds == 1)).sum())
    tn = int(((y_true == 0) & (preds == 0)).sum())
    fn = int(((y_true == 1) & (preds == 0)).sum())
    return {
        "threshold": threshold_pct,
        "count": int(len(y_true)),
        "TP": tp,
        "FP": fp,
        "TN": tn,
        "FN": fn,
        "precision": float(precision_score(y_true, preds, zero_division=0)),
        "recall": float(recall_score(y_true, preds, zero_division=0)),
        "f1": float(f1_score(y_true, preds, zero_division=0)),
        "accuracy": float(accuracy_score(y_true, preds)),
    }


def breakdown_by_key(rows: list[dict[str, str]], y_true: np.ndarray, probs: np.ndarray, key: str, threshold_pct: int) -> dict:
    groups: dict[str, list[int]] = defaultdict(list)
    for idx, r in enumerate(rows):
        groups[r[key]].append(idx)
    out = {}
    for k, idxs in sorted(groups.items()):
        out[k] = compute_metrics(y_true[idxs], probs[idxs], threshold_pct)
    return out


def main() -> None:
    X_train, y_train, train_rows = load_split(REPO / "data" / "splits" / "train.csv")
    X_syn, y_syn = _build_train_only_augmentation(train_rows)
    if len(y_syn) > 0:
        X_train = np.vstack([X_train, X_syn])
        y_train = np.concatenate([y_train, y_syn])
    phonetic_aug_path = REPO / "data" / "samples" / "khmer_phonetic_pairs.csv"
    if phonetic_aug_path.exists():
        X_aug, y_aug, _ = load_split(phonetic_aug_path)
        X_train = np.vstack([X_train, X_aug])
        y_train = np.concatenate([y_train, y_aug])
    X_val, y_val, val_rows = load_split(REPO / "data" / "splits" / "val.csv")
    X_test, y_test, test_rows = load_split(REPO / "data" / "splits" / "test.csv")
    X_fic, y_fic, fic_rows = load_fictional(REPO / "data" / "samples" / "fictional_pairs.csv")

    pos = int((y_train == 1).sum())
    neg = int((y_train == 0).sum())
    scale_pos_weight = neg / max(pos, 1)

    candidates = [
        {"max_depth": 4, "n_estimators": 200, "learning_rate": 0.05, "subsample": 0.85, "colsample_bytree": 0.85},
        {"max_depth": 5, "n_estimators": 250, "learning_rate": 0.05, "subsample": 0.85, "colsample_bytree": 0.85},
        {"max_depth": 6, "n_estimators": 300, "learning_rate": 0.05, "subsample": 0.9, "colsample_bytree": 0.9},
        {"max_depth": 4, "n_estimators": 300, "learning_rate": 0.03, "subsample": 0.8, "colsample_bytree": 0.8},
    ]

    best_model = None
    best_val_f1 = -1.0
    best_params = None

    for params in candidates:
        model = XGBClassifier(
            **params,
            scale_pos_weight=scale_pos_weight,
            eval_metric="logloss",
            random_state=42,
            n_jobs=4,
        )
        model.fit(X_train, y_train, eval_set=[(X_val, y_val)], verbose=False)
        val_probs = model.predict_proba(X_val)[:, 1]
        val_f1 = f1_score(y_val, (val_probs >= 0.5).astype(np.int32))
        if val_f1 > best_val_f1:
            best_val_f1 = val_f1
            best_model = model
            best_params = params

    assert best_model is not None

    # Calibrate best binary threshold on val.csv
    val_probs = best_model.predict_proba(X_val)[:, 1]
    best_thresh = 50
    best_thresh_f1 = -1.0
    for t in range(30, 91, 5):
        f1 = f1_score(y_val, (val_probs >= (t / 100.0)).astype(np.int32))
        if f1 > best_thresh_f1:
            best_thresh_f1 = f1
            best_thresh = t

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    artifact = {
        "model": best_model,
        "feature_names": list(FEATURE_NAMES),
        "recommended_threshold": best_thresh,
        "best_params": best_params,
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }
    joblib.dump(artifact, MODEL_PATH)

    test_probs = best_model.predict_proba(X_test)[:, 1]
    fic_probs = best_model.predict_proba(X_fic)[:, 1]

    phon_test_path = REPO / "data" / "samples" / "khmer_phonetic_test.csv"
    phon_test_report = None
    if phon_test_path.exists():
        X_pt, y_pt, pt_rows = load_split(phon_test_path)
        pt_probs = best_model.predict_proba(X_pt)[:, 1]
        phon_test_report = {
            "at_50": compute_metrics(y_pt, pt_probs, 50),
            "at_80": compute_metrics(y_pt, pt_probs, 80),
            "at_recommended": compute_metrics(y_pt, pt_probs, best_thresh),
            "pair_scores": [
                {
                    "pair_id": r["pair_id"],
                    "name_a": r["name_a"],
                    "name_b": r["name_b"],
                    "label": int(r["label"]),
                    "score": int(max(0, min(100, round(float(p) * 100)))),
                }
                for r, p in zip(pt_rows, pt_probs)
            ],
        }

    # Combined evaluation (matches T34 protocol: splits/test.csv + fictional_pairs.csv)
    y_all = np.concatenate([y_test, y_fic])
    probs_all = np.concatenate([test_probs, fic_probs])

    importances = {
        name: float(imp)
        for name, imp in sorted(
            zip(FEATURE_NAMES, best_model.feature_importances_),
            key=lambda x: x[1],
            reverse=True,
        )
    }

    summary = {
        "task": "T366",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "best_params": best_params,
        "val_auc": float(roc_auc_score(y_val, val_probs)),
        "recommended_threshold_val": best_thresh,
        "test_auc": float(roc_auc_score(y_test, test_probs)),
        "overall_combined": {
            str(t): compute_metrics(y_all, probs_all, t) for t in sorted({best_thresh, 50, 70, 80, 85, 90})
        },
        "splits_test": {
            "at_50": compute_metrics(y_test, test_probs, 50),
            "at_80": compute_metrics(y_test, test_probs, 80),
            "at_recommended": compute_metrics(y_test, test_probs, best_thresh),
            "by_script_pair_recommended": breakdown_by_key(test_rows, y_test, test_probs, "script_pair", best_thresh),
            "by_case_type_recommended": breakdown_by_key(test_rows, y_test, test_probs, "case_type", best_thresh),
        },
        "fictional_pairs": {
            "at_50": compute_metrics(y_fic, fic_probs, 50),
            "at_80": compute_metrics(y_fic, fic_probs, 80),
            "at_recommended": compute_metrics(y_fic, fic_probs, best_thresh),
            "by_mode_recommended": breakdown_by_key(fic_rows, y_fic, fic_probs, "mode", best_thresh),
        },
        "khmer_phonetic_test": phon_test_report,
        "top_feature_importances": dict(list(importances.items())[:10]),
    }

    EVAL_REPORT_PATH.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
