# TODO — Auto-OCR & Local Antigravity Translation Pipeline

> Last updated: 2026-12-02

## Next Up (Ticket `0017` — Ready to Implement)

### 1. Expand `extractstatus` (คอลัมน์ดึงคำ) to 4 Statuses
- Flow: `รอเริ่ม` → `กำลังดึง` → `รอแปล` → `เสร็จแล้ว`
- [ ] **Slice 1 (Cloud OCR):** Update `tools/gdrive_ocr_job.py` and `.github/workflows/gdrive_ocr.yml` so OCR sets `extractstatus = "รอแปล"` on GAS upon OCR completion (when `doc_url` is present), removing Cloud `GEMINI_API_KEY` dependency from `gdrive_ocr.yml`.
- [ ] **Slice 2 (Frontend UI):** Update `frontend/src/` status badges, colors, and dropdowns to support `กำลังดึง` and `รอแปล` in the `ดึงคำ` (`extractstatus`) column.

### 2. Local Boot Translation Worker (10-Minute Delay Between Chapters)
- [ ] **Slice 3 (`tools/translator/local_worker.py`):**
  - Poll GAS (`GET_DASHBOARD_DATA`) for queue items where `extractstatus == "รอแปล"` (with valid `folder_id` & `doc_url`).
  - Translate sequentially via `python -u -m tools.translator.cli --provider antigravity --mode auto --session-slug manga-<id>` (`gemini-4-neon-low` → fallback `gemini-3.8-flash`).
  - On success, notify GAS to update `extractstatus = "เสร็จแล้ว"`.
  - Wait **10 minutes (`600s` delay)** before starting the next chapter.
- [ ] **Windows Startup Installer (`tools/translator/install_worker_startup.ps1`):**
  - Register `local_worker.py` in Windows Task Scheduler (At Logon / At Startup) so the PC automatically comes online and picks up `รอแปล` items upon boot.
  - Support multi-machine setup (optional: set intermediate lock status before translating to avoid duplicate work across multiple PCs).

---

## Completed Today (2026-12-02)
- [x] Ticket `0005`–`0016`: Unified `workspace/rules/` (`translation-rule.md`, `workflow-rule.md`, `dialogue-flavor.md`), Ephemeral Session synced to Drive (`1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`), `antigravity` (`agy`) CLI provider (`gemini-4-neon-low` → fallback `gemini-3.8-flash`), temp-file handoff for large prompts, Rule #9 thousand-separator commas, 10-chapter `--mode auto` detection + locked `Mode.md` (`>=5` chapters), Glossary-aware `memory.md` with character politeness matrix, and auto-updated `characters.md` with explicit gender/pronouns/particles.
- [x] Batch translated all 18 pending (`รอเริ่ม`) chapters end-to-end (`18/18` succeeded).
