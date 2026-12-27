# MangaHub ThunderScans Cookie Sync Extension (MV3)

อ่านคุกกี้ `HttpOnly` ของ `en-thunderscans.com` (รวม `wordpress_logged_in_*` และ `wordpress_sec_*` จากทุก Path รวมถึง `/wp-admin`) แล้วซิงก์ขึ้น MangaHub GAS หรือคัดลอกลงคลิปบอร์ดได้ในคลิกเดียว

## วิธีติดตั้งใน Opera GX / Chrome / Edge (ครั้งเดียว)
1. เปิดหน้า `opera://extensions` (หรือ `chrome://extensions`)
2. เปิดสวิตช์ **Developer mode** (โหมดนักพัฒนา) มุมขวาบน
3. กด **Load unpacked** (โหลดส่วนขยายที่ไม่ได้แพ็ค) แล้วเลือกโฟลเดอร์ `tools/thunderscans-cookie-extension`

## วิธีใช้งาน
1. ล็อกอินบัญชี Google บน `https://en-thunderscans.com` ให้เรียบร้อย
2. คลิกไอคอน **⚡ ThunderScans Cookie Sync** ที่มุมขวาบนเบราว์เซอร์
3. ตรวจว่าทั้ง `wordpress_logged_in_*` และ `wordpress_sec_*` ขึ้นสีเขียว `✅ พบแล้ว`
4. กด **⚡ 1-Click Sync ขึ้น MangaHub (GAS)** (หรือกด **📋 Copy Cookie String** เพื่อนำไปวางในหน้า MangaHub)
