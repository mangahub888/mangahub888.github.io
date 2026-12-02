# Summary: Gemini API Auto-Translation Pipeline (2026-12-02)

## 1. Problem Encountered
- เดิมการแปลการ์ตูน/นิยายต้องสั่งด้วยตนเองในแชตผ่าน **Prompt 2 Tempt** (ต้องตอบคำถาม 4 ข้อทุกรอบ, เสี่ยง context หลุดเมื่อแปลต่อเนื่องหลายตอน, และต้องคอยคัดลอก/อัปเดต Glossary เอง)
- ต้องการย้ายมาเป็นระบบอัตโนมัติบน **GitHub Actions (`workflow_dispatch`)** ภายใน `mangahub888.github.io` โดย:
  - ใช้กฎการแปล (Rules + Mode A/B) และ Google Docs Glossary (Tab 1) เหมือนเดิม
  - **ไม่เขียนคำแปลลง Google Docs** แต่บันทึกและอัปโหลดเป็นไฟล์ `<chapter_num>(ชั่วคราว ห้ามใช้ลงคำ).txt` ลงในโฟลเดอร์ Google Drive ต้นทาง
  - คงบริบทต่อเนื่องข้ามตอนและข้ามรอบการรัน GitHub Actions ด้วย **Rolling Context**

---

## 2. Solution / How It Was Fixed
สร้างแพ็กเกจ `tools/translator/` และ GitHub Actions workflow `.github/workflows/gemini_translate.yml` ใน `mangahub888.github.io`:

| Component | Path | Responsibility |
| --- | --- | --- |
| Rules Engine | `tools/translator/rules.py` | ฝัง System Instruction ครบทุกกฎจาก Prompt 2 Tempt (Mode A `modern` / Mode B `wuxia` ห้ามคำลิเก, กฎ `[#n]` คู่ทุกบรรทัด, จัดการ OCR เศษซ้ำ, `【】` → `[]`, รูปแบบผลลัพธ์ 3 ส่วน) |
| Google Docs & Drive Client | `tools/translator/gdocs_client.py` | Headless Auth 2 ชั้นเดียวกับ `gdrive_ocr_job.py` (`GOOGLE_ACCESS_TOKEN` + `GDRIVE_SERVICE_ACCOUNT_KEY` + local OAuth2 fallback) อ่าน/เขียนเฉพาะ Tab 1 Glossary (`includeTabsContent=True`), ดาวน์โหลด OCR `.txt` จาก Drive, อัปโหลด `<chapter_num>(ชั่วคราว ห้ามใช้ลงคำ).txt` กลับโฟลเดอร์ต้นทาง |
| Rolling Context Store | `tools/translator/context_store.py` | จัดเก็บและโหลด `summary`, `recent_tail` (15 บอลลูนล่าสุด), และ `last_chapter` แยกตามเรื่องใน `data/translator_state/<doc_id>.json` |
| Gemini Engine & CLI | `tools/translator/engine.py`, `tools/translator/cli.py` | รัน Gemini API (`google-genai`) รองรับ **กรณี ก** (สกัด Glossary จากแท็บอ้างอิงลง Tab 1 แล้วหยุด) และ **กรณี ข** (แปล + เซฟไฟล์ชั่วคราวลง Drive + ต่อท้ายคำศัพท์ใหม่จากส่วนที่ 2 ลง Tab 1 สถานะ `รอยืนยัน` + อัปเดต Rolling Context) |
| GitHub Actions Workflow | `.github/workflows/gemini_translate.yml` | รับ `workflow_dispatch` จาก GitHub Pages/GAS, รัน `python -m tools.translator.cli`, ออโต้ commit `data/translator_state/` กลับ repo, และแนบไฟล์แปลเป็น GitHub Artifact |
| OCR Auto-Chain | `.github/workflows/gdrive_ocr.yml` | รัน `tools.translator.cli` อัตโนมัติทันทีหลัง OCR เสร็จ (เฉพาะเมื่อมี `doc_url`, `continue-on-error: true`, ไม่ต้องแก้หน้า UI) พร้อม `git pull --rebase --autostash` ก่อน push `data/translator_state/` |

