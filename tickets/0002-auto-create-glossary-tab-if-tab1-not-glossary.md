# 0002: Auto-Create Glossary Tab at Index 0 When Tab 1 Is Not Glossary

- **Status:** `done`
- **Blocked by:** None

## Goal
When Tab 1 of the reference Google Doc is non-empty and is NOT a Glossary (e.g., it contains a reference chapter instead of a Glossary table), automatically create a new `"Glossary"` tab at position 0 (Tab 1) via Google Docs API `addDocumentTab`, preserving the original Tab 1 as Tab 2 so Case ก can immediately extract terms from it.

## Scope & Objective
1. Detect when Tab 1 is non-empty and not a Glossary (no Glossary table, non-empty text, and title does not match Glossary/ศัพท์).
2. Call Google Docs API `batchUpdate` with `addDocumentTab` (`title: "Glossary"`, `index: 0`) so the new tab becomes Tab 1 without altering existing tabs.
3. Re-read Tab 1 so `read_glossary()` returns the fresh empty Glossary tab (triggering Case ก automatically).

## Task Slices & Micro-Commit Checklist
- [x] **Slice 1:** Implement non-Glossary Tab 1 detection + `addDocumentTab` at `index: 0` in `tools/translator/gdocs_client.py` — `Verify -> /scrutinize -> ship -> commit`
- [x] **Slice 2:** Update `docs/SUMMARY_2026_12_02_GEMINI_TRANSLATOR.md` & Ticket `0002` `Resolution / Notes` (Step 6 Knowledge Capture) — `Verify -> /scrutinize -> ship -> commit`

## Acceptance Criteria
- If Tab 1 has a Glossary table or is empty or titled Glossary/ศัพท์, no new tab is created.
- If Tab 1 is non-empty and not a Glossary, `addDocumentTab` with `{"title": "Glossary", "index": 0}` is called, and `read_glossary()` returns `is_bootstrap_needed == True` for the new Tab 1.
- Unit verification passes before micro-commit.

## Resolution / Notes
- **Problem Encountered:** When Tab 1 of a reference Google Doc is non-empty and not a Glossary (e.g., it holds a reference chapter), Case ก would have inserted a Glossary table into the chapter tab.
- **Solution / How It Was Fixed:** Added `_is_glossary_tab()` and `create_glossary_tab_first()` in `tools/translator/gdocs_client.py` using Google Docs API `addDocumentTab` with `{"title": "Glossary", "index": 0}`, automatically creating a fresh `Glossary` tab at Tab 1 and shifting the original Tab 1 to Tab 2.
- **Data / Evidence Used:** Unit test verifying `addDocumentTab` request payload and `is_bootstrap_needed == True` (`TICKET 0002 SLICE 1 VERIFIED`).
