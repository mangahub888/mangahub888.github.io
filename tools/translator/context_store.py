"""Persistent Rolling Context Store (data/translator_state/<doc_id>.json)."""

from __future__ import annotations

import json
import re
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_STATE_DIR = Path("data") / "translator_state"


@dataclass
class RollingContext:
    doc_id: str
    last_chapter: str = ""
    summary: str = ""
    recent_tail: list[str] = field(default_factory=list)
    updated_at: str = ""

    def format_for_prompt(self) -> str:
        """Format rolling context for injection into the Gemini translation prompt."""
        if not self.summary and not self.recent_tail:
            return ""
        parts = ["=== บริบทต่อเนื่องจากตอนก่อนหน้า (Rolling Context) ==="]
        if self.last_chapter:
            parts.append(f"ตอนล่าสุดที่แปล: {self.last_chapter}")
        if self.summary:
            parts.append(f"สรุปเนื้อเรื่องและความสัมพันธ์ตัวละคร:\n{self.summary.strip()}")
        if self.recent_tail:
            parts.append("บทพูดท้ายตอนก่อนหน้า (เพื่อคงอารมณ์และน้ำเสียงต่อเนื่อง):")
            parts.append("\n\n".join(self.recent_tail))
        return "\n\n".join(parts)


def get_state_path(doc_id: str, state_dir: Path = DEFAULT_STATE_DIR) -> Path:
    safe_id = re.sub(r"[^a-zA-Z0-9_-]", "_", doc_id)
    return state_dir / f"{safe_id}.json"


def load_context(doc_id: str, state_dir: Path = DEFAULT_STATE_DIR) -> RollingContext:
    """Load persisted rolling context for a series, or return an empty one."""
    path = get_state_path(doc_id, state_dir)
    if not path.exists():
        return RollingContext(doc_id=doc_id)
    data = json.loads(path.read_text(encoding="utf-8"))
    return RollingContext(
        doc_id=data.get("doc_id", doc_id),
        last_chapter=data.get("last_chapter", ""),
        summary=data.get("summary", ""),
        recent_tail=data.get("recent_tail", []),
        updated_at=data.get("updated_at", ""),
    )


def save_context(ctx: RollingContext, state_dir: Path = DEFAULT_STATE_DIR) -> Path:
    """Persist rolling context as UTF-8 JSON."""
    state_dir.mkdir(parents=True, exist_ok=True)
    ctx.updated_at = datetime.now(timezone.utc).isoformat()
    path = get_state_path(ctx.doc_id, state_dir)
    path.write_text(
        json.dumps(asdict(ctx), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return path


def extract_recent_tail(translated_output: str, max_bubbles: int = 15) -> list[str]:
    """Extract the last N [#n] source+translation pairs from Part 1 of the output."""
    # Stop before Part 2
    part1 = re.split(r"(?m)^\s*(?:#+\s*)?ส่วนที่\s*2", translated_output, maxsplit=1)[0]
    lines = [ln.rstrip() for ln in part1.splitlines()]

    pairs: list[str] = []
    current_id: str | None = None
    current_lines: list[str] = []

    for line in lines:
        m = re.match(r"^(\[#\d+\])\s*", line)
        if m:
            bubble_id = m.group(1)
            if current_id is None:
                current_id = bubble_id
                current_lines = [line]
            elif bubble_id == current_id:
                current_lines.append(line)
            else:
                pairs.append("\n".join(current_lines))
                current_id = bubble_id
                current_lines = [line]
        elif not line.strip() and current_lines:
            pairs.append("\n".join(current_lines))
            current_id = None
            current_lines = []

    if current_lines:
        pairs.append("\n".join(current_lines))

    return pairs[-max_bubbles:]