### Hardening Fixes (Ticket `0001`)
1. **Problem:** Case ก เรียก `insertTable` สร้างตารางซ้ำหาก Tab 1 มีหัวตารางอยู่แล้ว (`has_table == True`, `len(entries) == 0`)
   - **Fix:** `write_glossary_table` ตรวจ `glossary.has_table` ก่อน ถ้ามีอยู่แล้วให้ใช้ `append_glossary_rows(..., force_pending=False)` เติมลงตารางเดิมโดยคงสถานะ `ล็อกแล้ว`/`รอยืนยัน`
2. **Problem:** `GOOGLE_ACCESS_TOKEN` จาก GAS อาจมีเฉพาะสิทธิ์ `drive` ไม่มีสิทธิ์ `documents` ทำให้ Docs API ติด 401/403
   - **Fix:** เพิ่ม `_fallback_docs_to_service_account()` ใน `GoogleWorkspaceClient.fetch_document_tabs()` สลับไปใช้ `GDRIVE_SERVICE_ACCOUNT_KEY` อัตโนมัติ (โหลดผ่าน `_load_service_account_credentials` โดยตรงไม่ติด env var เดิม)
3. **Problem:** `git pull --rebase` ใน `gdrive_ocr.yml` อาจติด conflict หากมีไฟล์ tracked ถูกแก้ระหว่าง OCR
   - **Fix:** เปลี่ยนเป็น `git pull --rebase --autostash`

### Auto-Create Glossary Tab (Ticket `0002`)
- **Problem:** กรณีเอกสารอ้างอิงที่ Tab 1 ไม่ว่างและไม่ใช่ Glossary (เช่น เป็นเนื้อหาตอนอ้างอิงเลย) ระบบเดิมจะอ่านไม่เจอตารางแล้วพยายามเขียนทับลง Tab 1
- **Fix:** เพิ่ม `_is_glossary_tab()` และ `create_glossary_tab_first()` ใน `tools/translator/gdocs_client.py` — หาก Tab 1 มีข้อความและไม่ใช่ Glossary จะเรียก Google Docs API `addDocumentTab` (`title: "Glossary"`, `index: 0`) เพื่อสร้างแท็บ `Glossary` ไว้เป็น Tab 1 อัตโนมัติ (เลื่อน Tab 1 เดิมไปเป็น Tab 2 โดยไม่ลบข้อมูล) แล้วเข้าสู่ Case ก ทันที

### Deferred GAS Completion Status (Ticket `0003`)
- **Problem:** `gdrive_ocr_job.py` ยิง `notify_gas_ocr_completed()` แจ้ง `'เสร็จแล้ว'` ทันทีหลัง OCR จบ ทำให้หน้า UI ขึ้นเสร็จก่อนที่ `gemini_translate` จะแปลเสร็จ
- **Fix:** เพิ่ม `--defer-gas-notify` และ `--send-deferred-notify` ใน `tools/gdrive_ocr_job.py` และอัปเดต `.github/workflows/gdrive_ocr.yml` ให้เลื่อนการแจ้ง `'เสร็จแล้ว'` ไปยิง **หลังจาก** step `Auto-Translate OCR .TXT via Gemini API` รันเสร็จสมบูรณ์เท่านั้น (เมื่อมี `doc_url`)

### Enable Google Docs API & Scope in GAS via clasp (Ticket `0004`)
- **Problem:** Run `46853962836` Step 7 ติด `HttpError 403 SERVICE_DISABLED` (`docs.googleapis.com` ยังไม่ได้เปิดใน default Apps Script GCP project `990271245424` และ `backend/appsscript.json` ยังไม่มี scope `documents`)
- **Fix:** เพิ่ม `enabledAdvancedServices` (`docs` v1) และ `https://www.googleapis.com/auth/documents` ใน `backend/appsscript.json` แล้วรัน `clasp push --force`
- **Note:** หลังเพิ่ม scope ใหม่ ต้องกด re-authorize ใน Apps Script Editor 1 ครั้งเพื่อให้ `ScriptApp.getOAuthToken()` มีสิทธิ์ `documents`

### Caveats / Setup Checklist
1. เพิ่ม Secret **`GEMINI_API_KEY`** ใน GitHub Repo → Settings → Secrets and variables → Actions → **Secrets**
2. (ตัวเลือก) เพิ่ม Variable **`GEMINI_MODEL`** ในแท็บ **Variables** หากต้องการเปลี่ยนโมเดลเริ่มต้น (ค่าเริ่มต้น: `gemini-2.5-pro`)
3. สิทธิ์ Google Docs/Drive ใช้ `GOOGLE_ACCESS_TOKEN` (จาก GAS) หรือ `GDRIVE_SERVICE_ACCOUNT_KEY` ที่มีอยู่เดิมได้ทันที (ตรวจสอบว่า Service Account / บัญชี OAuth มีสิทธิ์ Editor บน Google Doc อ้างอิงเพื่ออัปเดต Tab 1 Glossary)

