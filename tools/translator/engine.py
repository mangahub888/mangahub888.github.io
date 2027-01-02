"""Gemini API translation engine: Case ก extraction, Case ข translation, and rolling summary."""

from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import time
from collections import Counter, deque
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from .context_store import RollingContext, extract_recent_tail
from .en_ocr_cleaner import clean_en_ocr_text, extract_latin_glossary_terms
from .gdocs_client import GlossaryData, GlossaryEntry
from .glossary_reconciler import TermConflict, _any_variant_in_text, split_variants
from .rules import (
    GLOSSARY_EXTRACTION_SYSTEM_INSTRUCTION,
    build_translation_system_instruction,
    detect_style_mode,
)

DEFAULT_MODEL = "gemini-2.5-pro"
DEFAULT_AGY_MODEL = "gemini-4-neon-low"
DEFAULT_AGY_PRINT_TIMEOUT = "540s"
DEFAULT_AGY_SUBPROCESS_TIMEOUT = 600
DEFAULT_AGY_RETRY_STEP_SECONDS = 30.0
DEFAULT_MAX_REF_CHAPTERS = 2
DEFAULT_BATCH_SIZE = 80
DEFAULT_TAIL_SIZE = 12
DEFAULT_BATCH_MAX_RETRIES = 2
DEFAULT_TRANSLATE_TEMPERATURE = 0.2
DEFAULT_POLISH_TEMPERATURE = 0.4

_BALLOON_ID_RE = re.compile(r"^\s*(\[#[^\s\]]+\])\s*(.*)$")
_CJK_RE = re.compile(r"[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\U00020000-\U0002a6df]")
_THAI_RE = re.compile(r"[\u0e00-\u0e7f]")
_PART2_HEADER_RE = re.compile(r"(?m)^\s*(?:#+\s*)?ส่วนที่\s*2[^\n]*$")
_PART3_HEADER_RE = re.compile(r"(?m)^\s*(?:#+\s*)?ส่วนที่\s*3[^\n]*$")
_PART1_HEADER_RE = re.compile(r"\A\s*(?:#+\s*)?ส่วนที่\s*1[^\n]*\n?")
_PART1_HEADER_LINE_RE = re.compile(r"(?m)^\s*(?:#+\s*)?ส่วนที่\s*1[^\n]*$")
_DEFAULT_PART2_HEADER = "| จีน | ไทยที่เสนอ | ประเภท | ตอน-บอลลูนที่เจอ | ความมั่นใจ | ตัวเลือกอื่น |"
_DEFAULT_PART2_SEP = "| --- | --- | --- | --- | --- | --- |"

logger = logging.getLogger(__name__)


@dataclass
class BatchQAResult:
    """Result of deterministic QA checks on a translated batch or chapter."""

    missing_ids: list[str]
    cjk_leaks: list[str]
    glossary_mismatches: list[str]

    @property
    def has_issues(self) -> bool:
        return bool(self.missing_ids or self.cjk_leaks or self.glossary_mismatches)

    def format_warnings(self, label: str = "") -> list[str]:
        prefix = f"[QA {label}]" if label else "[QA]"
        warnings: list[str] = []
        if self.missing_ids:
            warnings.append(f"- {prefix} Missing IDs: {', '.join(self.missing_ids)}")
        if self.cjk_leaks:
            warnings.append(f"- {prefix} CJK leak: {'; '.join(self.cjk_leaks)}")
        if self.glossary_mismatches:
            warnings.append(f"- {prefix} Glossary mismatch: {'; '.join(self.glossary_mismatches)}")
        return warnings


def _parse_source_with_markers(source_text: str) -> tuple[str, list[tuple[str, str]]]:
    """Parse source text into (leading_preamble, ordered [(bubble_id, chunk_text), ...]) preserving non-blank inter-balloon markers."""
    preamble_lines: list[str] = []
    pending_markers: list[str] = []
    balloons: list[tuple[str, str]] = []
    current_id: str | None = None
    current_lines: list[str] = []

    for raw_line in source_text.splitlines():
        line = raw_line.rstrip()
        m = _BALLOON_ID_RE.match(line)
        if m:
            if current_id is not None:
                balloons.append((current_id, "\n".join(current_lines)))
            current_id = m.group(1)
            if pending_markers:
                current_lines = [*pending_markers, line]
                pending_markers = []
            else:
                current_lines = [line]
        elif current_id is not None:
            if line.strip():
                current_lines.append(line)
            else:
                balloons.append((current_id, "\n".join(current_lines)))
                current_id = None
                current_lines = []
        elif line.strip():
            if not balloons:
                preamble_lines.append(line)
            else:
                pending_markers.append(line)

    if current_id is not None:
        balloons.append((current_id, "\n".join(current_lines)))
    elif pending_markers and balloons:
        last_id, last_block = balloons[-1]
        balloons[-1] = (last_id, last_block + "\n\n" + "\n".join(pending_markers))

    return "\n".join(preamble_lines), balloons


def parse_source_balloons(source_text: str) -> list[tuple[str, str]]:
    """Parse source text into ordered (bubble_id, block_text) tuples for [#id] balloons."""
    _, balloons = _parse_source_with_markers(source_text)
    return balloons


def _group_output_balloons(part1_text: str) -> list[tuple[str, list[str]]]:
    """Group Part 1 lines by [#id] balloon ID in order of appearance, keeping unprefixed continuation lines."""
    groups: list[tuple[str, list[str]]] = []
    current_id: str | None = None
    current_lines: list[str] = []

    for raw_line in part1_text.splitlines():
        line = raw_line.rstrip()
        m = _BALLOON_ID_RE.match(line)
        if m:
            bid = m.group(1)
            if current_id is None:
                current_id = bid
                current_lines = [line]
            elif bid == current_id:
                current_lines.append(line)
            else:
                groups.append((current_id, current_lines))
                current_id = bid
                current_lines = [line]
        elif current_id is not None:
            if line.strip():
                current_lines.append(line)
            else:
                groups.append((current_id, current_lines))
                current_id = None
                current_lines = []

    if current_id is not None:
        groups.append((current_id, current_lines))
    return groups


