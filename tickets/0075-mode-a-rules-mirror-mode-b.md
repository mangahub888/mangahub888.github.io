# 0075 — Mirror Mode B Flexible Rhythm Structure in Mode A Rules

- **Status:** `done`
- **Owner:** `@worker-rules`
- **Created:** 2026-12-31
- **Branch:** `swarm-worker-rules-0dc9d7eb`
- **Goal:** Update `MODE_A_INSTRUCTIONS` in `tools/translator/rules.py` to mirror the structure of the user's updated `MODE_B_INSTRUCTIONS` while keeping all existing Mode A pronouns, endings, bans, and UI rules intact.
- **Scope & Objective:**
  - Add `จังหวะเว็บตูนยืดหยุ่น (ยังไง / เหรอ / ครับ-ค่ะ / หางเสียงธรรมชาติ):` section to `MODE_A_INSTRUCTIONS` with `ยังไง`/`เหรอ` as standard spoken question forms (reserving `หรือ`/`อย่างไร` for formal/narration/UI), formal vs casual split, and anti-mixing/stacking examples.
  - Add `ตัวอย่างที่ถูกต้อง` and 5 Mode A `Use Cases` mirroring `MODE_B_INSTRUCTIONS`.
  - Keep all existing Mode A pronouns (`ผม ฉัน นาย เธอ คุณ` + `ครับ ค่ะ`, `แก ไอ้ วะ`, ban `มึง`/`กู`), `LIKAY_BANNED_TERMS`, archaic `เสีย` rule with literal exceptions, 4-level register with UI `"คุณ"`, and skill/move names intact.
  - Preserve the user's existing `MODE_B_INSTRUCTIONS` and `WUXIA_MARKERS` updates untouched.
  - Update `tests/test_translator_rules.py` to cover the new Mode A rules and align `MODE_B_INSTRUCTIONS` particle assertion with its intentional list (`MODE_B_SPOKEN_PARTICLES`).
- **Blocked by:** None

## Task Slices & Micro-Commit Checklist

- [x] Read `tools/translator/rules.py`, `tests/test_translator_rules.py`, `git diff tools/translator/rules.py`, and `wiki/index.md`.
- [x] Reproduce Red state (`test_spoken_particles_allowed_in_both_modes_and_flavor` failing on `'แฮะ'` in `mode_b`).
- [x] Update `MODE_A_INSTRUCTIONS` in `tools/translator/rules.py` without modifying `MODE_B_INSTRUCTIONS` or `WUXIA_MARKERS`.
- [x] Update `tests/test_translator_rules.py` with Mode A flexible rhythm/use-case assertions and `MODE_B_SPOKEN_PARTICLES`.
- [x] Append Ticket 0075 summary to `wiki/log.md`.

## Acceptance Criteria

- `MODE_A_INSTRUCTIONS` mirrors `MODE_B_INSTRUCTIONS`'s `จังหวะเว็บตูนยืดหยุ่น`, formal/casual split, `ตัวอย่างที่ถูกต้อง`, and `Use Cases` while keeping all existing Mode A constraints intact.
- `MODE_B_INSTRUCTIONS` and `WUXIA_MARKERS` edits from the user remain intact.
- `test_translator_rules.py`, `test_translator_batching_qa.py`, and `test_translator_glossary_wiring.py` all pass.

## Resolution / Notes

- Updated `MODE_A_INSTRUCTIONS` in `tools/translator/rules.py`, aligned `tests/test_translator_rules.py`, and logged the entry in `wiki/log.md`.
- Verification run with `$env:PYTHONPATH = (Get-Location).Path`: `test_translator_rules.py`, `test_translator_batching_qa.py`, and `test_translator_glossary_wiring.py`.
