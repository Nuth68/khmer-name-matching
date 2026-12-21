"""Feature engineering pipeline for Hybrid XGBoost Khmer-Latin name matching."""

from __future__ import annotations

import re
from typing import Sequence

from rapidfuzz import fuzz
from rapidfuzz.distance import JaroWinkler

from khmer_nlp import (
    detect_script,
    phonetic_key,
    phonetic_oe_i_key,
    strip_honorifics,
    to_latin_representation,
)

FEATURE_NAMES: tuple[str, ...] = (
    "is_kh_kh",
    "is_la_la",
    "is_kh_la",
    "had_honorific",
    "raw_norm_ratio",
    "raw_spaceless_ratio",
    "lat_ratio",
    "lat_spaceless_ratio",
    "lat_token_sort_ratio",
    "lat_token_set_ratio",
    "lat_jaro_winkler",
    "phon_ratio",
    "phon_spaceless_ratio",
    "phon_token_sort_ratio",
    "phon_jaro_winkler",
    "lat_bigram_jaccard",
    "lat_trigram_jaccard",
    "phon_bigram_jaccard",
    "len_ratio",
    "token_count_diff",
    "min_greedy_token_phon_sim",
    "mean_greedy_token_phon_sim",
    "dict_hit",
    "oe_i_phon_ratio",
    "mean_token_last_char_match",
    "raw_last_char_match",
    "min_token_consonant_ratio",
    "unmatched_token_initial_match",
    "min_token_vowel_norm_ratio",
    "unmatched_token_coda_match",
)

_VOWELS_RE = re.compile(r"[aeiouy]")
_VOWEL_IEY_RE = re.compile(r"[iey]")
_VOWEL_OU_RE = re.compile(r"[ou]")


def _strip_vowels(tok: str) -> str:
    return _VOWELS_RE.sub("", tok)


def _norm_vowels(tok: str) -> str:
    return _VOWEL_OU_RE.sub("o", _VOWEL_IEY_RE.sub("i", tok))


def _unmatched_token_features(
    lat_tokens_a: Sequence[str],
    lat_tokens_b: Sequence[str],
) -> tuple[float, float, float, float]:
    """Compare only the unmatched tokens after removing shared exact/phonetic tokens.

    Returns (min_token_consonant_ratio, unmatched_token_initial_match,
             min_token_vowel_norm_ratio, unmatched_token_coda_match).
    """
    if not lat_tokens_a or not lat_tokens_b:
        return 0.0, 0.0, 0.0, 0.0

    # Single-token pairs: treat the whole token as the unmatched token.
    if len(lat_tokens_a) == 1 and len(lat_tokens_b) == 1:
        pairs = [(lat_tokens_a[0], lat_tokens_b[0])]
    else:
        # Remove shared exact tokens (multiset matching).
        rem_a = list(lat_tokens_a)
        rem_b = list(lat_tokens_b)
        still_a: list[str] = []
        for ta in rem_a:
            if ta in rem_b:
                rem_b.remove(ta)
            else:
                still_a.append(ta)

        # Also remove shared phonetic tokens if any remain on both sides.
        if still_a and rem_b:
            phon_b = [phonetic_key(tb) for tb in rem_b]
            final_a: list[str] = []
            for ta in still_a:
                pa = phonetic_key(ta)
                if pa in phon_b:
                    idx = phon_b.index(pa)
                    phon_b.pop(idx)
                    rem_b.pop(idx)
                else:
                    final_a.append(ta)
            still_a = final_a

        if not still_a and not rem_b:
            return 1.0, 1.0, 1.0, 1.0
        if not still_a or not rem_b:
            return 0.0, 0.0, 0.0, 0.0

        # Greedily align remaining unmatched tokens.
        shorter, longer = (still_a, rem_b) if len(still_a) <= len(rem_b) else (rem_b, still_a)
        used: set[int] = set()
        pairs = []
        for ta in shorter:
            best_idx = -1
            best_sim = -1.0
            for idx, tb in enumerate(longer):
                if idx in used:
                    continue
                sim = fuzz.ratio(ta, tb) / 100.0
                if sim > best_sim:
                    best_sim = sim
                    best_idx = idx
            if best_idx >= 0:
                used.add(best_idx)
                pairs.append((ta, longer[best_idx]))

    cons_ratios: list[float] = []
    init_matches: list[float] = []
    vowel_ratios: list[float] = []
    coda_matches: list[float] = []

    for ta, tb in pairs:
        ca, cb = _strip_vowels(ta), _strip_vowels(tb)
        cons_ratios.append(fuzz.ratio(ca, cb) / 100.0 if (ca or cb) else 1.0)
        # Keep initial comparison strict (do not collapse d/t).
        init_matches.append(1.0 if (ta and tb and ta[0] == tb[0]) else 0.0)
        va, vb = _norm_vowels(ta), _norm_vowels(tb)
        vowel_ratios.append(fuzz.ratio(va, vb) / 100.0 if (va or vb) else 1.0)
        coda_matches.append(1.0 if (ta and tb and ta[-1] == tb[-1]) else 0.0)

    return (
        min(cons_ratios),
        min(init_matches),
        min(vowel_ratios),
        min(coda_matches),
    )


