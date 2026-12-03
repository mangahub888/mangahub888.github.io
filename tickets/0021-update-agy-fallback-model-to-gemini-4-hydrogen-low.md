# 0021: Update Antigravity Fallback Model to `gemini-4-hydrogen-low` & Log Primary Failure Reason

**Goal:** Replace the retired `gemini-3.8-flash` fallback model in `tools/translator/engine.py` with `gemini-4-hydrogen-low` (verified via `agy models`), and log a concise snippet of `last_err` when falling back so primary failures are diagnosable.

**Scope & Objective:**
- Slice 1: Update `DEFAULT_AGY_FALLBACK_MODEL` to `"gemini-4-hydrogen-low"` and include `last_err[:200]` in the fallback print in `tools/translator/engine.py`. Verify, commit & push, and run Ch.34 translation.

**Blocked by:** 0020
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Update `DEFAULT_AGY_FALLBACK_MODEL` to `"gemini-4-hydrogen-low"` + log fallback reason in `tools/translator/engine.py` (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `DEFAULT_AGY_FALLBACK_MODEL == "gemini-4-hydrogen-low"` (present in `agy models`)
- [x] Fallback log prints a concise snippet of `last_err` from the primary model
- [x] Committed, pushed, and knowledge `.md` updated

## Resolution / Notes

- **Problem Encountered:** `agy` CLI rejected fallback model `gemini-3.8-flash` (`model gemini-3.8-flash is not recognized`), failing Chapter 34 translation when `gemini-4-neon-low` exited 1.
- **Solution:** Updated `DEFAULT_AGY_FALLBACK_MODEL` to `"gemini-4-hydrogen-low"` and logged `last_err[:200]` on fallback in `tools/translator/engine.py`.
- **Evidence:** `agy models` confirmed `gemini-4-hydrogen-low` is available; `python -c "from tools.translator.engine import DEFAULT_AGY_FALLBACK_MODEL; assert DEFAULT_AGY_FALLBACK_MODEL == 'gemini-4-hydrogen-low'"` passed.
