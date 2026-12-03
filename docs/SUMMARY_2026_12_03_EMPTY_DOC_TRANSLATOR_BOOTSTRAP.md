# Summary: Support Brand-New Empty Google Docs in Translator CLI (Ticket 0034)

- **Date:** 2026-12-03
- **Ticket:** [tickets/0034-translator-empty-doc-bootstrap.md](../tickets/0034-translator-empty-doc-bootstrap.md)
- **Files Changed:** `tools/translator/cli.py`, `tickets/0034-translator-empty-doc-bootstrap.md`

## 1. Problem Encountered
When `MangaHub-LocalTranslationWorker` attempted to translate a brand-new manga title (`The Illegitimate Son Became a Monster Summoner`, `mangaId: 103`) whose Google Doc had no Tab 1 Glossary table and no reference chapter tabs yet:
1. `tools/translator/cli.py` entered Case ก (`glossary.is_bootstrap_needed == True`), saw `not ref_tabs`, printed `❌ แท็บแรกยังไม่มี Glossary และไม่สามารถอ่านตอนอ้างอิงจากแท็บอื่นได้`, and exited with code `2`.
2. Even if it had continued to translate, calling `gws.append_glossary_rows(doc_id, new_terms)` when `not glossary.has_table` would return `0` without creating a Glossary table in Tab 1.
3. Additionally, Ch.1–8 of `mangaId: 103` had finished OCR before `doc_url` was configured, leaving their `ocrstatus` at `เสร็จแล้ว` instead of `รอแปล`.

## 2. Solution / How It Was Fixed
1. **Empty-Doc Fallthrough (`tools/translator/cli.py`)**:
   - When `glossary.is_bootstrap_needed` and `not ref_tabs`, log `ℹ️ แท็บแรกยังไม่มี Glossary และยังไม่มีตอนอ้างอิง (เรื่องใหม่) — เริ่มแปลด้วย Glossary ว่าง` and fall through to Case ข to translate directly with the empty `glossary` and `ref_tabs`.
   - Preserve existing Case ก bootstrap behavior when `ref_tabs` is non-empty.
2. **Automatic Tab 1 Glossary Table Creation (`tools/translator/cli.py`)**:
   - After translation, when `new_terms` is non-empty and `not glossary.has_table`, call `gws.write_glossary_table(doc_id, new_terms)` to create the 5-column Glossary table in Tab 1 automatically; otherwise call `gws.append_glossary_rows(doc_id, new_terms)` as before.
   - Refresh `glossary = gws.read_glossary(doc_id)` immediately so subsequent chapters in a batch see `glossary.has_table == True`.
3. **Re-queue & Worker Restart**:
   - Updated Ch.1–8 of `mangaId: 103` (`ocrstatus == "เสร็จแล้ว"`) to `รอแปล` via GAS `UPDATE_QUEUE_STEP` (`step="ocr"`, `status="รอแปล"`).
   - Restarted Windows Scheduled Task `MangaHub-LocalTranslationWorker` and verified `State: Running`.

## 3. Data / Evidence Used to Solve It
- **Compile & Import Verification:**
  - `python -m py_compile tools/translator/cli.py` -> exit code `0`
  - `python -c "import tools.translator.cli as c; print('OK', c.main)"` -> `OK <function main ...>`
- **GAS Re-queue Results (`mangaId: 103`, Ch.1–8 -> `รอแปล`):**
  - Ch.1 (`1796297635598`), Ch.2 (`1796298015809`), Ch.3 (`1796298415513`), Ch.4 (`1796298793049`), Ch.5 (`1796299193081`), Ch.6 (`1796299608956`), Ch.7 (`1796300008203`), Ch.8 (`1796300425088`) -> all returned `success`.
- **Dry-Run & Scheduled Task Verification:**
  - `Get-ScheduledTask -TaskName "MangaHub-LocalTranslationWorker"` -> `State: Running`
  - `python -u -m tools.translator.local_worker --dry-run --once` -> `Found 11 item(s)` (`Ch.1`–`Ch.11` of `The Illegitimate Son Became a Monster Summoner`, `slug=manga-103`).
