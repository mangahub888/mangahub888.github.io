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
