# 0071 — Translator Batching, Deterministic QA Gate, Pass 2 Polish, and Per-Pass Temperature

- **Status:** `done`
- **Owner:** `@worker-translator`
- **Created:** 2026-12-31
- **Branch:** `swarm-worker-translator-50cd8e09`
- **Goal:** Upgrade `tools/translator/engine.py` and `tools/translator/cli.py` for stable, high-quality manga translation across 5 locked requirements.
- **Scope & Objective:** Upgrade `tools/translator/engine.py` and `tools/translator/cli.py` for stable, high-quality manga translation across 5 locked requirements (ref-tab slicing, adaptive batching with rolling tail, deterministic QA gate with per-batch retry, optional Pass 2 whole-chapter polish with ID-loss fallback, and per-pass temperature control for API provider only).
- **Blocked by:** None

## Task Slices & Micro-Commit Checklist

- [x] Fix `reference_tabs` prompt bloat bug in `engine.py` `translate_chapter()` (`max_ref_chapters: int = 10`, iterate `recent_ref_tabs.items()`).
- [x] Add adaptive batching (`batch_size: int = 80`, `tail_size: int = 12`) with `parse_source_balloons()`, intra-chapter `recent_tail` injection via `extract_recent_tail()`, and 3-part merging (`_merge_batch_outputs()`), plus `--batch-size` CLI flag.
- [x] Add deterministic QA gate (`validate_batch_translation()`, `BatchQAResult`) checking missing `[#n]` IDs, CJK leaks (exempting preserved Glossary terms), and locked Glossary mismatches, plus per-batch retry (`batch_max_retries: int = 2`) and concise Part 3 QA warning append.
- [x] Add optional Pass 2 whole-chapter polish (`passes: int = 1` in `engine.py`, `--passes {1,2}` in `cli.py`) with automatic fallback to Pass 1 if any `[#n]` ID is dropped.
- [x] Add per-pass temperature control (`translate_temperature: float = 0.2`, `polish_temperature: float = 0.4` in `engine.py`, `--translate-temp` and `--polish-temp` in `cli.py`), API provider only; no `--temperature` flag passed to `agy` CLI.
- [x] Add unit and regression tests in `tests/test_translator_batching_qa.py`.

## Acceptance Criteria

- `translate_chapter()` only injects the latest `max_ref_chapters` reference tabs.
- Chapters with `<= batch_size` balloons or no `[#id]` blocks remain a single one-shot call.
- Chapters with `> batch_size` balloons split sequentially, inject the previous batch's last `tail_size` translated pairs, and merge cleanly into standard 3-part output.
- `validate_batch_translation()` detects missing IDs, CJK leaks, and locked Glossary mismatches; missing IDs trigger retry of only that batch up to `batch_max_retries`; remaining warnings append concisely to Part 3.
- Pass 2 polish runs at `polish_temperature` when `passes == 2` and falls back to Pass 1 if any `[#n]` ID is dropped.
- `provider="antigravity"` never receives `--temperature`; extraction methods retain `0.1` and `0.0`.
- All new and existing translator/gdocs/glossary tests pass without live external calls.

## Resolution / Notes

- `test_translator_batching_qa.py`: `27/27 OK`
- `test_translator_glossary_wiring.py`: `6/6 OK`
- `test_gdocs*.py`: `27/27 OK`
- `test_glossary*.py`: `40/40 OK`
- `python -m tools.translator.cli --help`: exit `0` (shows `--batch-size`, `--passes`, `--translate-temp`, `--polish-temp`)
- Independent verification: `@advisor` `[verdict: ship]` + `@interrogator` `[interrogate: clean]` (Round 2 surgical fix verified).
- Pre-existing on base (untouched forbidden file `tools/translator/rules.py`): `test_translator_rules.py` has 1 failure (`'แฮะ' not found in mode_b`).
