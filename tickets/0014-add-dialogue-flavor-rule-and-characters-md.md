# 0014: Add Thai Dialogue Flavor Rule & Per-Title characters.md Session Support

**Goal:** Improve Thai translation naturalness/flavor across all titles and preserve permanent per-title character voice/politeness profiles in `characters.md` on Drive.
**Scope & Objective:**
- Create `workspace/rules/dialogue-flavor.md` and inject its concise flavor guidelines into `tools/translator/rules.py`.
- Add `characters.md` to `SESSION_FILES` in `tools/translator/session.py` and inject `characters.md` (when present in the ephemeral session) into `GeminiTranslatorEngine.translate_chapter` via `tools/translator/cli.py`.
**Blocked by:** 0013
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Create `workspace/rules/dialogue-flavor.md` and inject flavor guidelines into `tools/translator/rules.py` (Verify -> `/scrutinize` -> `ship` -> commit)
- [x] Slice 2: Add `characters.md` to `tools/translator/session.py` (`SESSION_FILES`) and wire `characters_profile` into `tools/translator/engine.py` & `tools/translator/cli.py` (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `workspace/rules/dialogue-flavor.md` exists and is referenced/included in `build_translation_system_instruction`
- [x] `tools/translator/session.py` pulls and pushes `characters.md` alongside `meta.json`, `glossary.md`, `memory.md`
- [x] `engine.translate_chapter` injects `characters_profile` when provided
- [x] Every slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** Needed shared Thai dialogue flavor guidelines to avoid translationese and a permanent per-title `characters.md` file (separate from rolling `memory.md`) so main character voice & politeness profiles persist across 50–100+ chapters.
- **Solution:** Created `workspace/rules/dialogue-flavor.md`, injected flavor rules into `build_translation_system_instruction` (`tools/translator/rules.py`), added `characters.md` to `SESSION_FILES` (`tools/translator/session.py`), and wired `characters_profile` into `tools/translator/engine.py` & `tools/translator/cli.py`.
- **Evidence:** Verified `build_translation_system_instruction`, `SESSION_FILES`, and `engine.translate_chapter` signature & prompt injection via unit check.