---

## 3. Data / Evidence Used to Solve It
- **Existing Repo Auth & Workflow Pattern:**
  - `.github/workflows/gdrive_ocr.yml` — รูปแบบ `workflow_dispatch`, `GOOGLE_ACCESS_TOKEN`, `GDRIVE_SERVICE_ACCOUNT_KEY`, `permissions: contents: write`
  - `tools/gdrive_ocr_job.py` (L760–L797) — ฟังก์ชัน `get_drive_service()` สำหรับ OAuth Bearer Token + Service Account JSON
- **Verification Run:**
  - ทดสอบโมดูล Python (`normalize_mode`, `build_translation_system_instruction`, `extract_doc_id`, `extract_folder_id`, `build_output_filename('158') == '158(ชั่วคราว ห้ามใช้ลงคำ).txt'`, `extract_recent_tail`, `parse_part2_new_terms`) → ผลลัพธ์ `ALL VERIFICATION CHECKS PASSED`

---

## Update (2026-12-02 — Ticket 0005): Removed from GitHub Actions Workflows

1. **Problem Encountered:**
   - Run `46858076737` failed with `429 RESOURCE_EXHAUSTED` (`limit: 0` on Free Tier for `gemini-4-neon`; Google AI Pro email subscription does not grant Gemini Developer API billing quota).
   - Run `46869045896` (CLI dispatch without `GOOGLE_ACCESS_TOKEN`) failed with `ModuleNotFoundError: No module named 'google_auth_oauthlib'` because `GDRIVE_SERVICE_ACCOUNT_KEY` secret is unset.
   - Run `46872301416` (GAS dispatch with `GEMINI_MODEL=gemini-3.8-flash`) passed OAuth & Glossary loading but failed with `503 UNAVAILABLE` (`This model is currently experiencing high demand`).
   - Because `--defer-gas-notify` deferred GAS completion until after translation, any translation failure left the queue row stuck in `กำลังทำ`.
2. **Solution / How It Was Fixed:**
   - Removed Gemini auto-translate, `--defer-gas-notify`, deferred GAS notify, and rolling-context commit steps from `.github/workflows/gdrive_ocr.yml` so OCR notifies GAS directly upon completion.
   - Deleted `.github/workflows/gemini_translate.yml`.
   - Kept `tools/translator/` intact in the repository for future re-enablement if paid API billing is added.
3. **Data / Evidence Used to Solve It:**
   - GitHub Actions runs `46858076737`, `46869045896`, `46872301416` (`gh run view --log-failed`).
   - `gh variable list` (`GEMINI_MODEL=gemini-3.8-flash`).
   - Verified zero remaining references via `Select-String -Path .github/workflows/* -Pattern "translator|gemini_translate|GEMINI_API_KEY|defer-gas-notify"`.

---

## Update (2026-12-02 — Tickets 0006 & 0007): Ephemeral Session + Gemini CLI Provider

1. **Problem Encountered:**
   - Gemini Developer API (`GEMINI_API_KEY`) does not include Google AI Pro subscription quota, while storing per-title `.md` memory files permanently in git would bloat the repository.
2. **Solution / How It Was Fixed:**
   - Added unified shared rules in `workspace/rules/translation-rule.md` and `workspace/rules/workflow-rule.md` (Ticket 0006).
   - Switched to Ephemeral Session Pattern (`workspace/_session/` in `.gitignore`) backed by the dedicated Memory Drive Folder `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ` (Ticket 0007 Slice 1).
   - Added `provider="gemini-cli"` to `tools/translator/engine.py` to invoke `gemini -p` via stdin subprocess using personal Google AI Pro OAuth quota at zero API cost (Ticket 0007 Slice 2).
   - Added `tools/translator/session.py` (`pull_session`, `append_chapter_memory`, `push_and_clean_session`) and wired `--provider`, `--session-slug`, and `--memory-folder-id` into `tools/translator/cli.py` (Ticket 0007 Slice 3).
