"""Gemini API translation engine: Case ก extraction, Case ข translation, and rolling summary."""

from __future__ import annotations

import json
import logging
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import time
from collections.abc import Callable
from typing import Any

from .context_store import RollingContext
from .gdocs_client import GlossaryData, GlossaryEntry
from .glossary_reconciler import TermConflict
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

logger = logging.getLogger(__name__)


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

        prompt_file: pathlib.Path | None = None
        if len(full_prompt) > 12000:
            tmp = tempfile.NamedTemporaryFile(
                mode="w", suffix="_agy_prompt.txt", encoding="utf-8", delete=False
            )
            tmp.write(full_prompt)
            tmp.close()
            prompt_file = pathlib.Path(tmp.name)
            print_arg = (
                f"Read the UTF-8 file at '{prompt_file}' completely and follow ALL system "
                "instructions and user input inside it strictly. Output ONLY the final requested "
                "response with no extra commentary."
            )
        else:
            print_arg = full_prompt

        cmd = [
            agy_bin,
            "--output-format",
            "text",
            "--disable-slash-commands",
            "--print-timeout",
            DEFAULT_AGY_PRINT_TIMEOUT,
        ]
        if self.model:
            cmd.extend(["--model", self.model])
        if self.effort:
            cmd.extend(["--effort", self.effort])
        if prompt_file is not None:
            cmd.append("--dangerously-skip-permissions")
        cmd.append(f"--print={print_arg}")

        attempt = 0
        retries = 0
        last_err = ""
        try:
            while True:
                attempt += 1
                try:
                    proc = subprocess.run(
                        cmd,
                        text=True,
                        capture_output=True,
                        encoding="utf-8",
                        timeout=DEFAULT_AGY_SUBPROCESS_TIMEOUT,
                    )
                except subprocess.TimeoutExpired as exc:
                    last_err = f"timeout after {exc.timeout}s"
                else:
                    if proc.returncode != 0:
                        raw_err = (proc.stderr or proc.stdout or "").strip()
                        last_err = f"exit {proc.returncode}: {raw_err}" if raw_err else f"exit {proc.returncode}"
                    else:
                        output = (proc.stdout or "").strip()
                        if not output:
                            last_err = "empty stdout"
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
        finally:
            if prompt_file is not None:
                prompt_file.unlink(missing_ok=True)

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
    ) -> str:
        """Case ข: Translate a chapter with locked Glossary, Reference style, and Rolling Context."""
        sections: list[str] = []

        # 1. Locked Glossary
        locked_lines = [
            f"- {e.source} => {e.thai} ({e.category})"
            for e in glossary.locked
        ]
        sections.append(
            "=== Glossary (สถานะ: ล็อกแล้ว — บังคับใช้ตามนี้เท่านั้น) ===\n"
            + ("\n".join(locked_lines) if locked_lines else "(ไม่มีรายการ)")
        )

        # 1b. Story & World Context (เรื่องย่อ.md)
        if synopsis_md and synopsis_md.strip():
            sections.append(
                "=== เรื่องย่อ & บริบทโลก/โทนเรื่อง (เรื่องย่อ.md) ===\n"
                + synopsis_md.strip()[:4000]
            )

        # 1c. Character Voice & Politeness Profile (characters.md)
        if characters_profile and characters_profile.strip():
            sections.append(
                "=== โปรไฟล์น้ำเสียงและระดับความสุภาพตัวละครหลัก (characters.md) ===\n"
                + characters_profile.strip()[:6000]
            )

        # 1d. Session Glossary Snapshot (glossary.md)
        if glossary_md and glossary_md.strip():
            sections.append(
                "=== คลังคำศัพท์จาก Session (glossary.md — ใช้เสริมความสม่ำเสมอ หากขัดกับแท็บ Glossary ที่ล็อกแล้ว ให้แท็บ Glossary ชนะ) ===\n"
                + glossary_md.strip()[:6000]
            )

        # 1e. Session Rolling Memory (memory.md — latest chapters)
        if memory_md and memory_md.strip():
            sections.append(
                "=== ความทรงจำเนื้อเรื่องและสรรพนามล่าสุดจาก Session (memory.md) ===\n"
                + memory_md.strip()[-6000:]
            )

        # 2. Pending Glossary (candidates only)
        if glossary.pending:
            pending_lines = [
                f"- {e.source} => {e.thai} ({e.category}) [รอยืนยัน]"
                for e in glossary.pending
            ]
            sections.append(
                "=== Glossary (สถานะ: รอยืนยัน — ห้ามบังคับใช้ ให้แสดงเป็นตัวเลือกในส่วนที่ 2 หากพบในตอนนี้) ===\n"
                + "\n".join(pending_lines)
            )

        # 3. Rolling Context
        rc_block = rolling_context.format_for_prompt()
        if rc_block:
            sections.append(rc_block)

        # 4. Reference Tabs (latest 10 chapters for style/tone & vocabulary)
        recent_ref_tabs = dict(list(reference_tabs.items())[-10:]) if reference_tabs else {}
        if recent_ref_tabs:
            ref_blocks = [
                f"--- ตัวอย่างสำนวน: {title} ---\n{text[:6000]}"
                for title, text in reference_tabs.items()
            ]
            sections.append(
                "=== ตอนอ้างอิง (ใช้เป็นแบบอย่างสำนวนและน้ำเสียงเท่านั้น ถ้าขัดกับ Glossary ให้ Glossary ชนะ) ===\n"
                + "\n\n".join(ref_blocks)
            )

        # 5. Source chapter to translate
        sections.append(
            f"=== ต้นฉบับที่ต้องแปล (ตอนที่ {chapter_num}) ===\n{source_text.strip()}"
        )

        resolved_mode = mode
        if not resolved_mode or resolved_mode.strip().lower() == "auto":
            detected, stats = detect_style_mode(
                reference_tabs=recent_ref_tabs,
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
        return self._generate(
            contents="\n\n".join(sections),
            system_instruction=system_instruction,
            temperature=0.35,
        )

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
