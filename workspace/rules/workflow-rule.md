# Unified Chapter Translation Workflow (Workflow กลางสำหรับการแปลทุกเรื่อง)

> Workflow นี้ใช้ร่วมกันทุกเรื่องทั้งเวลาแปลผ่าน **Antigravity Chat** และเวลาแปลผ่าน **Local CLI (`tools/translator/cli.py --workspace <slug> --provider gemini-cli`)** เพื่อให้ทุกครั้งที่แปลมีการจดจำตัวละคร ศัพท์เฉพาะ และบริบทเนื้อเรื่องลงในคลังประจำโฟลเดอร์ของเรื่องนั้นอย่างสม่ำเสมอ

## โครงสร้างโฟลเดอร์ต่อเรื่อง (`workspace/<manhua-slug>/`)
- `meta.json` — ข้อมูลประจำเรื่อง (`slug`, `title`, `mode`, `lang`, `doc_url`, `drive_folder_id`)
- `glossary.md` — คลังตัวละคร, ชื่อเฉพาะ, ท่า/สกิล, สรรพนาม (แบ่งสถานะ `ล็อกแล้ว`, `รอยืนยัน`, `เลิกใช้`)
- `memory.md` — ความจำเนื้อเรื่อง (Rolling Context) และความสัมพันธ์/สรรพนามล่าสุดของตัวละคร
- `chapters/` — เก็บผลแปลรายตอน (`ch_<N>_th.txt`)

---

## ขั้นตอนการทำงาน (ทุกครั้งที่แปลตอนใหม่)

1. **ระบุเรื่องและโหลด Config:**
   - อ่าน `workspace/<manhua-slug>/meta.json` เพื่อดึง `title`, `mode` (`modern`/`wuxia`), `doc_url`
2. **โหลดกฎกลาง + คลังประจำเรื่อง:**
   - อ่านกฎกลางจาก `workspace/rules/translation-rule.md`
   - อ่าน `workspace/<manhua-slug>/glossary.md` (บังคับใช้เฉพาะรายการ `ล็อกแล้ว`)
   - อ่าน `workspace/<manhua-slug>/memory.md` (บริบท 3–5 ตอนล่าสุด + คู่สรรพนามตัวละคร)
3. **แปลตอนใหม่:**
   - อ่านต้นฉบับ OCR (จากไฟล์ local หรือ Google Drive)
   - แปลตามกฎกลาง + โหมดสไตล์ + คลังประจำเรื่อง → บันทึกผลลง `workspace/<manhua-slug>/chapters/ch_<N>_th.txt`
4. **จดจำตัวละครและอัปเดตคลังประจำเรื่อง (Mandatory Memory Update):**
   - **Glossary (`glossary.md`):** นำคำศัพท์/ชื่อตัวละครใหม่จาก **ส่วนที่ 2** มาเพิ่มในหมวด `รอยืนยัน` (ห้ามทับรายการ `ล็อกแล้ว` โดยไม่ได้รับอนุมัติ)
   - **Memory (`memory.md`):** เพิ่มสรุปตอน `<N>` แบบกระชับ 3–5 บรรทัด (เหตุการณ์สำคัญ, ตัวละครที่ปรากฏตัวใหม่, คู่สรรพนามที่ใช้)
5. **Cloud Sync (Optional / เมื่อพร้อมส่งขึ้นคลาวด์):**
   - `git add workspace/<manhua-slug>/` → `git commit` → `git push` ขึ้น GitHub (Source of Truth)
   - หากต้องการซิงก์กับ Google Docs Tab 1 ให้รัน `--sync-gdocs` (หรืออัปเดตตาราง Glossary ใน Google Docs)
