# 0003: Defer GAS Completion Status Until Gemini Translate Finishes

- **Status:** `ready-for-agent`
- **Blocked by:** None

## Goal
Ensure the Google Apps Script (`เสร็จแล้ว`) completion status is only sent **after** `gemini_translate` finishes whenever `doc_url` is provided, so the UI reflects true end-to-end completion (OCR + Translation).

## Scope & Objective
1. Add `--defer-gas-notify` and `--send-deferred-notify <json_path>` flags to `tools/gdrive_ocr_job.py` to defer and replay `notify_gas_ocr_completed()` without duplicating GAS logic.
2. Update `.github/workflows/gdrive_ocr.yml` to pass `--defer-gas-notify` when `doc_url != ''` and invoke `--send-deferred-notify` immediately after the `Auto-Translate OCR .TXT via Gemini API` step completes.
3. Update `docs/SUMMARY_2026_12_02_GEMINI_TRANSLATOR.md` and Ticket `0003` `Resolution / Notes`.

## Task Slices & Micro-Commit Checklist
- [ ] **Slice 1:** Add `--defer-gas-notify` & `--send-deferred-notify` to `tools/gdrive_ocr_job.py` — `Verify -> /scrutinize -> ship -> commit`
- [ ] **Slice 2:** Wire deferred GAS notification after `gemini_translate` in `.github/workflows/gdrive_ocr.yml` — `Verify -> /scrutinize -> ship -> commit`
- [ ] **Slice 3:** Update `docs/SUMMARY_2026_12_02_GEMINI_TRANSLATOR.md` & Ticket `0003` `Resolution / Notes` (Step 6 Knowledge Capture) — `Verify -> /scrutinize -> ship -> commit`

## Acceptance Criteria
- When `--defer-gas-notify` is passed, `gdrive_ocr_job.py` writes `ocr_output/gas_notify_payload.json` and skips immediate GAS notification.
- When `--send-deferred-notify <path>` is passed, `gdrive_ocr_job.py` loads the JSON payload and calls `notify_gas_ocr_completed(**payload)` then exits 0.
- In `gdrive_ocr.yml`, GAS is notified immediately if `doc_url == ''`, and only after `gemini_translate` finishes if `doc_url != ''`.

## Resolution / Notes
*(To be populated upon completion)*
