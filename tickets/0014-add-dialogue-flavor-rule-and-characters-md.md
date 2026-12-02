# 0014: Add Thai Dialogue Flavor Rule & Per-Title characters.md Session Support

**Goal:** Improve Thai translation naturalness/flavor across all titles and preserve permanent per-title character voice/politeness profiles in `characters.md` on Drive.
**Scope & Objective:**
- Create `workspace/rules/dialogue-flavor.md` and inject its concise flavor guidelines into `tools/translator/rules.py`.
- Add `characters.md` to `SESSION_FILES` in `tools/translator/session.py` and inject `characters.md` (when present in the ephemeral session) into `GeminiTranslatorEngine.translate_chapter` via `tools/translator/cli.py`.
**Blocked by:** 0013
**Status:** ready-for-agent

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Create `workspace/rules/dialogue-flavor.md` and inject flavor guidelines into `tools/translator/rules.py` (Verify -> `/scrutinize` -> `ship` -> commit)
- [ ] Slice 2: Add `characters.md` to `tools/translator/session.py` (`SESSION_FILES`) and wire `characters_profile` into `tools/translator/engine.py` & `tools/translator/cli.py` (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [ ] `workspace/rules/dialogue-flavor.md` exists and is referenced/included in `build_translation_system_instruction`
- [ ] `tools/translator/session.py` pulls and pushes `characters.md` alongside `meta.json`, `glossary.md`, `memory.md`
- [ ] `engine.translate_chapter` injects `characters_profile` when provided
- [ ] Every slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

{Populated upon completion}
