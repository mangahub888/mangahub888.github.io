# 0008: Replace gemini-cli Provider with Antigravity (agy) CLI Provider

**Goal:** Switch the zero-cost local CLI translation provider from deprecated `@google/gemini-cli` to `antigravity` (`agy` CLI), enabling `gemini-4-neon-*` models via the user's Google AI Pro account.
**Scope & Objective:** Update `tools/translator/engine.py` and `tools/translator/cli.py` so `--provider antigravity` (default model `gemini-4-neon-medium`) invokes `agy --print --output-format text --disable-slash-commands --model <model>` via stdin subprocess.
**Blocked by:** 0007
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Replace `gemini-cli` with `antigravity` (`agy`) in `tools/translator/engine.py` and `tools/translator/cli.py`, verify with unit test + live `agy --print` smoke test (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `GeminiTranslatorEngine(provider="antigravity")` defaults to `gemini-4-neon-medium` and invokes `agy --output-format text --disable-slash-commands --model <model> --print=<prompt>`
- [x] `python -m tools.translator.cli --help` shows `--provider {api,antigravity}`
- [x] Unit test and live `agy --print` smoke test pass
- [x] Ticket slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** `@google/gemini-cli` returned `IneligibleTierError: UNSUPPORTED_CLIENT` for personal accounts, directing users to migrate to Antigravity (`agy`). Additionally, `agy --print` requires `--print=<prompt>` (not stdin) and must be placed after `--output-format text`.
- **Solution:** Replaced `gemini-cli` with `antigravity` (alias `agy`) in `tools/translator/engine.py` (default model `gemini-4-neon-medium`) and `tools/translator/cli.py` (`--provider {api,antigravity}`).
- **Evidence:** `agy models` confirmed `gemini-4-neon-low/medium/high/xhigh`; live smoke test `GeminiTranslatorEngine(provider="antigravity", model="gemini-4-neon-low")._generate(...)` passed `assert "ถึงแล้ว" in out` with exit code 0.