3. **Data / Evidence Used to Solve It:**
   - Dedicated Memory Drive Folder ID: `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`.
   - Unit tests passed for `GeminiTranslatorEngine(provider="gemini-cli")` and `session.py` (`append_chapter_memory` + `push_and_clean_session` cleanup); `python -m tools.translator.cli --help` verified.

---

## Update (2026-12-02 — Ticket 0008): Switched CLI Provider from `gemini-cli` to `antigravity` (`agy`)

1. **Problem Encountered:**
   - `@google/gemini-cli` failed on personal Google accounts with `IneligibleTierError: This client is no longer supported for Gemini Code Assist for individuals. To continue using Gemini, please migrate to the Antigravity suite of products: https://antigravity.google`.
   - In `agy.exe`, `--print` requires an attached prompt argument (`--print=<prompt>`) and does not read from stdin; placing `--print` before `--output-format` caused `--print` to consume `--output-format`.
2. **Solution / How It Was Fixed:**
   - Replaced `gemini-cli` with `antigravity` (alias `agy`, default model `gemini-4-neon-medium`) in `tools/translator/engine.py` and `tools/translator/cli.py`, invoking `[agy_bin, "--output-format", "text", "--disable-slash-commands", "--model", self.model, f"--print={full_prompt}"]`.
3. **Data / Evidence Used to Solve It:**
   - `agy models` listed `gemini-4-neon-low`, `gemini-4-neon-medium`, `gemini-4-neon-high`, `gemini-4-neon-xhigh`.
   - Live smoke test with `GeminiTranslatorEngine(provider="antigravity", model="gemini-4-neon-low")` passed (`exit code 0`, `assert "ถึงแล้ว" in out`).

---

## Update (2026-12-02 — Ticket 0009): Default `gemini-4-neon-low` + Fallback `gemini-3.8-flash`

1. **Problem Encountered:** Default Antigravity model was `gemini-4-neon-medium` with no fallback on transient CLI/model failure.
2. **Solution / How It Was Fixed:** Set `DEFAULT_AGY_MODEL = "gemini-4-neon-low"` and added automatic fallback to `DEFAULT_AGY_FALLBACK_MODEL = "gemini-3.8-flash"` in `tools/translator/engine.py`.
3. **Data / Evidence Used to Solve It:** Unit test verified default model (`gemini-4-neon-low`) and automatic fallback retry to `gemini-3.8-flash` on non-zero exit.

---

## Update (2026-12-02 — Ticket 0010): Temp-File Handoff & First Full End-to-End Antigravity Translation

1. **Problem Encountered:**
   - Full chapter prompts (>32KB with 69 locked glossary terms) hit Windows `CreateProcess` limit: `FileNotFoundError: [WinError 206] The filename or extension is too long`.
   - Windows `cp874` console encoding threw `UnicodeEncodeError` on emoji stdout unless `PYTHONUTF8=1` / `PYTHONIOENCODING=utf-8` is set.
2. **Solution / How It Was Fixed:**
   - Updated `GeminiTranslatorEngine._generate_via_antigravity` (`tools/translator/engine.py`) to write prompts >12,000 chars to a temp UTF-8 file and instruct `agy --print` to read it, cleaning up the temp file in `finally:`.
   - Added `credentials.json` and `token.json` to `.gitignore`.
3. **Data / Evidence Used to Solve It:**
   - End-to-end run on `manga-82` (Chapter 9, `gemini-4-neon-low`) succeeded (`exit code 0`): uploaded `9(ชั่วคราว ห้ามใช้ลงคำ).txt` (`id=1cBSXs1eCth7V3NI7ufYmC9PSleVQeIUw`), appended 11 new pending terms to Tab 1 Glossary, pushed `memory.md` to Memory Drive folder `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`, and cleaned `workspace/_session/manga-82`.

---

## Update (2026-12-02 — Ticket 0011): Enforced Thousand-Separator Commas (Rule #9)

1. **Problem Encountered:** Chapter 9 output formatted 4-digit status window numbers without commas (`4000`, `2400`, `2000`).
2. **Solution / How It Was Fixed:** Updated Rule #9 in `tools/translator/rules.py` and `workspace/rules/translation-rule.md` to require thousand-separator commas for all 4+ digit numbers including status windows.
3. **Data / Evidence Used to Solve It:** Observed in `translated_output/9(ชั่วคราว ห้ามใช้ลงคำ).txt` (`[#92]`, `[#97]`).

