# 0076 — Ban Sentence-Final `อย่างไร` and `หรือ` in Mode A Dialogue

- **Status:** `done`
- **Owner:** `@worker-rules2`
- **Created:** 2026-12-31
- **Branch:** `swarm-worker-rules2-f7df3c58`
- **Goal:** Update `MODE_A_INSTRUCTIONS` in `tools/translator/rules.py` to remove sentence-final `อย่างไร` and `หรือ` from Mode A dialogue while allowing question structures like `ใช่หรือไม่`.
- **Scope & Objective:**
  - Under `จังหวะเว็บตูนยืดหยุ่น (ยังไง / เหรอ / ครับ-ค่ะ / หางเสียงธรรมชาติ):` in `MODE_A_INSTRUCTIONS`, explicitly ban sentence-final `อย่างไร` and `หรือ` in Mode A dialogue while permitting `หรือ` in question structures (`ใช่หรือไม่` / `...หรือไม่` / `...หรือเปล่า` / `A หรือ B`).
  - Update the formal bullet (`ทางการ / พูดกับผู้อาวุโส ผู้นำ อาจารย์`) to recommend `ใช่หรือไม่` / `...หรือเปล่า` / `ยังไง` / `แบบนี้` + `ครับ` / `ค่ะ` and forbid sentence-final `อย่างไร` or bare `...หรือ`.
  - Leave `MODE_B_INSTRUCTIONS` and all other Mode A rules (pronouns, particles, 4-level register, likay/`เสีย` bans, skill rules, examples, Use Cases) untouched.
  - Update `test_mode_a_mirrors_mode_b_flexible_rhythm_and_use_cases` in `tests/test_translator_rules.py` to assert the ban and exceptions.
- **Blocked by:** None

## Task Slices & Micro-Commit Checklist

- [x] Read `wiki/index.md`, `tools/translator/rules.py`, `tests/test_translator_rules.py`, and `wiki/log.md`.
- [x] Reproduce Red state in `tests/test_translator_rules.py` (`test_mode_a_mirrors_mode_b_flexible_rhythm_and_use_cases`).
- [x] Update `MODE_A_INSTRUCTIONS` in `tools/translator/rules.py` (without touching `MODE_B_INSTRUCTIONS`).
- [x] Verify Green state with `test_translator_rules.py` and `test_translator_batching_qa.py`.
- [x] Append 4-line summary entry to `wiki/log.md`.

## Acceptance Criteria

- `MODE_A_INSTRUCTIONS` bans sentence-final `อย่างไร` and `หรือ` in Mode A dialogue while allowing `ใช่หรือไม่` / `...หรือไม่` / `...หรือเปล่า` / `A หรือ B`.
- Formal bullet no longer recommends sentence-final `หรือ` / `อย่างไร`.
- `MODE_B_INSTRUCTIONS` is untouched.
- `test_translator_rules.py` and `test_translator_batching_qa.py` pass.

## Resolution / Notes

- Updated `MODE_A_INSTRUCTIONS` in `tools/translator/rules.py`, updated `tests/test_translator_rules.py`, and logged the entry in `wiki/log.md`.
- Verified with `test_translator_rules.py` and `test_translator_batching_qa.py`.
