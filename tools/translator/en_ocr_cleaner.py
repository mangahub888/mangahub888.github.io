"""V2.1 English OCR pre-cleaner for manhwa/webtoon scanlation chapters."""

from __future__ import annotations

import math
import re
from collections.abc import Iterable
from typing import Any

_BALLOON_LINE_RE = re.compile(r"^(\s*\[#[^\s\]]+\]\s*)(.*)$")
_LATIN_RE = re.compile(r"[A-Za-z]")
_CJK_RE = re.compile(
    r"[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\U00020000-\U0002a6df]"
)
_THAI_RE = re.compile(r"[\u0e00-\u0e7f]")
_WORD_TOKEN_RE = re.compile(r"[A-Za-z]+(?:[-'][A-Za-z]+)*")
_DOUBLE_LETTER_RE = re.compile(r"(.)\1+", re.IGNORECASE)
_STANDALONE_NUMBER_RE = re.compile(r"^#?\d+(?:[.,]\d+)?[.,!?:;%]?$")

_WATERMARK_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"asura\s*scans?(?:\.com)?", re.IGNORECASE),
    re.compile(r"asura\.gg/discord", re.IGNORECASE),
    re.compile(r"join\s*our\s*discord", re.IGNORECASE),
    re.compile(r"for\s*the\s*fastest\s*releases", re.IGNORECASE),
    re.compile(
        r"this.{0,20}manhwa.{0,20}chapter.{0,20}ends.{0,20}on.{0,20}novel.{0,20}chapter",
        re.IGNORECASE,
    ),
    re.compile(
        r"continue.{0,20}reading.{0,20}the.{0,20}novel.{0,20}at",
        re.IGNORECASE,
    ),
    re.compile(r"en-?thunderscans(?:\.[a-z]{2,})?", re.IGNORECASE),
    re.compile(r"https?://\S*(?:asura|thunderscans|discord)\S*", re.IGNORECASE),
)

_VALID_SHORT_WORDS: frozenset[str] = frozenset(
    {
        "a",
        "i",
        "no",
        "oh",
        "ah",
        "ok",
        "hi",
        "go",
        "me",
        "my",
        "he",
        "we",
        "us",
        "up",
        "so",
        "if",
        "do",
        "be",
        "ha",
        "hm",
        "uh",
        "um",
        "eh",
        "yo",
        "ya",
        "ow",
        "aw",
        "ew",
        "sh",
        "mm",
        "to",
        "in",
        "on",
        "at",
        "of",
        "it",
        "is",
        "or",
        "by",
        "as",
        "am",
        "an",
        "mr",
        "ms",
        "dr",
        "st",
        "vs",
        "hp",
        "mp",
        "ko",
        "gg",
        "tv",
    }
)
_SHORT_CONTRACTION_RE = re.compile(r"^[A-Za-z]+'[A-Za-z]+[.!?,…]*$")
_CONTRACTION_SUFFIXES: tuple[str, ...] = ("re", "ve", "ll", "s", "t", "d", "m")
_CONTRACTION_HEADS: frozenset[str] = frozenset(
    {
        "i",
        "you",
        "he",
        "she",
        "it",
        "we",
        "they",
        "that",
        "there",
        "here",
        "what",
        "who",
        "where",
        "when",
        "why",
        "how",
        "don",
        "doesn",
        "didn",
        "can",
        "couldn",
        "won",
        "wouldn",
        "shouldn",
        "isn",
        "aren",
        "wasn",
        "weren",
        "hasn",
        "haven",
        "hadn",
        "mustn",
        "ain",
        "let",
    }
)

_ONE_LETTER_SPLIT_WHITELIST: frozenset[str] = frozenset({"a", "i"})
_TWO_LETTER_SPLIT_WHITELIST: frozenset[str] = frozenset(
    {
        "am",
        "an",
        "as",
        "at",
        "be",
        "by",
        "do",
        "go",
        "he",
        "hi",
        "if",
        "in",
        "is",
        "it",
        "me",
        "my",
        "no",
        "of",
        "oh",
        "ok",
        "on",
        "or",
        "so",
        "to",
        "up",
        "us",
        "we",
    }
)