def _split_output_parts(translated_output: str) -> tuple[str, str, str]:
    """Split a 3-part translation output into (part1_body, part2_body, part3_body)."""
    text = translated_output.strip()
    m2 = _PART2_HEADER_RE.search(text)
    m3 = _PART3_HEADER_RE.search(text)

    markers = sorted(
        ([(m2.start(), m2.end(), 2)] if m2 else [])
        + ([(m3.start(), m3.end(), 3)] if m3 else []),
        key=lambda item: item[0],
    )
    if not markers:
        part1_raw = text
        part2_body = ""
        part3_body = ""
    else:
        part1_raw = text[: markers[0][0]].strip()
        bodies: dict[int, str] = {2: "", 3: ""}
        for idx, (_, end, num) in enumerate(markers):
            next_start = markers[idx + 1][0] if idx + 1 < len(markers) else len(text)
            bodies[num] = text[end:next_start].strip()
        part2_body = bodies[2]
        part3_body = bodies[3]

    part1_body = _PART1_HEADER_RE.sub("", part1_raw, count=1).strip()
    return part1_body, part2_body, part3_body


def _extract_part2_rows(part2_body: str) -> list[str]:
    if not part2_body or part2_body.strip() == "ไม่มี":
        return []
    rows: list[str] = []
    for raw_line in part2_body.splitlines():
        line = raw_line.strip()
        if not line.startswith("|") or not line.endswith("|"):
            continue
        cols = [c.strip() for c in line.strip("|").split("|")]
        if not cols or cols[0] in ("จีน", "ต้นฉบับ", "Source", "ไม่มี"):
            continue
        if all(set(c.replace("-", "").replace(":", "").strip()) == set() for c in cols):
            continue
        rows.append(line)
    return rows


def _extract_part3_notes(part3_body: str) -> list[str]:
    if not part3_body or part3_body.strip() == "ไม่มี":
        return []
    return [ln.strip() for ln in part3_body.splitlines() if ln.strip() and ln.strip() != "ไม่มี"]


def _format_three_part_output(
    part1: str,
    part2_rows: list[str],
    part3_notes: list[str],
) -> str:
    part2_block = (
        "\n".join([_DEFAULT_PART2_HEADER, _DEFAULT_PART2_SEP, *part2_rows])
        if part2_rows
        else "ไม่มี"
    )
    part3_block = "\n".join(part3_notes) if part3_notes else "ไม่มี"
    return (
        f"ส่วนที่ 1 คำแปล\n{part1.strip()}\n\n"
        f"ส่วนที่ 2 คำศัพท์ใหม่/เสนอแก้\n{part2_block}\n\n"
        f"ส่วนที่ 3 บันทึกข้อสงสัย\n{part3_block}"
    )


def _merge_batch_outputs(outputs: list[str]) -> str:
    """Merge multi-batch outputs into a single standard 3-part output."""
    part1_chunks: list[str] = []
    part2_rows: list[str] = []
    seen_sources: set[str] = set()
    part3_notes: list[str] = []
    seen_notes: set[str] = set()

    for output in outputs:
        p1, p2, p3 = _split_output_parts(output)
        if p1:
            part1_chunks.append(p1)
        for row in _extract_part2_rows(p2):
            src_key = row.strip("|").split("|")[0].strip().lower()
            if src_key and src_key not in seen_sources:
                seen_sources.add(src_key)
                part2_rows.append(row)
        for note in _extract_part3_notes(p3):
            if note not in seen_notes:
                seen_notes.add(note)
                part3_notes.append(note)

    return _format_three_part_output("\n\n".join(part1_chunks), part2_rows, part3_notes)


def _append_part3_warnings(translated_output: str, warnings: list[str]) -> str:
    if not warnings:
        return translated_output
    p1, p2, p3 = _split_output_parts(translated_output)
    part2_rows = _extract_part2_rows(p2)
    notes = _extract_part3_notes(p3)
    for w in warnings:
        if w not in notes:
            notes.append(w)
    return _format_three_part_output(p1, part2_rows, notes)


def _strip_balloon_prefix(line: str) -> str:
    return _BALLOON_ID_RE.sub(r"\2", line, count=1).strip()


def _extract_source_balloon_line(bid: str, block_text: str) -> str:
    """Extract a single normalized `[#id] <source>` line from a parsed source balloon block."""
    body_parts: list[str] = []
    started = False
    for raw_line in block_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        m = _BALLOON_ID_RE.match(line)
        if m:
            started = True
            body = m.group(2).strip()
            if body:
                body_parts.append(body)
        elif started:
            body_parts.append(line)
    joined = " ".join(body_parts).strip()
    return f"{bid} {joined}" if joined else bid


def _repair_single_line_output(
    raw_output: str,
    batch_balloons: list[tuple[str, str]],
) -> str:
    """Prepend `[#id] <source>` to single-line `[#id] <thai>` blocks in Part 1 while keeping 2-line blocks untouched."""
    if not raw_output or not raw_output.strip() or not batch_balloons:
        return raw_output

    source_queues: dict[str, deque[str]] = {}
    for bid, block_text in batch_balloons:
        source_queues.setdefault(bid, deque()).append(
            _extract_source_balloon_line(bid, block_text)
        )

    m2 = _PART2_HEADER_RE.search(raw_output)
    m3 = _PART3_HEADER_RE.search(raw_output)
    marker_positions = [m.start() for m in (m2, m3) if m is not None]
    split_pos = min(marker_positions) if marker_positions else len(raw_output)

    head = raw_output[:split_pos]
    tail = raw_output[split_pos:]

    header_match = _PART1_HEADER_LINE_RE.search(head)
    part1_header = header_match.group(0).strip() if header_match else ""
    part1_body = head[header_match.end() :] if header_match else head

    groups = _group_output_balloons(part1_body)
    if not groups:
        return raw_output

    repaired_blocks: list[str] = []
    changed = False
    for bid, lines in groups:
        id_line_count = sum(1 for ln in lines if _BALLOON_ID_RE.match(ln))
        q = source_queues.get(bid)
        src_line = q.popleft() if q else None
        if (
            id_line_count == 1
            and src_line is not None
            and _strip_balloon_prefix(lines[0]) != _strip_balloon_prefix(src_line)
        ):
            repaired_blocks.append(f"{src_line}\n" + "\n".join(lines))
            changed = True
        else:
            repaired_blocks.append("\n".join(lines))

    if not changed:
        return raw_output

    repaired_part1 = "\n\n".join(repaired_blocks)
    if part1_header:
        repaired_head = f"{part1_header}\n{repaired_part1}"
    else:
        repaired_head = repaired_part1

    if tail.strip():
        return f"{repaired_head}\n\n{tail.lstrip()}"
    return repaired_head


