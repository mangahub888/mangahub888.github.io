# 0007: Add Gemini CLI Provider & Workspace Memory Sync to Translator

**Goal:** Enable zero-cost local translation using Gemini CLI (Google AI Pro OAuth quota) wired directly to per-title `workspace/<slug>/` memory and optional Google Docs Tab 1 sync.
**Scope & Objective:** Add `--provider gemini-cli` to `tools/translator/engine.py` and `--workspace <slug>` to `tools/translator/cli.py` so chapters can be translated using the unified rules and per-title `glossary.md` / `memory.md` without paying for Gemini API credits.
**Blocked by:** 0006
**Status:** ready-for-agent

## Task Slices & Micro-Commit Checklist

- [ ] Slice 1: Add `provider="gemini-cli"` backend to `tools/translator/engine.py` invoking `gemini -p` via subprocess with clear error handling (Verify -> `/scrutinize` -> `ship` -> commit)
- [ ] Slice 2: Add `--workspace <slug>` and `--provider` flags to `tools/translator/cli.py` to read/update `workspace/<slug>/glossary.md` and `memory.md` (with optional Google Docs Tab 1 sync) (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [ ] `TranslationEngine(provider="gemini-cli")` invokes `gemini` CLI cleanly and returns translated output (unit-tested with mock subprocess)
- [ ] `python -m tools.translator.cli --workspace jobless-player-slays-gods --provider gemini-cli --input <raw.txt> --chapter-num <N>` reads `meta.json`, `glossary.md`, `memory.md`, writes `chapters/ch_<N>_th.txt`, and appends new characters/terms & memory summary
- [ ] Existing `--provider api` path remains backward-compatible
- [ ] Every task slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

{Populated upon completion}