_COMMON_WORD_MAX_COST = 12.5
_STUTTER_SPLIT_MAX_AVG_COST = 11.5
_SPLIT_PIECE_PENALTY = 1.5
_STUTTER_MIN_GAIN = 2.0
_NONWORD_SUFFIX_FRAGMENTS: frozenset[str] = frozenset(
    {"ber", "der", "ess", "ful", "ing", "ish", "ist", "ity", "ive", "ize", "ous", "ter"}
)

_WORDNINJA_MODULE: Any = None
_WORDNINJA_CHECKED = False


def _get_wordninja() -> Any | None:
    global _WORDNINJA_MODULE, _WORDNINJA_CHECKED
    if not _WORDNINJA_CHECKED:
        _WORDNINJA_CHECKED = True
        try:
            import wordninja as wn

            _WORDNINJA_MODULE = wn
        except ImportError:
            _WORDNINJA_MODULE = None
    return _WORDNINJA_MODULE


def _get_wordcost(wn: Any) -> dict[str, float]:
    lm = getattr(wn, "DEFAULT_LANGUAGE_MODEL", None)
    return getattr(lm, "_wordcost", {}) if lm is not None else {}


def is_english_ocr(source_text: str) -> bool:
    """Return True only when active balloons are predominantly Latin/English."""
    if not source_text or not source_text.strip():
        return False

    bodies: list[str] = []
    has_markers = False
    for raw_line in source_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        m = _BALLOON_LINE_RE.match(line)
        if m:
            has_markers = True
            bodies.append(m.group(2))
        elif not has_markers:
            bodies.append(line)

    sample = "\n".join(bodies)
    latin_count = len(_LATIN_RE.findall(sample))
    cjk_count = len(_CJK_RE.findall(sample))
    thai_count = len(_THAI_RE.findall(sample))
    total_letters = latin_count + cjk_count + thai_count
    if total_letters == 0:
        return False

    latin_ratio = latin_count / total_letters
    cjk_ratio = cjk_count / total_letters
    return latin_ratio >= 0.70 and cjk_ratio < 0.15


def extract_latin_glossary_terms(glossary_md: str) -> list[str]:
    """Extract Latin/ASCII terms from markdown glossary tables or bullet lists."""
    if not glossary_md or not glossary_md.strip():
        return []
    terms: list[str] = []
    seen: set[str] = set()
    for raw_line in glossary_md.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        candidates: list[str] = []
        if line.startswith("|") and line.endswith("|"):
            cols = [c.strip() for c in line.strip("|").split("|")]
            if not cols or all(set(c.replace("-", "").replace(":", "").strip()) == set() for c in cols):
                continue
            if cols[0].lower() in ("source", "term", "english", "จีน", "ต้นฉบับ", "คำต้นฉบับ"):
                continue
            if any("เลิกใช้" in c for c in cols):
                continue
            candidates.append(cols[0])
        elif "=>" in line:
            if "เลิกใช้" in line:
                continue
            left = line.lstrip("-*• ").split("=>", 1)[0].strip()
            candidates.append(left)
        else:
            continue

        for cand in candidates:
            for part in cand.split("/"):
                cleaned = part.strip(" `*\"'")
                if (
                    len(cleaned) >= 2
                    and _LATIN_RE.search(cleaned)
                    and not _CJK_RE.search(cleaned)
                    and not _THAI_RE.search(cleaned)
                ):
                    key = cleaned.lower()
                    if key not in seen:
                        seen.add(key)
                        terms.append(cleaned)
    return terms