def _split_balloon_source_thai(lines: list[str]) -> tuple[str, str]:
    """Split a balloon's grouped lines into (source_text, thai_text), handling multi-line source and continuation lines."""
    if len(lines) == 1:
        return "", _strip_balloon_prefix(lines[0])
    thai_idx = next((i for i in range(1, len(lines)) if _THAI_RE.search(lines[i])), None)
    if thai_idx is None:
        thai_idx = 1
    src_text = " ".join(_strip_balloon_prefix(ln) for ln in lines[:thai_idx]).strip()
    thai_text = " ".join(_strip_balloon_prefix(ln) for ln in lines[thai_idx:]).strip()
    return src_text, thai_text


def validate_batch_translation(
    expected_ids: list[str],
    translated_output: str,
    locked_glossary: list[GlossaryEntry] | None = None,
) -> BatchQAResult:
    """Run deterministic QA checks: missing [#id] counts, CJK leaks in Thai lines, and locked glossary mismatches."""
    part1, _, _ = _split_output_parts(translated_output)
    groups = _group_output_balloons(part1)

    present_counts = Counter(bid for bid, _ in groups)
    missing_ids: list[str] = []
    for bid in expected_ids:
        if present_counts[bid] > 0:
            present_counts[bid] -= 1
        else:
            missing_ids.append(bid)

    locked_parsed: list[tuple[GlossaryEntry, list[str], list[str]]] = []
    for entry in locked_glossary or []:
        src_vars = split_variants(entry.source)
        thai_vars = split_variants(entry.thai)
        if src_vars and thai_vars:
            locked_parsed.append((entry, src_vars, thai_vars))

    cjk_leaks: list[str] = []
    glossary_mismatches: list[str] = []

    for bid, lines in groups:
        src_text, thai_text = _split_balloon_source_thai(lines)
        scoped_cjk_exemptions: list[str] = []

        if src_text and locked_parsed and not thai_text.startswith("ดึงคำไม่สำเร็จ"):
            for entry, src_vars, thai_vars in locked_parsed:
                if _any_variant_in_text(src_vars, src_text):
                    if not _any_variant_in_text(thai_vars, thai_text):
                        glossary_mismatches.append(
                            f"{bid}: '{entry.source}' should be '{entry.thai}'"
                        )
                    for tv in thai_vars:
                        if _CJK_RE.search(tv):
                            scoped_cjk_exemptions.append(tv)

        scrubbed = thai_text
        for term in sorted(set(scoped_cjk_exemptions), key=len, reverse=True):
            scrubbed = scrubbed.replace(term, "")
        leaked = _CJK_RE.findall(scrubbed)
        if leaked:
            sample = "".join(leaked[:12])
            cjk_leaks.append(f"{bid}: {sample}")

    return BatchQAResult(
        missing_ids=missing_ids,
        cjk_leaks=cjk_leaks,
        glossary_mismatches=glossary_mismatches,
    )


