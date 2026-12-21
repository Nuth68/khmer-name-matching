"""Khmer-specific normalization, rule-based romanization, and phonetic encoding.

Designed for T366 to resolve:
1. Cross-script (kh-la) unavailability via rule-based Khmer -> Latin romanization.
2. Order/format variations (missing spaces, swapped tokens, honorifics).
3. Romanisation & phonetic spelling variants (e.g., kh/k, ph/p, oeu/oe, doubled letters).
"""

from __future__ import annotations

import re
import unicodedata

ZERO_WIDTH_RE = re.compile(r"[\u200b\u200c\u200d\ufeff]")
WHITESPACE_RE = re.compile(r"\s+")
PUNCT_RE = re.compile(r"[^\w\s\u1780-\u17ff]", re.UNICODE)

KHMER_HONORIFICS = (
    "សម្តេច",
    "សម្ដេច",
    "អ្នកឧកញ៉ា",
    "ឧកញ៉ា",
    "លោកជំទាវ",
    "ឯកឧត្តម",
    "ឯកឧត្ដម",
    "លោកស្រី",
    "អ្នកស្រី",
    "អ្នកនាង",
    "លោក",
    "កញ្ញា",
    "បណ្ឌិត",
    "វេជ្ជបណ្ឌិត",
)

LATIN_HONORIFICS = {
    "samdech",
    "oknha",
    "neak",
    "lok",
    "chomteav",
    "mr",
    "mrs",
    "ms",
    "miss",
    "dr",
    "prof",
    "he",
    "h.e",
    "gen",
}

# Consonants: (romanized_base, is_o_series)
KHMER_CONSONANTS: dict[str, tuple[str, bool]] = {
    "ក": ("k", False),
    "ខ": ("kh", False),
    "គ": ("k", True),
    "ឃ": ("kh", True),
    "ង": ("ng", True),
    "ច": ("ch", False),
    "ឆ": ("chh", False),
    "ជ": ("ch", True),
    "ឈ": ("chh", True),
    "ញ": ("nh", True),
    "ដ": ("d", False),
    "ឋ": ("th", False),
    "ឌ": ("d", True),
    "ឍ": ("th", True),
    "ណ": ("n", False),
    "ត": ("t", False),
    "ថ": ("th", False),
    "ទ": ("t", True),
    "ធ": ("th", True),
    "ន": ("n", True),
    "ប": ("b", False),
    "ផ": ("ph", False),
    "ព": ("p", True),
    "ភ": ("ph", True),
    "ម": ("m", True),
    "យ": ("y", True),
    "រ": ("r", True),
    "ល": ("l", True),
    "វ": ("v", True),
    "ឝ": ("s", False),
    "ឞ": ("s", False),
    "ស": ("s", False),
    "ហ": ("h", False),
    "ឡ": ("l", False),
    "អ": ("", False),
}

# Dependent vowels: (a_series, o_series)
KHMER_VOWELS: dict[str, tuple[str, str]] = {
    "ា": ("a", "ea"),
    "ិ": ("e", "i"),
    "ី": ("ei", "i"),
    "ឹ": ("oe", "oe"),
    "ឺ": ("oe", "oe"),
    "ុ": ("o", "u"),
    "ូ": ("ou", "u"),
    "ួ": ("ua", "ua"),
    "ើ": ("aeu", "oe"),
    "ឿ": ("oeu", "oeu"),
    "ៀ": ("ie", "ie"),
    "េ": ("e", "e"),
    "ែ": ("ae", "eae"),
    "ៃ": ("ai", "ey"),
    "ោ": ("o", "o"),
    "ៅ": ("au", "ov"),
    "ំ": ("am", "um"),
    "ះ": ("ah", "eah"),
    "ៈ": ("a", "ea"),
}

KHMER_INDEPENDENT_VOWELS: dict[str, str] = {
    "ឥ": "e",
    "ឦ": "ei",
    "ឧ": "o",
    "ឨ": "ok",
    "ឩ": "ou",
    "ឪ": "ov",
    "ឫ": "roe",
    "ឬ": "roeu",
    "ឭ": "loe",
    "ឮ": "loeu",
    "ឯ": "ae",
    "ឰ": "ai",
    "ឱ": "o",
    "ឲ": "o",
    "ឳ": "au",
}