def _build_glossary_sets(
    glossary_terms: Iterable[str] | str | None,
) -> tuple[set[str], dict[str, str]]:
    """Build (protected_single_words_lower, glued_multiword_map_lower -> spaced_phrase)."""
    if not glossary_terms:
        return set(), {}
    if isinstance(glossary_terms, str):
        raw_terms = extract_latin_glossary_terms(glossary_terms)
    else:
        raw_terms = [str(t).strip() for t in glossary_terms if t and str(t).strip()]

    protected_words: set[str] = set()
    glued_phrases: dict[str, str] = {}

    for term in raw_terms:
        for variant in term.split("/"):
            phrase = variant.strip()
            if not phrase or not _LATIN_RE.search(phrase):
                continue
            words = re.findall(r"[A-Za-z]+", phrase)
            for w in words:
                if len(w) >= 2:
                    protected_words.add(w.lower())
            if len(words) >= 2:
                glued = "".join(words).lower()
                if len(glued) >= 4:
                    glued_phrases[glued] = " ".join(words)

    return protected_words, glued_phrases


def _is_watermark(body: str) -> bool:
    if not body or not body.strip():
        return False
    return any(p.search(body) for p in _WATERMARK_PATTERNS)


def _is_ocr_noise(body: str) -> bool:
    stripped = body.strip()
    if not stripped:
        return True
    if _STANDALONE_NUMBER_RE.fullmatch(stripped):
        return False
    if _SHORT_CONTRACTION_RE.fullmatch(stripped):
        return False

    latin_chars = _LATIN_RE.findall(stripped)
    digits = re.findall(r"\d", stripped)
    cjk_chars = _CJK_RE.findall(stripped)

    if cjk_chars and not latin_chars and not digits:
        return True
    if not latin_chars and not digits:
        return True

    alnum = re.sub(r"[^A-Za-z0-9]", "", stripped)
    if len(alnum) <= 2:
        if alnum.isdigit():
            return False
        if alnum.lower() in _VALID_SHORT_WORDS:
            return False
        return True
    return False


def _match_case(template: str, replacement: str) -> str:
    if template.isupper():
        return replacement.upper()
    if template.islower():
        return replacement.lower()
    if template.istitle():
        return replacement.title()
    return replacement


def _is_common_word(word_lower: str, wordcost: dict[str, float]) -> bool:
    cost = wordcost.get(word_lower)
    return cost is not None and cost <= _COMMON_WORD_MAX_COST


def _parts_valid(
    parts: list[str],
    wordcost: dict[str, float],
    protected_words: set[str],
) -> bool:
    for part in parts:
        pl = part.lower()
        if pl in protected_words:
            continue
        if len(pl) == 1:
            if pl not in _ONE_LETTER_SPLIT_WHITELIST:
                return False
        elif len(pl) == 2:
            if pl not in _TWO_LETTER_SPLIT_WHITELIST:
                return False
        elif len(pl) == 3:
            if pl in _NONWORD_SUFFIX_FRAGMENTS or not _is_common_word(pl, wordcost):
                return False
        else:
            if pl not in wordcost:
                return False
    return True


def _score_parts(parts: list[str], wordcost: dict[str, float], protected_words: set[str]) -> float:
    total = 0.0
    for part in parts:
        pl = part.lower()
        if pl in protected_words:
            total += 6.0
        else:
            total += wordcost.get(pl, 25.0)
    return total + _SPLIT_PIECE_PENALTY * (len(parts) - 1)


