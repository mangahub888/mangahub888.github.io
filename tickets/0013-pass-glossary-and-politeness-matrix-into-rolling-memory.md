# 0013: Pass Locked Glossary & Character Politeness Matrix into Rolling Memory Summary

**Goal:** Ensure `memory.md` (Rolling Memory) always uses real character names from Tab 1 Glossary and explicitly records character-to-character politeness levels and pronouns.
**Scope & Objective:**
- Update `GeminiTranslatorEngine.update_rolling_summary` in `tools/translator/engine.py` to accept optional `glossary: GlossaryData | None = None` and instruct the model to output a structured **ระดับความสุภาพและสรรพนามระหว่างตัวละคร** section.
- Pass `glossary=glossary` from `tools/translator/cli.py`.
- Re-run Chapter 9 (`manga-82`) end-to-end to verify `memory.md` and `9(ชั่วคราว ห้ามใช้ลงคำ).txt`.
**Blocked by:** 0012
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Pass `glossary` into `update_rolling_summary` and require structured character politeness/pronoun matrix in `tools/translator/engine.py` & `tools/translator/cli.py`, then verify live on Chapter 9 (`manga-82`) (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `update_rolling_summary` receives locked Glossary names so it never writes "ยังไม่ปรากฏชื่อ" when the name is in Glossary
- [x] `memory.md` includes a structured **ระดับความสุภาพและสรรพนามระหว่างตัวละคร** section
- [x] Live re-run of Chapter 9 (`manga-82`) with `--mode auto` passes end-to-end
- [x] Slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** `update_rolling_summary` previously did not receive locked Glossary terms and did not enforce a structured character politeness/pronoun matrix in `memory.md`.
- **Solution:** Updated `GeminiTranslatorEngine.update_rolling_summary` (`tools/translator/engine.py`) to accept `glossary: GlossaryData | None = None` and output 3 structured sections (plot, characters with real Glossary names, and character-to-character politeness & pronoun matrix). Wired `glossary=glossary` in `tools/translator/cli.py`.
- **Evidence:** Live run on Chapter 9 (`manga-82`) auto-detected `'modern'` from 8 ref chapters, uploaded updated `9(ชั่วคราว ห้ามใช้ลงคำ).txt`, generated the 3-section `memory.md` with explicit politeness pairs, uploaded `memory.md` to Drive `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ/manga-82/`, and cleaned `workspace/_session/manga-82`.