---

## Update (2026-12-02 — Ticket 0012): Auto-Detect Style Mode from Latest 10 Chapters

1. **Problem Encountered:** `--mode` defaulted to `"modern"` instead of scanning prior reference chapters to confirm `modern` vs `wuxia`.
2. **Solution / How It Was Fixed:** Added `detect_style_mode` in `tools/translator/rules.py` (scanning up to the latest 10 reference tabs + locked Glossary), wired `mode="auto"` and 10-chapter reference window in `tools/translator/engine.py`, and set `--mode` default to `"auto"` in `tools/translator/cli.py`.
3. **Data / Evidence Used to Solve It:** Unit tests verified `wuxia` (10-chapter cap) and `modern` auto-detection.

---

## Update (2026-12-02 — Ticket 0013): Glossary-Aware Rolling Memory & Character Politeness Matrix

1. **Problem Encountered:** `update_rolling_summary` did not receive locked Glossary terms (causing "ยังไม่ปรากฏชื่อ") and did not explicitly structure character-to-character politeness levels in `memory.md`.
2. **Solution / How It Was Fixed:** Passed `glossary=glossary` into `update_rolling_summary` (`tools/translator/engine.py` + `tools/translator/cli.py`) and structured the output into 3 sections including `ระดับความสุภาพและสรรพนามระหว่างตัวละคร`.
3. **Data / Evidence Used to Solve It:** Live run on `manga-82` Ch.9 generated structured politeness pairs and uploaded `memory.md` to Drive `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ/manga-82/`.

---

## Update (2026-12-02 — Ticket 0014): Thai Dialogue Flavor Guide & Per-Title `characters.md`

1. **Problem Encountered:** Needed shared guidelines to avoid translationese and a permanent per-title `characters.md` so character voice/politeness profiles don't get truncated out of rolling `memory.md`.
2. **Solution / How It Was Fixed:** Created `workspace/rules/dialogue-flavor.md`, injected flavor guidelines into `tools/translator/rules.py`, added `characters.md` to `SESSION_FILES` (`tools/translator/session.py`), and wired `characters_profile` into `engine.py` & `cli.py`.
3. **Data / Evidence Used to Solve It:** Unit checks verified `Dialogue Flavor` injection, `characters.md` in `SESSION_FILES`, and `translate_chapter(..., characters_profile=...)`.

---

## Update (2026-12-02 — Ticket 0015): Auto-Update `characters.md` with Explicit Gender & Ending Particles

1. **Problem Encountered:** Without explicit character gender tracking, Thai translations can mix up `ผม`/`เธอ` and `ครับ`/`ค่ะ` across chapters.
2. **Solution / How It Was Fixed:** Added `GeminiTranslatorEngine.update_characters_profile(...)` (`tools/translator/engine.py`) with a 5-column table (`ชื่อตัวละคร | เพศ (ชาย/หญิง/ไม่ระบุ) | สรรพนามแทนตัว | คำลงท้าย (ครับ/ค่ะ/ห้วน) | นิสัยการพูด & ความสัมพันธ์`) and wired automatic updates in `tools/translator/cli.py` (synced to Drive via `push_and_clean_session`).
3. **Data / Evidence Used to Solve It:** Unit test verified `update_characters_profile` prompt schema and CLI integration.

---

## Update (2026-12-02 — Ticket 0016): Locked `Mode.md` (>=5 Ref Chapters) & Chained `gdrive_ocr.yml` -> Translate -> GAS Notify

1. **Problem Encountered:** Style mode was re-detected every run, and `gdrive_ocr.yml` needed to chain into translation and report GAS completion only after translation finishes.
2. **Solution / How It Was Fixed:** Added `Mode.md` to `SESSION_FILES` (`read_locked_mode`/`write_locked_mode`) in `tools/translator/session.py` + `cli.py`, and re-chained `.github/workflows/gdrive_ocr.yml` (`--defer-gas-notify` -> `tools.translator.cli --mode auto --session-slug ...` with `::add-mask::` -> `Notify GAS Completion After Translate`).
3. **Data / Evidence Used to Solve It:** Unit tests passed for `Mode.md` read/write; `yaml.safe_load` validated `.github/workflows/gdrive_ocr.yml`.