def _split_if_glued(
    token: str,
    wn: Any,
    wordcost: dict[str, float],
    protected_words: set[str],
    glued_phrases: dict[str, str],
    min_len: int = 4,
) -> str:
    low = token.lower()
    if low in glued_phrases:
        return _match_case(token, glued_phrases[low])
    if low in protected_words or len(token) < min_len:
        return token
    if _is_common_word(low, wordcost):
        return token

    if low not in wordcost:
        for pw in sorted(
            (w for w in protected_words if len(w) >= 4 and w not in wordcost),
            key=len,
            reverse=True,
        ):
            idx = low.find(pw)
            if idx != -1 and len(pw) < len(token):
                left = token[:idx]
                mid = token[idx : idx + len(pw)]
                right = token[idx + len(pw) :]
                pieces: list[str] = []
                if left:
                    pieces.append(
                        _clean_simple_word(left, wn, wordcost, protected_words, glued_phrases, min_len=4)
                    )
                pieces.append(mid)
                if right:
                    pieces.append(
                        _clean_simple_word(right, wn, wordcost, protected_words, glued_phrases, min_len=4)
                    )
                flat_pieces = [p for seg in pieces for p in seg.split() if p]
                if flat_pieces and _parts_valid(flat_pieces, wordcost, protected_words):
                    return " ".join(flat_pieces)

    parts = wn.split(token)
    if len(parts) > 1 and _parts_valid(parts, wordcost, protected_words):
        orig_cost = wordcost.get(low)
        if orig_cost is None or sum(wordcost.get(p.lower(), 25.0) for p in parts) < orig_cost:
            return " ".join(parts)
    return token


def _dedup_stutter(
    token: str,
    wn: Any,
    wordcost: dict[str, float],
    protected_words: set[str],
    min_split_len: int = 4,
) -> str:
    low = token.lower()
    if len(token) <= 2 or low in protected_words or _is_common_word(low, wordcost):
        return token

    double_positions = [
        m.start()
        for m in _DOUBLE_LETTER_RE.finditer(token)
        if (m.end() - m.start()) == 2
    ]
    if not double_positions:
        return token

    base_parts = wn.split(token)
    if len(base_parts) == 1 and low in wordcost:
        base_score = wordcost[low]
    elif len(base_parts) > 1 and _parts_valid(base_parts, wordcost, protected_words):
        base_score = _score_parts(base_parts, wordcost, protected_words)
    else:
        base_score = math.inf

    best_text = token
    best_score = base_score

    for pos in double_positions:
        cand = token[:pos] + token[pos + 1 :]
        cand_low = cand.lower()
        if cand_low in protected_words:
            continue
        if _is_common_word(cand_low, wordcost):
            cand_score = wordcost[cand_low]
            if cand_score < best_score:
                best_score = cand_score
                best_text = cand
            continue
        if len(cand) >= min_split_len:
            parts = wn.split(cand)
            if len(parts) > 1 and _parts_valid(parts, wordcost, protected_words):
                raw_sum = sum(
                    6.0 if p.lower() in protected_words else wordcost.get(p.lower(), 25.0)
                    for p in parts
                )
                if (raw_sum / len(parts)) > _STUTTER_SPLIT_MAX_AVG_COST:
                    continue
                cand_score = raw_sum + _SPLIT_PIECE_PENALTY * (len(parts) - 1)
                if math.isinf(base_score) or (cand_score + _STUTTER_MIN_GAIN < base_score):
                    if cand_score < best_score:
                        best_score = cand_score
                        best_text = " ".join(parts)

    return best_text


def _clean_simple_word(
    token: str,
    wn: Any,
    wordcost: dict[str, float],
    protected_words: set[str],
    glued_phrases: dict[str, str],
    min_len: int = 4,
) -> str:
    low = token.lower()
    if low in glued_phrases:
        return _match_case(token, glued_phrases[low])
    if low in protected_words:
        return token

    deduped = _dedup_stutter(token, wn, wordcost, protected_words, min_split_len=min_len)
    if deduped != token:
        if " " in deduped:
            return deduped
        return _split_if_glued(deduped, wn, wordcost, protected_words, glued_phrases, min_len=min_len)

    return _split_if_glued(token, wn, wordcost, protected_words, glued_phrases, min_len=min_len)


