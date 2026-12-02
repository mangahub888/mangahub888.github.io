# 0009: Default Antigravity Model to gemini-4-neon-low with Fallback to gemini-3.8-flash

**Goal:** Set the default Antigravity provider model to `gemini-4-neon-low` and automatically fall back to `gemini-3.8-flash` if the primary model fails.
**Scope & Objective:** Update `DEFAULT_AGY_MODEL` to `"gemini-4-neon-low"` and add automatic fallback to `"gemini-3.8-flash"` in `GeminiTranslatorEngine._generate_via_antigravity` in `tools/translator/engine.py`.
**Blocked by:** 0008
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Set `DEFAULT_AGY_MODEL = "gemini-4-neon-low"` and add automatic fallback to `"gemini-3.8-flash"` in `tools/translator/engine.py`, verified with unit tests (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `GeminiTranslatorEngine(provider="antigravity").model == "gemini-4-neon-low"`
- [x] When primary `agy` call returns non-zero exit code, `_generate_via_antigravity` automatically retries with `--model gemini-3.8-flash`
- [x] Unit test verifies both default model and fallback behavior
- [x] Slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** Default Antigravity model was `gemini-4-neon-medium` with no automatic fallback if the primary model errored.
- **Solution:** Updated `DEFAULT_AGY_MODEL = "gemini-4-neon-low"` and added `DEFAULT_AGY_FALLBACK_MODEL = "gemini-3.8-flash"` fallback loop in `GeminiTranslatorEngine._generate_via_antigravity` (`tools/translator/engine.py`).
- **Evidence:** Unit test verified `eng.model == "gemini-4-neon-low"` and mocked failure on `gemini-4-neon-low` automatically falling back to `gemini-3.8-flash` (`ALL TICKET 0009 TESTS PASSED!`).