class GeminiTranslatorEngine:
    """Wrapper around google-genai SDK or Antigravity (agy) CLI for consistent manga/novel translation."""

    def __init__(
        self,
        api_key: str | None = None,
        model: str | None = None,
        provider: str | None = None,
        effort: str | None = None,
        retry_delay_step_seconds: float = DEFAULT_AGY_RETRY_STEP_SECONDS,
        max_retries: int | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        self.provider = (
            provider or os.environ.get("GEMINI_PROVIDER") or "api"
        ).strip().lower()
        if self.provider == "agy":
            self.provider = "antigravity"
        default_model = DEFAULT_AGY_MODEL if self.provider == "antigravity" else DEFAULT_MODEL
        self.model = model or os.environ.get("GEMINI_MODEL") or default_model
        self.effort = effort.strip() if effort and effort.strip() else None
        self.retry_delay_step_seconds = float(retry_delay_step_seconds)
        self.max_retries = max_retries
        self.sleep_fn = sleep_fn
        self.client: Any = None

        if self.provider == "antigravity":
            return
        if self.provider != "api":
            raise ValueError(
                f"Unsupported provider '{self.provider}'. Expected 'api' or 'antigravity'."
            )

        from google import genai

        resolved_key = api_key or os.environ.get("GEMINI_API_KEY")
        if not resolved_key:
            raise RuntimeError("GEMINI_API_KEY is not set.")
        self.client = genai.Client(api_key=resolved_key)

    def _generate_via_antigravity(
        self,
        contents: str,
        system_instruction: str,
        response_mime_type: str | None = None,
    ) -> str:
        agy_bin = shutil.which("agy")
        if not agy_bin:
            raise RuntimeError(
                "Antigravity CLI ('agy') not found in PATH. "
                "Install Antigravity CLI from https://antigravity.google"
            )

        json_hint = (
            "\n\n[OUTPUT FORMAT REQUIREMENT]: Return valid JSON only, with no markdown fences or extra text."
            if response_mime_type == "application/json"
            else ""
        )
        full_prompt = (
            f"=== SYSTEM INSTRUCTIONS ===\n{system_instruction}{json_hint}\n\n"
            f"=== USER INPUT ===\n{contents}\n"
        )

        stdin_payload = (
            json.dumps(
                {"event": "user", "message": {"content": full_prompt}},
                ensure_ascii=False,
            )
            + "\n"
        )

        cmd = [
            agy_bin,
            "--no-server",
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
            "--disable-slash-commands",
            "--print-timeout",
            DEFAULT_AGY_PRINT_TIMEOUT,
        ]
        if self.model:
            cmd.extend(["--model", self.model])
        if self.effort:
            cmd.extend(["--effort", self.effort])
        cmd.extend(["--print", ""])

        attempt = 0
        retries = 0
        last_err = ""
        while True:
            attempt += 1
            try:
                proc = subprocess.run(
                    cmd,
                    input=stdin_payload,
                    text=True,
                    capture_output=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=DEFAULT_AGY_SUBPROCESS_TIMEOUT,
                )
            except subprocess.TimeoutExpired as exc:
                last_err = f"timeout after {exc.timeout}s"
            else:
                if proc.returncode != 0:
                    raw_err = (proc.stderr or proc.stdout or "").strip()
                    last_err = f"exit {proc.returncode}: {raw_err}" if raw_err else f"exit {proc.returncode}"
                else:
                    result_obj: dict[str, Any] | None = None
                    for raw_line in (proc.stdout or "").splitlines():
                        line = raw_line.strip()
                        if not line:
                            continue
                        try:
                            obj = json.loads(line)
                        except json.JSONDecodeError:
                            continue
                        if isinstance(obj, dict) and obj.get("event") == "result":
                            result_obj = obj

                    if result_obj is None:
                        last_err = "missing result event in stream-json output"
                    else:
                        res = result_obj.get("result")
                        if not isinstance(res, dict):
                            last_err = "malformed result payload in stream-json output"
                        else:
                            status = res.get("status")
                            if status != "SUCCESS":
                                last_err = str(res.get("error") or f"status={status}")
                            else:
                                raw_response = res.get("response")
                                if not isinstance(raw_response, str):
                                    last_err = "non-string response in stream-json output"
                                else:
                                    output = raw_response.strip()
                                    if not output:
                                        last_err = "empty response"
                                    elif response_mime_type == "application/json":
                                        cleaned = re.sub(
                                            r"^```(?:json)?\s*|\s*```$",
                                            "",
                                            output,
                                            flags=re.IGNORECASE,
                                        )
                                        try:
                                            json.loads(cleaned)
                                        except json.JSONDecodeError as exc:
                                            last_err = f"invalid JSON output: {exc}"
                                        else:
                                            return output
                                    else:
                                        return output

            err_preview = last_err.splitlines()[0][:200] if last_err else "unknown error"
            if self.max_retries is not None and retries >= self.max_retries:
                raise RuntimeError(
                    f"Antigravity CLI failed on model '{self.model}' "
                    f"after {attempt} attempt(s) ({retries} retry/retries): {err_preview}"
                )
            retries += 1
            delay = retries * self.retry_delay_step_seconds
            logger.warning(
                "Antigravity model '%s' attempt %d failed (%s); retrying in %.0fs...",
                self.model,
                attempt,
                err_preview,
                delay,
            )
            self.sleep_fn(delay)

    def _generate(
        self,
        contents: str,
        system_instruction: str,
        response_mime_type: str | None = None,
        temperature: float = 0.3,
    ) -> str:
        if self.provider == "antigravity":
            return self._generate_via_antigravity(
                contents=contents,
                system_instruction=system_instruction,
                response_mime_type=response_mime_type,
            )

        from google.genai import types

        cfg_kwargs: dict[str, Any] = {
            "system_instruction": system_instruction,
            "temperature": temperature,
        }
        if response_mime_type:
            cfg_kwargs["response_mime_type"] = response_mime_type

        resp = self.client.models.generate_content(
            model=self.model,
            contents=contents,
            config=types.GenerateContentConfig(**cfg_kwargs),
        )
        return (resp.text or "").strip()

    def extract_glossary_from_references(
        self, reference_tabs: dict[str, str], max_chapters: int = 10
    ) -> list[GlossaryEntry]:
        """Case ก: Extract 5-column Glossary entries from reference chapter tabs."""
        if not reference_tabs:
            return []
        selected_tabs = (
            dict(list(reference_tabs.items())[-max_chapters:])
            if max_chapters > 0
            else dict(reference_tabs)
        )
        blocks = [
            f"=== {title} ===\n{text}" for title, text in selected_tabs.items()
        ]
        prompt = (
            "โปรดสกัดคำศัพท์ที่ต้องล็อกจากตอนอ้างอิงทั้งหมดด้านล่างนี้:\n\n"
            + "\n\n".join(blocks)
        )
        raw = self._generate(
            contents=prompt,
            system_instruction=GLOSSARY_EXTRACTION_SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            temperature=0.1,
        )
        # Strip accidental markdown code fences if present
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.IGNORECASE)
        items = json.loads(cleaned)
        entries: list[GlossaryEntry] = []
        for item in items:
            if not isinstance(item, dict):
                continue
            src = str(item.get("source", "")).strip()
            thai = str(item.get("thai", "")).strip()
            if not src and not thai:
                continue
            entries.append(
                GlossaryEntry(
                    source=src,
                    thai=thai,
                    category=str(item.get("category", "")).strip(),
                    status=str(item.get("status", "รอยืนยัน")).strip() or "รอยืนยัน",
                    note=str(item.get("note", "")).strip(),
                )
            )
        return entries

    def extract_reviewed_thai_terms(self, conflicts: list[TermConflict]) -> dict[str, str]:
        """Extract exact reviewed Thai translations from the latest human-reviewed Docs chapters."""
        if not conflicts:
            return {}

        blocks: list[str] = []
        for idx, conflict in enumerate(conflicts, start=1):
            pair_lines = [
                f"  - SRC: {src}\n    TH: {th}"
                for src, th in conflict.matched_pairs[:5]
            ]
            blocks.append(
                f"{idx}. source: {conflict.entry.source}\n"
                f"   current_glossary_thai: {conflict.entry.thai}\n"
                f"   latest_chapter: {conflict.latest_chapter}\n"
                "   pairs:\n"
                + ("\n".join(pair_lines) if pair_lines else "  (none)")
            )

        prompt = (
            "จากคู่ประโยคต้นฉบับและคำแปลไทยที่ทีมงานตรวจทานแล้วล่าสุดด้านล่างนี้ "
            "โปรดดึงคำแปลไทยที่ใช้งานจริงของแต่ละ `source` ออกมาให้ตรงตัวอักษร "
            "หากไม่สามารถระบุได้แน่ชัดให้คืนค่าสตริงว่าง \"\"\n"
            "ตอบเป็น JSON object รูปแบบ {\"<entry.source>\": \"<exact reviewed Thai translation>\"} เท่านั้น\n\n"
            + "\n\n".join(blocks)
        )
        raw = self._generate(
            contents=prompt,
            system_instruction=(
                "คุณคือผู้ช่วยตรวจสอบคลังคำศัพท์ ให้คืนค่าเฉพาะ JSON object "
                "ที่จับคู่คำต้นฉบับกับคำแปลไทยที่ปรากฏจริงในประโยคที่ทีมงานตรวจแล้วเท่านั้น"
            ),
            response_mime_type="application/json",
            temperature=0.0,
        )
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.IGNORECASE)
        try:
            parsed = json.loads(cleaned)
        except json.JSONDecodeError as exc:
            logger.warning("Failed to parse reviewed Thai terms JSON: %s", exc)
            return {}
        if not isinstance(parsed, dict):
            logger.warning(
                "Expected JSON object for reviewed Thai terms, got %s",
                type(parsed).__name__,
            )
            return {}

        resolved: dict[str, str] = {}
        for key, value in parsed.items():
            if not isinstance(key, str) or not isinstance(value, str):
                continue
            src = key.strip()
            thai = value.strip()
            if src and thai:
                resolved[src] = thai
        return resolved

    def _build_translation_prompt(
        self,
        source_text: str,
        chapter_num: str,
        glossary: GlossaryData,
        recent_ref_tabs: dict[str, str],
        rolling_context: RollingContext,
        characters_profile: str = "",
        synopsis_md: str = "",
        memory_md: str = "",
        glossary_md: str = "",
    ) -> str:
        sections: list[str] = []

        locked_lines = [
            f"- {e.source} => {e.thai} ({e.category})"
            for e in glossary.locked
        ]
        sections.append(
            "=== Glossary (สถานะ: ล็อกแล้ว — บังคับใช้ตามนี้เท่านั้น) ===\n"
            + ("\n".join(locked_lines) if locked_lines else "(ไม่มีรายการ)")
        )

        if synopsis_md and synopsis_md.strip():
            sections.append(
                "=== เรื่องย่อ & บริบทโลก/โทนเรื่อง (เรื่องย่อ.md) ===\n"
                + synopsis_md.strip()[:4000]
            )

        if characters_profile and characters_profile.strip():
            sections.append(
                "=== โปรไฟล์น้ำเสียงและระดับความสุภาพตัวละครหลัก (characters.md) ===\n"
                + characters_profile.strip()[:6000]
            )

        if glossary_md and glossary_md.strip():
            sections.append(
                "=== คลังคำศัพท์จาก Session (glossary.md — ใช้เสริมความสม่ำเสมอ หากขัดกับแท็บ Glossary ที่ล็อกแล้ว ให้แท็บ Glossary ชนะ) ===\n"
                + glossary_md.strip()[:6000]
            )

        if memory_md and memory_md.strip():
            sections.append(
                "=== ความทรงจำเนื้อเรื่องและสรรพนามล่าสุดจาก Session (memory.md) ===\n"
                + memory_md.strip()[-6000:]
            )

        if glossary.pending:
            pending_lines = [
                f"- {e.source} => {e.thai} ({e.category}) [รอยืนยัน]"
                for e in glossary.pending
            ]
            sections.append(
                "=== Glossary (สถานะ: รอยืนยัน — ห้ามบังคับใช้ ให้แสดงเป็นตัวเลือกในส่วนที่ 2 หากพบในตอนนี้) ===\n"
                + "\n".join(pending_lines)
            )

        rc_block = rolling_context.format_for_prompt()
        if rc_block:
            sections.append(rc_block)

        if recent_ref_tabs:
            ref_blocks = [
                f"--- ตัวอย่างสำนวน: {title} ---\n{text[:6000]}"
                for title, text in recent_ref_tabs.items()
            ]
            sections.append(
                "=== ตอนอ้างอิง (ใช้เป็นแบบอย่างสำนวนและน้ำเสียงเท่านั้น ถ้าขัดกับ Glossary ให้ Glossary ชนะ) ===\n"
                + "\n\n".join(ref_blocks)
            )

        sections.append(
            f"=== ต้นฉบับที่ต้องแปล (ตอนที่ {chapter_num}) ===\n{source_text.strip()}"
        )
        return "\n\n".join(sections)

    def _run_batch_with_qa_retry(
        self,
        prompt: str,
        system_instruction: str,
        expected_ids: list[str],
        locked_glossary: list[GlossaryEntry],
        temperature: float,
        max_retries: int,
        label: str = "",
        batch_balloons: list[tuple[str, str]] | None = None,
    ) -> tuple[str, BatchQAResult]:
        output = self._generate(
            contents=prompt,
            system_instruction=system_instruction,
            temperature=temperature,
        )
        if batch_balloons:
            output = _repair_single_line_output(output, batch_balloons)
        if not expected_ids:
            return output, BatchQAResult([], [], [])

        qa = validate_batch_translation(expected_ids, output, locked_glossary)
        best_output, best_qa = output, qa
        retries = 0
        while qa.missing_ids and retries < max_retries:
            retries += 1
            reminder = (
                f"\n\n=== ข้อควรระวัง (ลองใหม่ครั้งที่ {retries}) ===\n"
                f"ผลแปลรอบก่อนหน้าตกบอลลูนต่อไปนี้: {', '.join(qa.missing_ids)}\n"
                "กรุณาแปลให้ครบทุกบอลลูนในชุดนี้ ห้ามข้ามหรือรวมบอลลูน "
                "และใส่เลข [#n] นำหน้าบรรทัดคำแปลทุกบอลลูน (1 บรรทัดต่อบอลลูน: [#n] คำแปล)"
            )
            logger.warning(
                "QA missing IDs%s (%s); retrying %d/%d",
                f" [{label}]" if label else "",
                ", ".join(qa.missing_ids),
                retries,
                max_retries,
            )
            output = self._generate(
                contents=prompt + reminder,
                system_instruction=system_instruction,
                temperature=temperature,
            )
            if batch_balloons:
                output = _repair_single_line_output(output, batch_balloons)
            qa = validate_batch_translation(expected_ids, output, locked_glossary)
            cand_has_p1 = bool(_split_output_parts(output)[0].strip())
            best_has_p1 = bool(_split_output_parts(best_output)[0].strip())
            if len(qa.missing_ids) < len(best_qa.missing_ids) or (
                len(qa.missing_ids) == len(best_qa.missing_ids) and cand_has_p1 and not best_has_p1
            ):
                best_output, best_qa = output, qa
        return best_output, best_qa

    def translate_chapter(
        self,
        source_text: str,
        chapter_num: str,
        glossary: GlossaryData,
        reference_tabs: dict[str, str],
        rolling_context: RollingContext,
        mode: str | None = "modern",
        characters_profile: str = "",
        synopsis_md: str = "",
        memory_md: str = "",
        glossary_md: str = "",
        max_ref_chapters: int = DEFAULT_MAX_REF_CHAPTERS,
        batch_size: int = DEFAULT_BATCH_SIZE,
        tail_size: int = DEFAULT_TAIL_SIZE,
        batch_max_retries: int = DEFAULT_BATCH_MAX_RETRIES,
        passes: int = 1,
        translate_temperature: float = DEFAULT_TRANSLATE_TEMPERATURE,
        polish_temperature: float = DEFAULT_POLISH_TEMPERATURE,
        clean_en_ocr: bool = True,
    ) -> str:
        """Case ข: Translate a chapter with locked Glossary, Reference style, adaptive batching, QA gate, and optional Pass 2 polish."""
        recent_ref_tabs = (
            dict(list(reference_tabs.items())[-max_ref_chapters:])
            if reference_tabs and max_ref_chapters > 0
            else {}
        )

        resolved_mode = mode
        if not resolved_mode or resolved_mode.strip().lower() == "auto":
            style_ref_tabs = (
                dict(list(reference_tabs.items())[-10:]) if reference_tabs else {}
            )
            detected, stats = detect_style_mode(
                reference_tabs=style_ref_tabs,
                glossary_terms=[e.thai for e in glossary.locked],
                max_chapters=10,
            )
            resolved_mode = detected
            print(
                f"Auto-detected style mode: '{resolved_mode}' "
                f"(scanned {stats['chapters_scanned']} ref chapter(s); "
                f"wuxia={stats['wuxia']}, modern={stats['modern']})"
            )
        system_instruction = build_translation_system_instruction(resolved_mode)

        if clean_en_ocr:
            extra_terms: list[str] = [e.source for e in glossary.locked if e.source]
            if glossary_md and glossary_md.strip():
                extra_terms.extend(extract_latin_glossary_terms(glossary_md))
            cleaned_source, ocr_stats = clean_en_ocr_text(
                source_text, glossary_terms=extra_terms
            )
            if ocr_stats.get("applied"):
                logger.info(
                    "🧹 EN OCR pre-cleaner applied (watermarks=%d, noise=%d, tokens_fixed=%d)",
                    ocr_stats.get("filtered_watermarks", 0),
                    ocr_stats.get("filtered_noise", 0),
                    ocr_stats.get("tokens_fixed", 0),
                )
                source_text = cleaned_source

        preamble, balloons = _parse_source_with_markers(source_text)
        use_batching = batch_size > 0 and len(balloons) > batch_size
        all_warnings: list[str] = []

        if use_batching:
            batches = [
                balloons[i : i + batch_size]
                for i in range(0, len(balloons), batch_size)
            ]
            logger.info(
                "📦 Adaptive batching: %d balloons -> %d batch(es) (batch_size=%d, tail=%d)",
                len(balloons),
                len(batches),
                batch_size,
                tail_size,
            )
            batch_outputs: list[str] = []
            prev_tail: list[str] = list(rolling_context.recent_tail)
            for idx, batch in enumerate(batches, start=1):
                batch_ids = [bid for bid, _ in batch]
                logger.info(
                    "⏳ [Batch %d/%d] Translating %d balloon(s) (%s..%s)...",
                    idx,
                    len(batches),
                    len(batch_ids),
                    batch_ids[0],
                    batch_ids[-1],
                )
                batch_text = "\n\n".join(block for _, block in batch)
                if idx == 1 and preamble:
                    batch_text = f"{preamble}\n\n{batch_text}"
                if idx == 1:
                    batch_rc = rolling_context
                else:
                    batch_rc = RollingContext(
                        doc_id=rolling_context.doc_id,
                        last_chapter=chapter_num,
                        summary=rolling_context.summary,
                        recent_tail=prev_tail,
                    )
                prompt = self._build_translation_prompt(
                    source_text=batch_text,
                    chapter_num=chapter_num,
                    glossary=glossary,
                    recent_ref_tabs=recent_ref_tabs,
                    rolling_context=batch_rc,
                    characters_profile=characters_profile,
                    synopsis_md=synopsis_md,
                    memory_md=memory_md,
                    glossary_md=glossary_md,
                )
                label = f"batch {idx}/{len(batches)}"
                out, qa = self._run_batch_with_qa_retry(
                    prompt=prompt,
                    system_instruction=system_instruction,
                    expected_ids=batch_ids,
                    locked_glossary=glossary.locked,
                    temperature=translate_temperature,
                    max_retries=batch_max_retries,
                    label=label,
                    batch_balloons=batch,
                )
                batch_outputs.append(out)
                new_tail = extract_recent_tail(out, max_bubbles=tail_size)
                if new_tail:
                    prev_tail = new_tail
                if qa.has_issues:
                    details: list[str] = []
                    if qa.missing_ids:
                        details.append(f"missing={len(qa.missing_ids)}")
                    if qa.cjk_leaks:
                        details.append(f"cjk_leaks={len(qa.cjk_leaks)}")
                    if qa.glossary_mismatches:
                        details.append(f"glossary_mismatches={len(qa.glossary_mismatches)}")
                    logger.info(
                        "⚠️ [Batch %d/%d] QA completed with warnings (%s)",
                        idx,
                        len(batches),
                        ", ".join(details),
                    )
                    all_warnings.extend(qa.format_warnings(label=label))
                else:
                    logger.info("✅ [Batch %d/%d] QA passed", idx, len(batches))
            result = _merge_batch_outputs(batch_outputs)
        else:
            if balloons:
                if batch_size > 0:
                    logger.info(
                        "📦 Single-shot translation: %d balloon(s) (<= %d)",
                        len(balloons),
                        batch_size,
                    )
                else:
                    logger.info(
                        "📦 Single-shot translation: %d balloon(s) (batching disabled)",
                        len(balloons),
                    )
            else:
                logger.info("📦 Single-shot translation (no [#id] markers)")
            expected_ids = [bid for bid, _ in balloons]
            prompt = self._build_translation_prompt(
                source_text=source_text,
                chapter_num=chapter_num,
                glossary=glossary,
                recent_ref_tabs=recent_ref_tabs,
                rolling_context=rolling_context,
                characters_profile=characters_profile,
                synopsis_md=synopsis_md,
                memory_md=memory_md,
                glossary_md=glossary_md,
            )
            result, qa = self._run_batch_with_qa_retry(
                prompt=prompt,
                system_instruction=system_instruction,
                expected_ids=expected_ids,
                locked_glossary=glossary.locked,
                temperature=translate_temperature,
                max_retries=batch_max_retries,
                batch_balloons=balloons,
            )
            if qa.has_issues:
                all_warnings.extend(qa.format_warnings())

        result = _append_part3_warnings(result, all_warnings)

        if passes == 2:
            logger.info("✨ [Pass 2] Running whole-chapter polish...")
            result = self._run_pass2_polish(
                pass1_output=result,
                chapter_num=chapter_num,
                glossary=glossary,
                characters_profile=characters_profile,
                system_instruction=system_instruction,
                polish_temperature=polish_temperature,
            )

        return result

    def _run_pass2_polish(
        self,
        pass1_output: str,
        chapter_num: str,
        glossary: GlossaryData,
        characters_profile: str,
        system_instruction: str,
        polish_temperature: float,
    ) -> str:
        part1, part2_body, part3_body = _split_output_parts(pass1_output)
        pass1_groups = _group_output_balloons(part1)
        pass1_ids = [bid for bid, _ in pass1_groups]
        pass1_paired = Counter(
            bid
            for bid, lines in pass1_groups
            if sum(1 for ln in lines if _BALLOON_ID_RE.match(ln)) >= 2
        )
        pass1_source_balloons: list[tuple[str, str]] = []
        for bid, lines in pass1_groups:
            src_text, _ = _split_balloon_source_thai(lines)
            if src_text:
                pass1_source_balloons.append((bid, f"{bid} {src_text}"))

        locked_lines = [
            f"- {e.source} => {e.thai} ({e.category})"
            for e in glossary.locked
        ]
        polish_sections = [
            "=== ภารกิจ Pass 2: ขัดเกลาสำนวนทั้งตอน ===",
            "โปรดขัดเกลาบทแปลส่วนที่ 1 ด้านล่างให้ลื่นไหลเป็นธรรมชาติ เชื่อมรอยต่อระหว่างช่วงให้เนียน "
            "ตรวจสรรพนามและระดับความสุภาพให้สม่ำเสมอ และกระชับพอดีกับบอลลูนมังงะ "
            "ห้ามตัด รวม หรือสลับลำดับเลขบอลลูน [#n] และส่งเฉพาะบรรทัดคำแปล 1 บรรทัดต่อบอลลูนในรูปแบบ [#n] คำแปล",
            "=== Glossary (สถานะ: ล็อกแล้ว — ห้ามเปลี่ยนคำเหล่านี้) ===\n"
            + ("\n".join(locked_lines) if locked_lines else "(ไม่มีรายการ)"),
        ]
        if characters_profile and characters_profile.strip():
            polish_sections.append(
                "=== โปรไฟล์น้ำเสียงและระดับความสุภาพตัวละครหลัก (characters.md) ===\n"
                + characters_profile.strip()[:6000]
            )
        polish_sections.append(
            f"=== ส่วนที่ 1 คำแปลฉบับร่าง (ตอนที่ {chapter_num}) ===\n{part1}"
        )

        polished_raw = self._generate(
            contents="\n\n".join(polish_sections),
            system_instruction=system_instruction,
            temperature=polish_temperature,
        )
        if pass1_source_balloons:
            polished_raw = _repair_single_line_output(polished_raw, pass1_source_balloons)
        polished_part1, _, _ = _split_output_parts(polished_raw)
        if not polished_part1.strip():
            logger.warning("Pass 2 polish returned empty output; falling back to Pass 1 output")
            return _append_part3_warnings(
                pass1_output,
                ["- [QA pass2] Polish skipped (empty output); kept Pass 1 output"],
            )

        qa = validate_batch_translation(pass1_ids, polished_part1, glossary.locked)
        if qa.missing_ids:
            logger.warning(
                "Pass 2 polish dropped IDs (%s); falling back to Pass 1 output",
                ", ".join(qa.missing_ids),
            )
            return _append_part3_warnings(
                pass1_output,
                [f"- [QA pass2] Polish skipped (dropped IDs: {', '.join(qa.missing_ids)}); kept Pass 1 output"],
            )

        if pass1_paired:
            pass2_paired = Counter(
                bid
                for bid, lines in _group_output_balloons(polished_part1)
                if sum(1 for ln in lines if _BALLOON_ID_RE.match(ln)) >= 2
            )
            lost_pairs: list[str] = []
            for bid, count in pass1_paired.items():
                if pass2_paired[bid] < count:
                    lost_pairs.extend([bid] * (count - pass2_paired[bid]))
            if lost_pairs:
                logger.warning(
                    "Pass 2 polish lost paired source lines (%s); falling back to Pass 1 output",
                    ", ".join(lost_pairs),
                )
                return _append_part3_warnings(
                    pass1_output,
                    [f"- [QA pass2] Polish skipped (lost paired source line for: {', '.join(lost_pairs)}); kept Pass 1 output"],
                )

        cleaned_notes = [
            note for note in _extract_part3_notes(part3_body) if not note.startswith("- [QA")
        ]
        merged = _format_three_part_output(
            polished_part1,
            _extract_part2_rows(part2_body),
            cleaned_notes,
        )
        if qa.has_issues:
            merged = _append_part3_warnings(merged, qa.format_warnings(label="pass2"))
        logger.info("✅ [Pass 2] Polish complete")
        return merged

    def update_rolling_summary(
        self,
        previous_summary: str,
        chapter_num: str,
        translated_output: str,
        glossary: GlossaryData | None = None,
    ) -> str:
        """Produce a concise updated plot, character-name, and politeness-level summary for the next chapter."""
        part1 = re.split(r"(?m)^\s*(?:#+\s*)?ส่วนที่\s*2", translated_output, maxsplit=1)[0]
        glossary_block = ""
        if glossary and glossary.locked:
            locked_names = [
                f"- {e.source} => {e.thai} ({e.category})"
                for e in glossary.locked
            ]
            glossary_block = (
                "ชื่อตัวละครและศัพท์ล็อกแล้วจาก Glossary (ให้ใช้ชื่อจริงตามนี้เสมอ ห้ามเรียกว่า 'ยังไม่ปรากฏชื่อ' หากมีในรายการ):\n"
                + "\n".join(locked_names)
                + "\n\n"
            )
        prompt = (
            f"{glossary_block}"
            f"สรุปเนื้อเรื่องก่อนหน้า:\n{previous_summary or '(ยังไม่มี)'}\n\n"
            f"เนื้อหาตอนที่ {chapter_num} ที่เพิ่งแปลเสร็จ:\n{part1[:12000]}\n\n"
            "โปรดอัปเดตสรุปเนื้อเรื่องต่อเนื่องเป็นภาษาไทยกระชับ (ไม่เกิน 300 คำ) โดยแบ่งเป็น 3 หัวข้อย่อยชัดเจน:\n"
            "1. **สรุปเหตุการณ์:** เหตุการณ์สำคัญของตอน\n"
            "2. **ตัวละครที่ปรากฏ:** ระบุชื่อจริงตาม Glossary (ถ้ามี) พร้อมบทบาทสั้นๆ\n"
            "3. **ระดับความสุภาพและสรรพนามระหว่างตัวละคร:** ระบุเป็นคู่ เช่น `A -> B: แทนตัว '...' / เรียก '...' (ระดับ: กันเอง/สุภาพ/เย็นชา/หยาบ/เคารพ)` "
            "เพื่อส่งต่อให้ตอนถัดไปใช้ระดับความสุภาพและสรรพนามตรงกัน"
        )
        return self._generate(
            contents=prompt,
            system_instruction="คุณคือผู้ช่วยสรุปบริบทนิยายและการ์ตูนสำหรับงานแปลต่อเนื่อง ตอบเฉพาะข้อความสรุปเท่านั้น",
            temperature=0.2,
        )

    def update_characters_profile(
        self,
        existing_characters_md: str,
        chapter_num: str,
        translated_output: str,
        glossary: GlossaryData | None = None,
    ) -> str:
        """Merge newly seen characters into `characters.md` with explicit gender, pronouns, and polite particles."""
        part1 = re.split(r"(?m)^\s*(?:#+\s*)?ส่วนที่\s*2", translated_output, maxsplit=1)[0]
        glossary_block = ""
        if glossary and glossary.locked:
            locked_names = [
                f"- {e.source} => {e.thai} ({e.category})"
                for e in glossary.locked
            ]
            glossary_block = "ชื่อล็อกแล้วจาก Glossary:\n" + "\n".join(locked_names) + "\n\n"

        prompt = (
            f"{glossary_block}"
            f"ไฟล์ characters.md เดิม:\n{existing_characters_md or '(ยังไม่มี)'}\n\n"
            f"เนื้อหาตอนที่ {chapter_num} ที่เพิ่งแปลเสร็จ:\n{part1[:12000]}\n\n"
            "โปรดอัปเดตไฟล์ `characters.md` โดยคงข้อมูลตัวละครเดิมที่ยืนยันแล้วไว้ทั้งหมด และเพิ่มตัวละครใหม่ที่พบในตอนนี้ "
            "(หรือเติมเพศ/สรรพนามที่ชัดเจนขึ้นสำหรับตัวละครที่เดิมระบุว่า 'ไม่ระบุ')\n"
            "รูปแบบผลลัพธ์ (ตอบเป็น Markdown ล้วนเท่านั้น):\n"
            "# Character Profiles (โปรไฟล์ตัวละคร & เพศ)\n\n"
            "| ชื่อตัวละคร | เพศ (ชาย/หญิง/ไม่ระบุ) | สรรพนามแทนตัว | คำลงท้าย (ครับ/ค่ะ/ห้วน) | นิสัยการพูด & ความสัมพันธ์ |\n"
            "| --- | --- | --- | --- | --- |\n"
            "(ระบุเพศให้ชัดเจนที่สุดเพื่อป้องกันการแปลผิดระหว่าง ผม/ฉัน/เธอ และ ครับ/ค่ะ)"
        )
        return self._generate(
            contents=prompt,
            system_instruction="คุณคือผู้ช่วยดูแลคลังโปรไฟล์ตัวละครและเพศสำหรับงานแปลการ์ตูน ตอบเฉพาะเนื้อหา Markdown ของ characters.md เท่านั้น",
            temperature=0.2,
        )