COENG = "\u17d2"  # ្
MUUSIKATOAN = "\u17c9"  # ៉ -> shifts o-series to a-series / ប៉ -> p
TRIISAP = "\u17ca"  # ៊ -> shifts a-series to o-series
BANTAK = "\u17cb"  # ់
ROBAT = "\u17cc"  # ៌
TOANDAKHIAT = "\u17cd"  # ៍ (silences previous consonant)
SANHYOOK_SANNYA = "\u17d0"  # ័


def is_khmer_char(ch: str) -> bool:
    return "\u1780" <= ch <= "\u17ff"


def detect_script(text: str) -> str:
    has_khmer = any(is_khmer_char(ch) for ch in text)
    has_latin = any(("a" <= ch.lower() <= "z") for ch in text)
    if has_khmer and has_latin:
        return "mixed"
    if has_khmer:
        return "khmer"
    if has_latin:
        return "latin"
    return "other"


def normalize_text(text: str) -> str:
    """Unicode NFC, strip zero-width chars, normalize Khmer vowel order and spaces."""
    cleaned = unicodedata.normalize("NFC", text or "")
    cleaned = ZERO_WIDTH_RE.sub("", cleaned)
    # Normalize visually identical Khmer vowel typing orders (e.g. ុី vs ីុ, ុំ vs ំុ)
    cleaned = re.sub("([\u17b7\u17b8\u17b9\u17ba\u17c6])\u17bb", "\u17bb\\1", cleaned)
    # Split camelCase before lowercasing (e.g. "pichRoth" -> "pich Roth")
    cleaned = re.sub(r"([a-z])([A-Z])", r"\1 \2", cleaned)
    cleaned = cleaned.replace("-", " ").replace("_", " ").replace(".", " ")
    cleaned = PUNCT_RE.sub(" ", cleaned)
    cleaned = WHITESPACE_RE.sub(" ", cleaned).strip()
    return cleaned


def strip_honorifics(text: str) -> tuple[str, bool]:
    """Remove common Khmer/Latin titles and return (stripped_text, had_honorific)."""
    norm = normalize_text(text)
    if not norm:
        return "", False

    had = False
    for prefix in KHMER_HONORIFICS:
        if norm.startswith(prefix):
            remainder = norm[len(prefix) :].strip()
            if not remainder:
                continue
            # "កញ្ញា" (Kanha) is also a common given name; only strip as a title when 2+ name tokens remain.
            if prefix == "កញ្ញា" and len(remainder.split()) < 2:
                continue
            norm = remainder
            had = True
            break

    tokens = norm.split()
    filtered = [t for t in tokens if t.lower() not in LATIN_HONORIFICS]
    if len(filtered) < len(tokens) and filtered:
        had = True
        norm = " ".join(filtered)

    return norm, had


