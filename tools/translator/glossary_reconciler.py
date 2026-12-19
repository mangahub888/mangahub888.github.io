"""Pure domain glossary reconciler: 2x-repeat auto-lock & latest-10 Docs conflict detection.

Zero Google API, filesystem, or network coupling.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass

from .gdocs_client import GlossaryData, GlossaryEntry

STATUS_LOCKED = "ล็อกแล้ว"
STATUS_PENDING = "รอยืนยัน"
STATUS_DEPRECATED = "เลิกใช้"

_PART2_SPLIT_RE = re.compile(r"(?m)^\s*(?:#+\s*)?ส่วนที่\s*2")
_BALLOON_LINE_RE = re.compile(r"^\s*\[#([^\s\]]+)\]\s*(.*)$")
_BALLOON_REF_RE = re.compile(r"\[?#\d+\]?")
_CHAPTER_LABEL_RE = re.compile(
    r"(?:ตอน(?:ที่)?|ch(?:apter)?\.?|ep\.?)\s*(\d+(?:\.\d+)?)",
    flags=re.IGNORECASE,
)
_NUMBER_RE = re.compile(r"(?<!\d)(\d+(?:\.\d+)?)(?!\d)")
_RANGE_RE = re.compile(r"(?<!\d)(\d+)\s*[-–~]\s*(\d+)(?!\d)")


@dataclass
class GlossaryRowUpdate:
    source: str
    thai: str | None = None
    status: str | None = None
    note: str | None = None
    row_index: int | None = None
    reason: str = ""


@dataclass
class TermConflict:
    entry: GlossaryEntry
    latest_chapter: str
    matched_pairs: list[tuple[str, str]]


@dataclass
class ReconcileResult:
    updates: list[GlossaryRowUpdate]
    new_entries: list[GlossaryEntry]
    promoted_count: int = 0
    overridden_count: int = 0


def split_variants(text: str) -> list[str]:
    """Split slash-separated glossary variants, stripping whitespace and empty items."""
    if not text:
        return []
    return [part.strip() for part in text.split("/") if part.strip()]


def parse_paired_balloons(text: str) -> list[tuple[str, str]]:
    """Parse consecutive paired `[#id] source` / `[#id] thai` lines before Part 2."""
    if not text:
        return []
    part1 = _PART2_SPLIT_RE.split(text, maxsplit=1)[0]
    pairs: list[tuple[str, str]] = []
    pending_id: str | None = None
    pending_text: str = ""

    for raw_line in part1.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        m = _BALLOON_LINE_RE.match(line)
        if not m:
            pending_id = None
            pending_text = ""
            continue
        balloon_id = m.group(1)
        body = m.group(2).strip()
        if pending_id == balloon_id:
            pairs.append((pending_text, body))
            pending_id = None
            pending_text = ""
        else:
            pending_id = balloon_id
            pending_text = body

    return pairs


def _normalize_chapter_key(label: str) -> str:
    """Normalize chapter labels (e.g. 'ตอน 245', 'ตอนที่ 245', '245') to a canonical key."""
    text = (label or "").strip()
    if not text:
        return ""
    m = _CHAPTER_LABEL_RE.search(text)
    if m:
        return m.group(1)
    m = _NUMBER_RE.search(text)
    if m:
        return m.group(1)
    return text.lower()


def _extract_chapter_keys(note: str) -> set[str]:
    """Extract normalized chapter keys from a glossary note while ignoring `#balloon` refs."""
    if not note:
        return set()
    cleaned = _BALLOON_REF_RE.sub("", note)
    keys: set[str] = set()
    for m in _RANGE_RE.finditer(cleaned):
        start = int(m.group(1))
        end = int(m.group(2))
        if start <= end and (end - start) <= 100:
            for num in range(start, end + 1):
                keys.add(str(num))
        else:
            keys.add(str(start))
            keys.add(str(end))
    without_ranges = _RANGE_RE.sub(" ", cleaned)
    for m in _NUMBER_RE.finditer(without_ranges):
        keys.add(m.group(1))
    return keys


def _merge_note(existing: str, addition: str) -> str:
    """Append `addition` to `existing` note without duplicating existing text."""
    base = (existing or "").strip()
    extra = (addition or "").strip()
    if not extra:
        return base
    if not base or base == "-":
        return extra
    if extra.lower() in base.lower():
        return base
    return f"{base}, {extra}"


def _any_variant_in_text(variants: list[str], text: str) -> bool:
    if not variants or not text:
        return False
    haystack = text.lower()
    for variant in variants:
        needle = variant.lower()
        start = 0
        while True:
            idx = haystack.find(needle, start)
            if idx == -1:
                break
            end = idx + len(needle)
            # In Thai, a trailing combining mark (tone/thanthakhat/vowel) alters the syllable.
            if end >= len(haystack) or unicodedata.category(haystack[end]) != "Mn":
                return True
            start = idx + 1
    return False


def _variants_intersect(a: str, b: str) -> bool:
    """Return True if two glossary strings match exactly or share a slash variant."""
    a_norm = (a or "").strip().lower()
    b_norm = (b or "").strip().lower()
    if not a_norm or not b_norm:
        return False
    if a_norm == b_norm:
        return True
    a_vars = {v.lower() for v in split_variants(a)}
    b_vars = {v.lower() for v in split_variants(b)}
    return bool(a_vars & b_vars)


def reconcile_glossary(
    glossary: GlossaryData,
    reference_tabs: dict[str, str],
    chapter_num: str,
    translated_output: str,
    new_terms: list[GlossaryEntry],
    resolve_conflicts: Callable[[list[TermConflict]], dict[str, str]] | None = None,
    max_ref_chapters: int = 10,
    lock_threshold: int = 2,
) -> ReconcileResult:
    """Reconcile glossary entries against latest reviewed Docs tabs and current chapter output."""
    recent_tabs = (
        list(reference_tabs.items())[-max_ref_chapters:]
        if reference_tabs and max_ref_chapters > 0
        else []
    )
    parsed_tabs = [(title, text, parse_paired_balloons(text)) for title, text in recent_tabs]
    current_balloons = parse_paired_balloons(translated_output)
    current_key = _normalize_chapter_key(chapter_num)
    current_label = f"ตอน {chapter_num}"

    conflicts: list[TermConflict] = []
    conflicted_ids: set[int] = set()
    pending_candidates: list[tuple[GlossaryEntry, set[str], list[str]]] = []

    for entry in glossary.entries:
        status = entry.status or ""
        if STATUS_DEPRECATED in status:
            continue

        source_variants = split_variants(entry.source)
        thai_variants = split_variants(entry.thai)
        if not source_variants:
            continue

        matched_chapter_keys: set[str] = set()
        matched_chapter_labels: list[str] = []

        latest_source_title: str | None = None
        latest_source_had_hit = False
        latest_source_mismatches: list[tuple[str, str]] = []

        for tab_title, tab_text, balloons in parsed_tabs:
            tab_key = _normalize_chapter_key(tab_title)
            if balloons:
                tab_hit = False
                tab_mismatches: list[tuple[str, str]] = []
                for src_line, th_line in balloons:
                    if _any_variant_in_text(source_variants, src_line):
                        if _any_variant_in_text(thai_variants, th_line):
                            tab_hit = True
                        else:
                            tab_mismatches.append((src_line, th_line))
                if tab_hit or tab_mismatches:
                    latest_source_title = tab_title
                    latest_source_had_hit = tab_hit
                    latest_source_mismatches = tab_mismatches
                if tab_hit:
                    if tab_key:
                        matched_chapter_keys.add(tab_key)
                    matched_chapter_labels.append(tab_title)
            else:
                long_thai_variants = [v for v in thai_variants if len(v) >= 2]
                if long_thai_variants and _any_variant_in_text(long_thai_variants, tab_text):
                    if tab_key:
                        matched_chapter_keys.add(tab_key)
                    matched_chapter_labels.append(tab_title)

        # Current chapter Part 1 (paired balloons)
        cur_hit = any(
            _any_variant_in_text(source_variants, src_line)
            and _any_variant_in_text(thai_variants, th_line)
            for src_line, th_line in current_balloons
        )
        # Current chapter Part 2 (new_terms)
        if not cur_hit:
            cur_hit = any(
                _variants_intersect(entry.source, nt.source)
                and _variants_intersect(entry.thai, nt.thai)
                for nt in new_terms
            )
        if cur_hit:
            if current_key:
                matched_chapter_keys.add(current_key)
            matched_chapter_labels.append(current_label)

        # Conflict check: latest reviewed Docs tab where source appeared has no match
        if (
            latest_source_title is not None
            and not latest_source_had_hit
            and latest_source_mismatches
        ):
            conflicts.append(
                TermConflict(
                    entry=entry,
                    latest_chapter=latest_source_title,
                    matched_pairs=latest_source_mismatches,
                )
            )
            conflicted_ids.add(id(entry))
            continue

        if STATUS_PENDING in status:
            pending_candidates.append((entry, matched_chapter_keys, matched_chapter_labels))

    updates: list[GlossaryRowUpdate] = []
    overridden_count = 0
    promoted_count = 0

    if conflicts and resolve_conflicts is not None:
        resolved = resolve_conflicts(conflicts) or {}
        for conflict in conflicts:
            entry = conflict.entry
            new_thai = (resolved.get(entry.source) or "").strip()
            if new_thai and new_thai != entry.thai.strip():
                updates.append(
                    GlossaryRowUpdate(
                        source=entry.source,
                        thai=new_thai,
                        status=STATUS_LOCKED,
                        note=_merge_note(entry.note, f"อัปเดตจาก {conflict.latest_chapter}"),
                        row_index=getattr(entry, "row_index", None),
                        reason="reviewed_override",
                    )
                )
                overridden_count += 1

    for entry, matched_chapter_keys, matched_chapter_labels in pending_candidates:
        if id(entry) in conflicted_ids:
            continue
        prior_note_keys = _extract_chapter_keys(entry.note)
        distinct_chapters = matched_chapter_keys | prior_note_keys
        if matched_chapter_labels and len(distinct_chapters) >= lock_threshold:
            latest_hit_chapter = matched_chapter_labels[-1]
            updates.append(
                GlossaryRowUpdate(
                    source=entry.source,
                    thai=None,
                    status=STATUS_LOCKED,
                    note=_merge_note(entry.note, latest_hit_chapter),
                    row_index=getattr(entry, "row_index", None),
                    reason="auto_lock_repeat",
                )
            )
            promoted_count += 1

    # Filter & deduplicate new entries to append
    existing_sources = {
        e.source.strip().lower() for e in glossary.entries if e.source and e.source.strip()
    }
    seen_new: set[str] = set()
    new_entries: list[GlossaryEntry] = []
    for nt in new_terms:
        src = (nt.source or "").strip()
        if not src:
            continue
        key = src.lower()
        if key in existing_sources or key in seen_new:
            continue
        seen_new.add(key)
        new_entries.append(
            GlossaryEntry(
                source=src,
                thai=(nt.thai or "").strip(),
                category=(nt.category or "").strip(),
                status=STATUS_PENDING,
                note=(nt.note or "").strip(),
            )
        )

    return ReconcileResult(
        updates=updates,
        new_entries=new_entries,
        promoted_count=promoted_count,
        overridden_count=overridden_count,
    )
