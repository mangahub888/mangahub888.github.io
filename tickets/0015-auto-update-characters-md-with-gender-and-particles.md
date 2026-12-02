# 0015: Auto-Update characters.md with Explicit Gender, Pronouns, and Ending Particles

**Goal:** Continuously maintain per-title `characters.md` on Drive with explicit character gender (`ชาย`/`หญิง`/`ไม่ระบุ`), self-pronouns (`ผม`/`ฉัน`/`ข้า`), and polite ending particles (`ครับ`/`ค่ะ`/ห้วน) to prevent gender pronoun/particle mistakes across chapters.
**Scope & Objective:**
- Add `update_characters_profile(...)` to `tools/translator/engine.py` to merge new characters and update `characters.md` in a structured 5-column Markdown table (`ชื่อตัวละคร | เพศ | สรรพนามแทนตัว | คำลงท้าย | นิสัยการพูด & ความสัมพันธ์`).
- Call `update_characters_profile(...)` in `tools/translator/cli.py` when `--session-slug` is set, writing `session_dir / "characters.md"` so `push_and_clean_session` automatically syncs it to Drive `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ/<slug>/`.
**Blocked by:** 0014
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Add `update_characters_profile` to `tools/translator/engine.py` and wire automatic `characters.md` update in `tools/translator/cli.py`, verified with unit test (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `GeminiTranslatorEngine.update_characters_profile(...)` generates/merges a structured Markdown table including explicit `เพศ (ชาย/หญิง/ไม่ระบุ)`, `สรรพนามแทนตัว`, and `คำลงท้าย (ครับ/ค่ะ/ห้วน)`
- [x] `tools/translator/cli.py` automatically updates `session_dir / "characters.md"` after each chapter when `--session-slug` is set
- [x] Unit test verifies `update_characters_profile` prompt and `characters.md` persistence
- [x] Slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** Needed `characters.md` to be continuously updated after every chapter with explicit gender (`ชาย`/`หญิง`/`ไม่ระบุ`), self-pronouns, and polite ending particles (`ครับ`/`ค่ะ`/ห้วน) to prevent gender pronoun/particle mistakes.
- **Solution:** Added `GeminiTranslatorEngine.update_characters_profile(...)` in `tools/translator/engine.py` and wired automatic `characters.md` read-merge-write in `tools/translator/cli.py` so `push_and_clean_session` automatically syncs it to Drive `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ/<slug>/characters.md`.
- **Evidence:** Unit test verified `update_characters_profile` prompt includes explicit gender/pronoun/particle table schema and syntax check passed.