def romanize_khmer(text: str) -> str:
    """Rule-based Khmer -> Latin romanization for cross-script comparison."""
    norm = normalize_text(text)
    if not norm:
        return ""

    out: list[str] = []
    i = 0
    n = len(norm)
    current_o_series = False
    has_vowel_in_syllable = True

    while i < n:
        ch = norm[i]

        if ch == " ":
            out.append(" ")
            has_vowel_in_syllable = True
            current_o_series = False
            i += 1
            continue

        if "a" <= ch.lower() <= "z" or ch.isdigit():
            out.append(ch.lower())
            has_vowel_in_syllable = True
            i += 1
            continue

        if ch in KHMER_INDEPENDENT_VOWELS:
            out.append(KHMER_INDEPENDENT_VOWELS[ch])
            has_vowel_in_syllable = True
            i += 1
            continue

        if ch == COENG:
            # Subscript consonant
            if i + 1 < n and norm[i + 1] in KHMER_CONSONANTS:
                # Word-final subscript យ (្យ, e.g. រម្យ, ភិរម្យ) is silent in Khmer
                if norm[i + 1] == "យ" and (i + 2 >= n or norm[i + 2] == " "):
                    i += 2
                    continue
                sub_rom, _ = KHMER_CONSONANTS[norm[i + 1]]
                out.append(sub_rom)
                i += 2
                continue
            i += 1
            continue

        if ch == TOANDAKHIAT:
            # Silences the preceding consonant if just appended
            if out and out[-1] and out[-1] != " ":
                out.pop()
            i += 1
            continue

        if ch == MUUSIKATOAN:
            current_o_series = False
            if out and out[-1] == "b":
                out[-1] = "p"
            i += 1
            continue

        if ch == TRIISAP:
            current_o_series = True
            i += 1
            continue

        if ch in (BANTAK, ROBAT, SANHYOOK_SANNYA, "\u17ce", "\u17cf", "\u17d1", "\u17d3"):
            i += 1
            continue

        if ch in KHMER_VOWELS:
            a_form, o_form = KHMER_VOWELS[ch]
            # Handle compound ុំ / ាំ / ោៈ
            if ch == "ុ" and i + 1 < n and norm[i + 1] == "ំ":
                out.append("om")
                has_vowel_in_syllable = True
                i += 2
                continue
            if ch == "ា" and i + 1 < n and norm[i + 1] == "ំ":
                out.append("am")
                has_vowel_in_syllable = True
                i += 2
                continue
            out.append(o_form if current_o_series else a_form)
            has_vowel_in_syllable = True
            i += 1
            continue

        if ch in KHMER_CONSONANTS:
            rom, is_o = KHMER_CONSONANTS[ch]
            # Insert inherent vowel for the previous consonant when this consonant
            # is not followed by an explicit vowel (including codas before COENG or word-end).
            next_ch = norm[i + 1] if i + 1 < n else ""
            has_explicit_vowel_next = next_ch in KHMER_VOWELS or (
                next_ch in (MUUSIKATOAN, TRIISAP)
                and i + 2 < n
                and norm[i + 2] in KHMER_VOWELS
            )
            if not has_vowel_in_syllable and not has_explicit_vowel_next:
                # Insert inherent vowel for the previous consonant
                out.append("o" if current_o_series else "a")
            out.append(rom)
            current_o_series = is_o
            has_vowel_in_syllable = False
            i += 1
            continue

        i += 1

    joined = "".join(out)
    return WHITESPACE_RE.sub(" ", joined).strip()


def to_latin_representation(text: str) -> str:
    """Return normalized lowercase Latin text (romanizing Khmer if present)."""
    stripped, _ = strip_honorifics(text)
    if not stripped:
        return ""
    script = detect_script(stripped)
    if script == "latin":
        return stripped.lower()
    return romanize_khmer(stripped).lower()


def phonetic_key(latin_text: str) -> str:
    """Normalize common Cambodian Latin spelling & phonetic variants."""
    s = (latin_text or "").lower().strip()
    if not s:
        return ""

    # Normalize multi-character Cambodian romanisation equivalences
    replacements = (
        ("oeu", "oe"),
        ("aeu", "oe"),
        ("ue", "oe"),
        ("eu", "oe"),
        ("chh", "ch"),
        ("kh", "k"),
        ("ph", "p"),
        ("th", "t"),
        ("gh", "k"),
        ("dh", "t"),
        ("bh", "p"),
        ("nh", "n"),
        ("ou", "o"),
        ("oo", "o"),
        ("ee", "i"),
        ("ei", "i"),
        ("ay", "ai"),
        ("ey", "i"),
        ("au", "o"),
        ("ov", "o"),
        ("ae", "e"),
        ("ea", "a"),
        ("ie", "i"),
        ("ua", "o"),
        ("qu", "k"),
        ("v", "w"),
        ("f", "p"),
        ("z", "s"),
        ("j", "ch"),
    )
    for src, dst in replacements:
        s = s.replace(src, dst)

    # Silent trailing 'h' after vowels in Cambodian romanization (e.g. Koh -> Ko, Dara/Darah)
    s = re.sub(r"([aeiou])h\b", r"\1", s)
    # Word-final 'y' is pronounced 'i' in Cambodian Latin names (e.g. Mony/Moni, Tepy/Tepi)
    s = re.sub(r"y\b", "i", s)
    # Normalize u -> o for common Khmer o/u romanization overlap (e.g. Sum/Som, Kou/Koh)
    s = s.replace("u", "o")

    # Collapse repeated consecutive letters (e.g., darra -> dara, vann -> van)
    s = re.sub(r"([a-z])\1+", r"\1", s)
    s = WHITESPACE_RE.sub(" ", s).strip()
    return s


def phonetic_oe_i_key(latin_text: str) -> str:
    """Secondary phonetic key collapsing oe <-> i for Khmer ឹ/i romanization overlap (e.g. Phim/Poem)."""
    return phonetic_key(latin_text).replace("oe", "i")