def _clean_token(
    token: str,
    wn: Any,
    wordcost: dict[str, float],
    protected_words: set[str],
    glued_phrases: dict[str, str],
) -> str:
    low = token.lower()
    if low in protected_words or low in glued_phrases:
        return _match_case(token, glued_phrases[low]) if low in glued_phrases else token

    if "-" in token:
        segments = token.split("-")
        cleaned_segments = [
            _clean_simple_word(seg, wn, wordcost, protected_words, glued_phrases, min_len=5)
            if len(seg) >= 5 and seg.isalpha()
            else seg
            for seg in segments
        ]
        return "-".join(cleaned_segments)

    if "'" in token:
        head, tail = token.split("'", 1)
        cleaned_head = head
        if (
            head.isalpha()
            and len(head) >= 4
            and head.lower() not in protected_words
            and not _is_common_word(head.lower(), wordcost)
        ):
            cleaned_head = _clean_simple_word(head, wn, wordcost, protected_words, glued_phrases, min_len=4)

        tail_low = tail.lower()
        if tail.isalpha() and tail_low not in _CONTRACTION_SUFFIXES:
            head_low = head.lower()
            for suf in _CONTRACTION_SUFFIXES:
                if tail_low.startswith(suf) and len(tail) > len(suf):
                    if suf != "s" and head_low not in _CONTRACTION_HEADS:
                        continue
                    if suf == "s" and head_low not in _CONTRACTION_HEADS and not _is_common_word(head_low, wordcost) and head_low not in protected_words:
                        continue
                    rem = tail[len(suf) :]
                    cleaned_rem = _clean_simple_word(rem, wn, wordcost, protected_words, glued_phrases, min_len=4)
                    rem_parts = cleaned_rem.split()
                    if rem_parts and _parts_valid(rem_parts, wordcost, protected_words):
                        return f"{cleaned_head}'{tail[:len(suf)]} {cleaned_rem}"

        return f"{cleaned_head}'{tail}"

    return _clean_simple_word(token, wn, wordcost, protected_words, glued_phrases, min_len=4)


def clean_en_ocr_text(
    source_text: str,
    glossary_terms: Iterable[str] | str | None = None,
) -> tuple[str, dict[str, Any]]:
    """Clean English manhwa OCR text while leaving CJK/KR/JP chapters untouched."""
    stats: dict[str, Any] = {
        "applied": False,
        "wordninja_available": False,
        "filtered_watermarks": 0,
        "filtered_noise": 0,
        "tokens_fixed": 0,
    }
    if not source_text or not is_english_ocr(source_text):
        return source_text, stats

    stats["applied"] = True
    wn = _get_wordninja()
    wordcost = _get_wordcost(wn) if wn is not None else {}
    stats["wordninja_available"] = wn is not None
    protected_words, glued_phrases = _build_glossary_sets(glossary_terms)

    def _clean_body(body: str) -> str:
        if wn is None:
            return body

        def _replace(match: re.Match[str]) -> str:
            tok = match.group(0)
            fixed = _clean_token(tok, wn, wordcost, protected_words, glued_phrases)
            if fixed != tok:
                stats["tokens_fixed"] += 1
            return fixed

        return _WORD_TOKEN_RE.sub(_replace, body)

    raw_lines = source_text.splitlines()
    out_lines: list[str] = []
    skip_next_blank = False

    for raw_line in raw_lines:
        m = _BALLOON_LINE_RE.match(raw_line)
        if m:
            prefix, body = m.group(1), m.group(2)
            if _is_watermark(body):
                stats["filtered_watermarks"] += 1
                skip_next_blank = True
                continue
            if _is_ocr_noise(body):
                stats["filtered_noise"] += 1
                skip_next_blank = True
                continue
            skip_next_blank = False
            cleaned_body = _clean_body(body)
            out_lines.append(f"{prefix}{cleaned_body}")
        else:
            if not raw_line.strip():
                if skip_next_blank:
                    skip_next_blank = False
                    continue
                if out_lines and out_lines[-1] == "":
                    continue
                out_lines.append("")
            else:
                if _is_watermark(raw_line):
                    stats["filtered_watermarks"] += 1
                    skip_next_blank = True
                    continue
                skip_next_blank = False
                out_lines.append(_clean_body(raw_line))

    while out_lines and out_lines[0] == "":
        out_lines.pop(0)
    while out_lines and out_lines[-1] == "":
        out_lines.pop()

    return "\n".join(out_lines), stats
