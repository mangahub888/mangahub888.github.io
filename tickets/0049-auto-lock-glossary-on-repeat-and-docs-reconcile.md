# Ticket 0049: Auto-Lock Glossary on 2x Repeat & Reconcile with Latest 10 Reviewed Docs Chapters

- **Status:** Done
- **Created:** 2026-12-19
- **Owner:** @coordinator
- **Blocked by:** none
- **Goal:** Auto-promote `รอยืนยัน` glossary terms to `ล็อกแล้ว` when seen `>= 2` times (prioritizing translated chapters in Google Docs + current chapter Part 1/Part 2), and auto-update + lock any non-deprecated glossary term whose Thai translation in the latest 10 human-reviewed Google Docs reference tabs differs from Tab 1 Glossary, syncing both Google Docs Tab 1 and `glossary.md`.
- **Scope & Objective:**
  - Add pure domain module `tools/translator/glossary_reconciler.py` + `tests/test_glossary_reconciler.py`.
  - Add in-place Google Docs Tab 1 cell updater `update_glossary_rows()` to `tools/translator/gdocs_client.py` + `tests/test_gdocs_glossary_update.py`.
  - Add targeted mismatch extractor `extract_reviewed_thai_terms()` to `tools/translator/engine.py`, wire reconcile -> update Docs -> append -> refresh -> `sync_glossary_md()` in `tools/translator/cli.py`, and update `workspace/rules/translation-rule.md` + `workspace/rules/workflow-rule.md`.

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Pure Glossary Reconciler (`tools/translator/glossary_reconciler.py`, `tests/test_glossary_reconciler.py`) — 2x repeat auto-lock, 10-chapter Docs conflict detection, `เลิกใช้` immunity, idempotency.
- [x] **Slice 2:** Google Docs Tab 1 In-Place Updater (`tools/translator/gdocs_client.py`, `tests/test_gdocs_glossary_update.py`) — `row_index` on `GlossaryEntry` + reverse-index safe `update_glossary_rows()`.
- [x] **Slice 3:** Engine Resolver, CLI Wiring & Rules Docs (`tools/translator/engine.py`, `tools/translator/cli.py`, `workspace/rules/translation-rule.md`, `workspace/rules/workflow-rule.md`, `tests/test_translator_glossary_wiring.py`).
- [x] **Slice 4:** Full unit tests + replay verification on `workspace/_session/manga-10/glossary.md` + `@verifier` `scrutinize` (`ship`) + commit.

## Acceptance Criteria
1. [x] `รอยืนยัน` term appearing `>= 2` times across latest 10 Docs reference tabs and/or current chapter (Part 1 `source`+`thai` or Part 2) without conflict is promoted to `ล็อกแล้ว` in Google Docs Tab 1 and `glossary.md`.
2. [x] Non-deprecated glossary term (`รอยืนยัน` or `ล็อกแล้ว`) whose `source` appears in the latest 10 Docs reference tabs with a different human-reviewed Thai translation is updated to that latest Thai translation and set to `ล็อกแล้ว` in Google Docs Tab 1 and `glossary.md`.
3. [x] `เลิกใช้` terms are never modified or promoted.
4. [x] Reconciliation is idempotent (re-running on already-reconciled state emits 0 updates) and triggers 0 LLM calls when no conflict exists.
5. [x] `python -m unittest discover -s tests -p "test_*.py" -v` exits `0`.

## Resolution / Notes
- **Solution:** Implemented `tools/translator/glossary_reconciler.py` (`reconcile_glossary`, `parse_paired_balloons`, `split_variants`, `GlossaryRowUpdate`, `TermConflict`, `ReconcileResult`), added `row_index` + reverse-index safe `update_glossary_rows()` in `tools/translator/gdocs_client.py`, added `extract_reviewed_thai_terms()` in `tools/translator/engine.py` (invoked only when mismatches exist in the latest 10 Docs tabs), wired the reconcile-update-append-refresh-sync flow in `tools/translator/cli.py`, and documented the rule in `workspace/rules/translation-rule.md` and `workspace/rules/workflow-rule.md`.
- **Verification Evidence:**
  - `python -m py_compile tools/translator/glossary_reconciler.py tools/translator/gdocs_client.py tools/translator/engine.py tools/translator/cli.py` -> Exit `0`
  - `python -m unittest discover -s tests -p "test_*.py" -v` -> Exit `0` (`Ran 31 tests in 0.509s ... OK`, including live replay against `workspace/_session/manga-10/glossary.md`)
  - `@verifier` `/scrutinize` review -> `verdict: ship`