def _ngrams(text: str, n: int) -> set[str]:
    if not text:
        return set()
    if len(text) < n:
        return {text}
    return {text[i : i + n] for i in range(len(text) - n + 1)}


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a and not b:
        return 1.0
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def _greedy_token_pair_stats(tokens_a: Sequence[str], tokens_b: Sequence[str]) -> tuple[float, float]:
    """Match tokens greedily by phonetic similarity; return (min_sim, mean_sim).

    Catches hard negatives where one name part matches (e.g. shared surname)
    while another name part is completely different, without penalizing swapped order.
    """
    if not tokens_a or not tokens_b:
        return 0.0, 0.0

    # Handle single-token spaceless Khmer vs multi-token Latin/Khmer
    if len(tokens_a) == 1 or len(tokens_b) == 1:
        joined_a = "".join(tokens_a)
        joined_b = "".join(tokens_b)
        sim = fuzz.ratio(joined_a, joined_b) / 100.0
        return sim, sim

    shorter, longer = (tokens_a, tokens_b) if len(tokens_a) <= len(tokens_b) else (tokens_b, tokens_a)
    used: set[int] = set()
    sims: list[float] = []
    for ta in shorter:
        best_idx = -1
        best_sim = -1.0
        for idx, tb in enumerate(longer):
            if idx in used:
                continue
            sim = fuzz.ratio(ta, tb) / 100.0
            if sim > best_sim:
                best_sim = sim
                best_idx = idx
        if best_idx >= 0:
            used.add(best_idx)
            sims.append(best_sim)

    if not sims:
        return 0.0, 0.0
    return min(sims), sum(sims) / len(sims)