def parse_part2_new_terms(translated_output: str, chapter_num: str) -> list[GlossaryEntry]:
    """Parse Markdown table rows from Part 2 (คำศัพท์ใหม่/เสนอแก้) into pending GlossaryEntry items."""
    m = re.search(
        r"(?m)^\s*(?:#+\s*)?ส่วนที่\s*2[^\n]*\n(.*?)(?=^\s*(?:#+\s*)?ส่วนที่\s*3|\Z)",
        translated_output,
        flags=re.DOTALL,
    )
    if not m:
        return []

    block = m.group(1).strip()
    if not block or block == "ไม่มี":
        return []

    entries: list[GlossaryEntry] = []
    for line in block.splitlines():
        line = line.strip()
        if not line.startswith("|") or not line.endswith("|"):
            continue
        cols = [c.strip() for c in line.strip("|").split("|")]
        if len(cols) < 3:
            continue
        # Skip header and separator rows
        if cols[0] in ("จีน", "ต้นฉบับ", "Source") or set(cols[0].replace("-", "").strip()) == set():
            continue
        if all(set(c.replace("-", "").replace(":", "").strip()) == set() for c in cols):
            continue
        source = cols[0]
        thai = cols[1]
        category = cols[2] if len(cols) > 2 else ""
        location = cols[3] if len(cols) > 3 else f"ตอน {chapter_num}"
        if not source or source == "ไม่มี":
            continue
        entries.append(
            GlossaryEntry(
                source=source,
                thai=thai,
                category=category,
                status="รอยืนยัน",
                note=location or f"ตอน {chapter_num}",
            )
        )
    return entries
