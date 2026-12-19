# Unified Ephemeral Session Translation Workflow (Workflow กลางสำหรับการแปลทุกเรื่อง)

> Workflow นี้ใช้ **Ephemeral Session Pattern** — ให้ **GitHub Repo โล่งสะอาด** (เก็บเฉพาะโค้ด + กฎกลาง `workspace/rules/`) และเก็บไฟล์ถาวรทั้งหมดบน **Google Drive + Google Docs**

## แหล่งเก็บข้อมูลบน Cloud (แยกชัดเจน 3 ส่วน)
1. **Chapter Drive Folder (จาก `gdrive_ocr`):** เก็บภาพ Raw + ไฟล์ OCR `.txt` + อัปโหลดผลแปล `.txt` กลับเข้าไป
2. **Translator Memory Drive Folder (`1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`):**
   - URL: `https://drive.google.com/drive/folders/1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`
   - เก็บโฟลเดอร์ย่อยประจำแต่ละเรื่อง (`<manhua-slug>/`) ที่มี `meta.json`, `glossary.md`, `memory.md`
3. **Google Docs Tab 1 (Glossary ของเรื่อง):** สำหรับทีมงานเปิดดู/แก้ไขผ่านเว็บ (ซิงก์ร่วมกับ `glossary.md`)
4. **Local Session Scratchpad (`workspace/_session/<manhua-slug>/`):** อยู่ใน `.gitignore` — ดึงมาใช้ชั่วคราวแล้ว **ลบทิ้งทุกครั้งหลัง push กลับ Drive**

---

## ขั้นตอนการทำงานแบบ Session (วนใช้ซ้ำได้ตลอด)

1. **Pull Session (ดึงลงมาทำงานชั่วคราว):**
   - ดึง `meta.json`, `glossary.md`, `memory.md` ของ `<manhua-slug>` จาก **Memory Drive Folder (`1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`)** ลงมาที่ `workspace/_session/<manhua-slug>/`
   - ดึงไฟล์ OCR `.txt` จาก **Chapter Drive Folder** (และดึง Locked Glossary จาก Google Docs Tab 1 ถ้าระบุ `doc_url`)
2. **Translate (แปลด้วยกฎกลาง + คลังประจำเรื่อง):**
   - อ่านกฎกลาง `workspace/rules/translation-rule.md` + `glossary.md` + `memory.md`
   - แปลผ่าน **Antigravity** หรือ **Gemini CLI (`--provider gemini-cli`)** (ใช้โควต้าบัญชี Google Pro ฟรี)
3. **Update Memory (จดจำตัวละครและบริบทตอนใหม่):**
   - เพิ่มคำศัพท์/ตัวละครใหม่จาก **ส่วนที่ 2** เข้า `glossary.md` หมวด `รอยืนยัน` (ห้ามทับ `ล็อกแล้ว`)
   - **Auto-Lock & Docs Reconcile:** เมื่อคำ `รอยืนยัน` พบซ้ำครบ ≥ 2 ตอน ระบบจะอัปเดตเป็น `ล็อกแล้ว` ใน Google Docs Tab 1 อัตโนมัติ และหากคำไม่เลิกใช้ขัดกับตอนที่ตรวจแล้วล่าสุด (10 ตอนล่าสุด) ระบบจะยึดคำแปลล่าสุดจาก Docs แล้วซิงก์กลับ `glossary.md`
   - เพิ่มสรุปเนื้อเรื่อง 3–5 บรรทัด + คู่สรรพนามล่าสุดลงใน `memory.md`
4. **Push Back to Drive & Clean Up (ส่งกลับคลาวด์แล้วลบ session ทิ้ง):**
   - อัปโหลดผลแปล `.txt` กลับเข้า **Chapter Drive Folder**
   - อัปโหลด `glossary.md` + `memory.md` (+ `meta.json`) ที่อัปเดตแล้วกลับเข้า **Memory Drive Folder (`1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`)**
   - **ลบ `workspace/_session/<manhua-slug>/` ทิ้ง** ให้ repo และเครื่องกลับมาโล่งพร้อมเริ่ม session เรื่องถัดไป