def extract_pair_features(
    name_a: str,
    name_b: str,
    dict_hit: bool = False,
) -> list[float]:
    """Extract deterministic numeric feature vector for a (name_a, name_b) pair."""
    norm_a, had_h_a = strip_honorifics(name_a)
    norm_b, had_h_b = strip_honorifics(name_b)

    script_a = detect_script(norm_a)
    script_b = detect_script(norm_b)
    is_kh_kh = 1.0 if (script_a == "khmer" and script_b == "khmer") else 0.0
    is_la_la = 1.0 if (script_a == "latin" and script_b == "latin") else 0.0
    is_kh_la = 1.0 if not is_kh_kh and not is_la_la else 0.0
    had_honorific = 1.0 if (had_h_a or had_h_b) else 0.0

    raw_a = norm_a.lower()
    raw_b = norm_b.lower()
    raw_ns_a = raw_a.replace(" ", "")
    raw_ns_b = raw_b.replace(" ", "")

    raw_norm_ratio = fuzz.ratio(raw_a, raw_b) / 100.0
    raw_spaceless_ratio = fuzz.ratio(raw_ns_a, raw_ns_b) / 100.0

    lat_a = to_latin_representation(name_a)
    lat_b = to_latin_representation(name_b)
    lat_ns_a = lat_a.replace(" ", "")
    lat_ns_b = lat_b.replace(" ", "")

    lat_ratio = fuzz.ratio(lat_a, lat_b) / 100.0
    lat_spaceless_ratio = fuzz.ratio(lat_ns_a, lat_ns_b) / 100.0
    lat_token_sort_ratio = fuzz.token_sort_ratio(lat_a, lat_b) / 100.0
    lat_token_set_ratio = fuzz.token_set_ratio(lat_a, lat_b) / 100.0
    lat_jaro_winkler = float(JaroWinkler.normalized_similarity(lat_a, lat_b))

    phon_a = phonetic_key(lat_a)
    phon_b = phonetic_key(lat_b)
    phon_ns_a = phon_a.replace(" ", "")
    phon_ns_b = phon_b.replace(" ", "")

    phon_ratio = fuzz.ratio(phon_a, phon_b) / 100.0
    phon_spaceless_ratio = fuzz.ratio(phon_ns_a, phon_ns_b) / 100.0
    phon_token_sort_ratio = fuzz.token_sort_ratio(phon_a, phon_b) / 100.0
    phon_jaro_winkler = float(JaroWinkler.normalized_similarity(phon_a, phon_b))

    lat_bigram_jaccard = _jaccard(_ngrams(lat_ns_a, 2), _ngrams(lat_ns_b, 2))
    lat_trigram_jaccard = _jaccard(_ngrams(lat_ns_a, 3), _ngrams(lat_ns_b, 3))
    phon_bigram_jaccard = _jaccard(_ngrams(phon_ns_a, 2), _ngrams(phon_ns_b, 2))

    max_len = max(len(phon_ns_a), len(phon_ns_b), 1)
    min_len = min(len(phon_ns_a), len(phon_ns_b))
    len_ratio = min_len / max_len

    tokens_a = phon_a.split()
    tokens_b = phon_b.split()
    token_count_diff = float(abs(len(tokens_a) - len(tokens_b)))
    min_tok_sim, mean_tok_sim = _greedy_token_pair_stats(tokens_a, tokens_b)

    oe_i_a = phonetic_oe_i_key(lat_a)
    oe_i_b = phonetic_oe_i_key(lat_b)
    oe_i_phon_ratio = fuzz.ratio(oe_i_a, oe_i_b) / 100.0

    # Trailing-character / coda agreement helps catch hard negatives like
    # Vanna vs Vannah, សុភា vs សុភាព, and រិទ្ធ vs រិទ្ធី.
    raw_last_char_match = (
        1.0 if (raw_ns_a and raw_ns_b and raw_ns_a[-1] == raw_ns_b[-1]) else 0.0
    )
    lat_tokens_a = lat_a.split()
    lat_tokens_b = lat_b.split()
    mean_token_last_char_match = 0.0
    if lat_tokens_a and lat_tokens_b:
        if len(lat_tokens_a) == 1 or len(lat_tokens_b) == 1:
            ja = "".join(lat_tokens_a)
            jb = "".join(lat_tokens_b)
            mean_token_last_char_match = 1.0 if (ja and jb and ja[-1] == jb[-1]) else 0.0
        else:
            shorter, longer = (
                (lat_tokens_a, lat_tokens_b)
                if len(lat_tokens_a) <= len(lat_tokens_b)
                else (lat_tokens_b, lat_tokens_a)
            )
            used_lat: set[int] = set()
            last_matches: list[float] = []
            for ta in shorter:
                best_idx = -1
                best_sim = -1.0
                for idx, tb in enumerate(longer):
                    if idx in used_lat:
                        continue
                    sim = fuzz.ratio(ta, tb) / 100.0
                    if sim > best_sim:
                        best_sim = sim
                        best_idx = idx
                if best_idx >= 0:
                    used_lat.add(best_idx)
                    last_matches.append(
                        1.0 if (ta and longer[best_idx] and ta[-1] == longer[best_idx][-1]) else 0.0
                    )
            if last_matches:
                mean_token_last_char_match = sum(last_matches) / len(last_matches)

    (
        min_token_consonant_ratio,
        unmatched_token_initial_match,
        min_token_vowel_norm_ratio,
        unmatched_token_coda_match,
    ) = _unmatched_token_features(lat_tokens_a, lat_tokens_b)

    return [
        is_kh_kh,
        is_la_la,
        is_kh_la,
        had_honorific,
        raw_norm_ratio,
        raw_spaceless_ratio,
        lat_ratio,
        lat_spaceless_ratio,
        lat_token_sort_ratio,
        lat_token_set_ratio,
        lat_jaro_winkler,
        phon_ratio,
        phon_spaceless_ratio,
        phon_token_sort_ratio,
        phon_jaro_winkler,
        lat_bigram_jaccard,
        lat_trigram_jaccard,
        phon_bigram_jaccard,
        len_ratio,
        token_count_diff,
        min_tok_sim,
        mean_tok_sim,
        1.0 if dict_hit else 0.0,
        oe_i_phon_ratio,
        mean_token_last_char_match,
        raw_last_char_match,
        min_token_consonant_ratio,
        unmatched_token_initial_match,
        min_token_vowel_norm_ratio,
        unmatched_token_coda_match,
    ]
