"""Unit tests for the 5-rule upgrade and helpers in tools.translator.rules."""

from __future__ import annotations

import unittest

from tools.translator import rules

LIKAY_BANNED_TERMS = (
    "ประจักษ์",
    "ปรารถนา",
    "ดับดิ้น",
    "ไร้ซึ่ง",
    "กระไร",
    "เยี่ยง",
    "ฤๅ",
    "บัดนี้",
    "ฉะนั้น",
    "มิได้",
    "มิใช่",
    "มิอาจ",
    "จัก",
    "จง (คำสั่ง)",
    "เล่า (คำถาม)",
)

SPOKEN_PARTICLES = ("นะ", "สิ", "ล่ะ", "เถอะ", "ซะ", "หรอก", "เนี่ย", "แฮะ", "ชะมัด")
MODE_B_SPOKEN_PARTICLES = ("กัน", "นะ", "สิ", "หรอก", "ล่ะ", "เถอะ", "ซะ")

SIMPLE_MAPPINGS = (
    "สิ่งใด/อันใด → อะไร",
    "ผู้ใด → ใคร",
    "ที่ใด → ที่ไหน",
    "เหตุใด/ไฉน → ทำไม",
    "มิ → ไม่",
)


class TestRule1PronounsAndEndings(unittest.TestCase):
    def test_mode_a_pronouns_roughness_and_bans(self) -> None:
        text = rules.MODE_A_INSTRUCTIONS
        for pronoun in ("ผม", "ฉัน", "นาย", "เธอ", "คุณ"):
            self.assertIn(pronoun, text)
        for ending in ("ครับ", "ค่ะ"):
            self.assertIn(ending, text)
        for rough in ("แก", "ไอ้", "วะ"):
            self.assertIn(rough, text)
        self.assertIn("ห้ามใช้: มึง และ กู เด็ดขาด", text)
        built = rules.build_translation_system_instruction("modern")
        self.assertIn("ห้ามซ้อนหางเสียงหรือปนระดับภาษาในประโยคเดียวกัน", built)

    def test_mode_b_pronouns_royal_and_modern_bans(self) -> None:
        text = rules.MODE_B_INSTRUCTIONS
        for pronoun in ("ข้า", "เจ้า", "ท่าน", "นาง", "มัน", "พวกเจ้า"):
            self.assertIn(pronoun, text)
        for ending in ("ขอรับ", "เจ้าค่ะ"):
            self.assertIn(ending, text)
        self.assertIn("พะยะค่ะ", text)
        self.assertIn("เพคะ", text)
        self.assertIn("ฮ่องเต้", text)
        self.assertIn(
            "ห้ามใช้เด็ดขาด: มึง กู และสรรพนาม/คำลงท้ายสมัยใหม่ (ผม ฉัน นาย เธอ ครับ ค่ะ)",
            text,
        )
        self.assertIn(
            'อนุญาตให้ใช้ "แก" ใน Mode B ได้เฉพาะเมื่อตอนอ้างอิงของเรื่องนั้นใช้เป็นมาตรฐานอยู่แล้วเท่านั้น',
            text,
        )


class TestRule2BanLikayAndArchaicSia(unittest.TestCase):
    def test_both_modes_ban_heavy_likay_words(self) -> None:
        for mode_name, text in (
            ("mode_a", rules.MODE_A_INSTRUCTIONS),
            ("mode_b", rules.MODE_B_INSTRUCTIONS),
        ):
            with self.subTest(mode=mode_name):
                for term in LIKAY_BANNED_TERMS:
                    self.assertIn(term, text)

    def test_mode_b_keeps_simple_mappings(self) -> None:
        for mapping in SIMPLE_MAPPINGS:
            self.assertIn(mapping, rules.MODE_B_INSTRUCTIONS)

    def test_both_modes_ban_archaic_sia_ending_with_literal_exceptions(self) -> None:
        narration_exception = "อนุญาตให้ใช้เน้นอารมณ์ในคำบรรยายได้นานๆ ครั้งเท่านั้น"
        for mode_name, text in (
            ("mode_a", rules.MODE_A_INSTRUCTIONS),
            ("mode_b", rules.MODE_B_INSTRUCTIONS),
        ):
            with self.subTest(mode=mode_name):
                for phrase in ("เสียจริง", "...เสีย", "เสียเถอะ", "เสียแล้ว", "เสียที"):
                    self.assertIn(phrase, text)
                for literal in ("เสียใจ", "สูญเสีย", "เสียหาย", "เสียสติ", "ชื่อเสียง"):
                    self.assertIn(literal, text)
        sia_lines_b = [
            line for line in rules.MODE_B_INSTRUCTIONS.splitlines() if "เสียจริง" in line
        ]
        self.assertEqual(len(sia_lines_b), 1)
        self.assertIn(narration_exception, sia_lines_b[0])
        self.assertNotIn(narration_exception, rules.MODE_A_INSTRUCTIONS)


class TestRule3FlexibleWebtoonRhythm(unittest.TestCase):
    def test_mode_b_removes_old_blanket_ban(self) -> None:
        old_rule = 'ใช้ "อย่างไร" แทน "ยังไง" ใช้ "หรือ" หรือ "รึ" แทน "เหรอ"'
        self.assertNotIn(old_rule, rules.MODE_B_INSTRUCTIONS)

    def test_spoken_particles_allowed_in_both_modes_and_flavor(self) -> None:
        for label, text, expected in (
            ("built_modern", rules.build_translation_system_instruction("modern"), SPOKEN_PARTICLES),
            ("built_wuxia", rules.build_translation_system_instruction("wuxia"), MODE_B_SPOKEN_PARTICLES),
        ):
            with self.subTest(label=label):
                for particle in expected:
                    self.assertIn(particle, text)

    def test_mode_a_flexible_rhythm_and_use_cases(self) -> None:
        text = rules.MODE_A_INSTRUCTIONS
        self.assertIn("ห้ามลงท้ายประโยคด้วย `อย่างไร` และ `หรือ`", text)
        for allowed_question in ("ใช่หรือไม่", "...หรือไม่", "...หรือเปล่า", "A หรือ B"):
            self.assertIn(allowed_question, text)
        for formal_marker in ("ใช่หรือไม่", "...หรือเปล่า", "ยังไง", "แบบนี้", "ครับ", "ค่ะ"):
            self.assertIn(formal_marker, text)
        self.assertIn("ห้ามลงท้าย `อย่างไร` หรือ `...หรือ` ห้วนๆ", text)
        for casual_marker in ("ยังไง", "เหรอ", "รึไง", "แบบนี้"):
            self.assertIn(casual_marker, text)
        for example in ("เป็นไปได้ยังไง", "ทำได้ยังไงกัน", "จะหนีแล้วเหรอ", "ไม่เอาชีวิตแล้วรึไง"):
            self.assertIn(example, text)

    def test_mode_b_relaxed_particles_bookish_avoidance_and_modern_thought(self) -> None:
        text = rules.MODE_B_INSTRUCTIONS
        self.assertNotIn("สง่างามพอเหมาะ", text)
        self.assertIn("กระชับ ลื่นไหล อ่านทันจังหวะ เป็นภาษาพูดไทยที่คงกลิ่นอายยุทธภพ", text)
        for particle in ("หรือ", "รึ", "งั้นรึ", "หรือเปล่า", "ไหม"):
            self.assertIn(particle, text)
        for connector_fix in (
            "ทว่า → แต่",
            "ครั้น → ตอนที่",
            "เมื่อนั้น → ถึงจะ",
            "เพราะฉะนั้น → เพราะงั้น",
            "ด้วยตนเอง → เองกับมือ",
        ):
            self.assertIn(connector_fix, text)
        self.assertIn("ครีปปี้พาสต้า", text)
        self.assertIn("(นี่มันตัวบ้าอะไรกันอีกเนี่ย)", text)
        built = rules.build_translation_system_instruction("wuxia")
        self.assertIn("ห้ามซ้อนหางเสียงหรือปนระดับภาษาในประโยคเดียวกัน", built)
        self.assertIn("ยังไงเหรอขอรับ?", built)
        self.assertIn("จริงๆ น่ะงั้นเหรอ?", built)


class TestRule4FourLevelRegisterSplit(unittest.TestCase):
    def test_four_registers_present_in_both_built_instructions(self) -> None:
        for mode in ("modern", "wuxia"):
            with self.subTest(mode=mode):
                built = rules.build_translation_system_instruction(mode)
                self.assertIn("คำบรรยาย", built)
                self.assertIn("ทางการ", built)
                self.assertIn("ผู้อาวุโส", built)
                self.assertIn("ผู้นำ", built)
                self.assertIn("กันเอง", built)
                self.assertIn("หยอกล้อ", built)
                self.assertIn("ต่อสู้", built)
                self.assertIn("ความคิดในใจ", built)

    def test_mode_a_and_mode_b_narration_distinction(self) -> None:
        self.assertIn("UI เกม", rules.MODE_A_INSTRUCTIONS)
        self.assertIn('เรียกผู้เล่นว่า "คุณ"', rules.MODE_A_INSTRUCTIONS)
        self.assertIn("กำลังภายใน", rules.MODE_B_INSTRUCTIONS)


class TestRule5AntiTranslationeseAndToneAnchor(unittest.TestCase):
    def test_anti_translationese_anti_calque_and_lean_prompt_budget(self) -> None:
        for mode in ("modern", "wuxia"):
            with self.subTest(mode=mode):
                built = rules.build_translation_system_instruction(mode)
                self.assertIn("Anti-Translationese", built)
                self.assertIn("Anti-Calque", built)
                self.assertIn("ใกล้ลงโลง", built)
                self.assertIn("ไอ้สารเลว", built)
                self.assertIn("สุนัขคลั่ง", built)
                self.assertIn("ไม่มีเวลาหรูหรา", built)
                self.assertIn("ความทรงจำที่เก่าแก่ที่สุด", built)
                self.assertIn("หาก... ก็จะ...", built)
                self.assertIn("การจะ...", built)
                self.assertIn("ตอนอ้างอิง", built)
                self.assertIn("Reference Chapters", built)
                self.assertIn("Glossary", built)
                self.assertIn("[#n] คำแปล", built)
                self.assertGreaterEqual(len(built), 4000)
                self.assertLessEqual(len(built), 4900)


class TestExistingHelpersPreserved(unittest.TestCase):
    def test_normalize_mode(self) -> None:
        self.assertEqual(rules.normalize_mode("modern"), ("modern", False))
        self.assertEqual(rules.normalize_mode("Mode A"), ("modern", False))
        self.assertEqual(rules.normalize_mode("ปัจจุบัน"), ("modern", False))
        self.assertEqual(rules.normalize_mode("wuxia"), ("wuxia", False))
        self.assertEqual(rules.normalize_mode("b"), ("wuxia", False))
        self.assertEqual(rules.normalize_mode("ชุดนี้แปลสำนวนย้อนยุค"), ("wuxia", False))
        self.assertEqual(rules.normalize_mode("กำลังภายใน"), ("wuxia", False))
        self.assertEqual(rules.normalize_mode(None), ("modern", True))
        self.assertEqual(rules.normalize_mode("   "), ("modern", True))
        self.assertEqual(rules.normalize_mode("unknown-style"), ("modern", True))

    def test_normalize_style_mode_setting(self) -> None:
        for val in ("modern", "MODERN", "ปัจจุบัน", "mode a", "Mode A", "a", "mode_a"):
            with self.subTest(modern=val):
                self.assertEqual(rules.normalize_style_mode_setting(val), "modern")
        for val in ("wuxia", "WUXIA", "ย้อนยุค", "กำลังภายใน", "mode b", "Mode B", "b", "mode_b"):
            with self.subTest(wuxia=val):
                self.assertEqual(rules.normalize_style_mode_setting(val), "wuxia")
        for val in (None, "", "   ", "auto", "AUTO", "อัตโนมัติ", "unknown"):
            with self.subTest(auto=val):
                self.assertEqual(rules.normalize_style_mode_setting(val), "auto")

    def test_build_translation_system_instruction_mode_routing_and_default_note(self) -> None:
        modern = rules.build_translation_system_instruction("modern")
        self.assertIn(rules.CORE_TRANSLATION_RULES, modern)
        self.assertIn(rules.MODE_A_INSTRUCTIONS, modern)
        self.assertNotIn(rules.MODE_B_INSTRUCTIONS, modern)
        self.assertNotIn("ไม่ได้ระบุโหมดสไตล์", modern)

        wuxia = rules.build_translation_system_instruction("wuxia")
        self.assertIn(rules.CORE_TRANSLATION_RULES, wuxia)
        self.assertIn(rules.MODE_B_INSTRUCTIONS, wuxia)
        self.assertNotIn(rules.MODE_A_INSTRUCTIONS, wuxia)
        self.assertNotIn("ไม่ได้ระบุโหมดสไตล์", wuxia)

        defaulted = rules.build_translation_system_instruction(None)
        self.assertIn(rules.MODE_A_INSTRUCTIONS, defaulted)
        self.assertIn("ไม่ได้ระบุโหมดสไตล์", defaulted)

    def test_detect_style_mode(self) -> None:
        self.assertEqual(
            rules.detect_style_mode(None, None),
            ("modern", {"wuxia": 0, "modern": 0, "chapters_scanned": 0}),
        )
        mode_w, stats_w = rules.detect_style_mode(
            {"ch1": "ข้ากับเจ้าจะไปที่สำนักกระบี่ ขอรับ ลมปราณ"},
            ["จอมยุทธ์"],
        )
        self.assertEqual(mode_w, "wuxia")
        self.assertGreater(stats_w["wuxia"], stats_w["modern"])
        self.assertEqual(stats_w["chapters_scanned"], 1)

        mode_m, stats_m = rules.detect_style_mode(
            {"ch1": "ผมจะอัปเลเวลในดันเจี้ยน ใช้สกิลเปิดระบบฮันเตอร์ครับ"},
            ["สเตตัส"],
        )
        self.assertEqual(mode_m, "modern")
        self.assertGreater(stats_m["modern"], stats_m["wuxia"])
        self.assertEqual(stats_m["chapters_scanned"], 1)

    def test_detect_style_mode_avoids_modern_wuxia_substring_false_positives(self) -> None:
        modern_hunter_text = (
            "เจ้าเงาตัวน้อยรีบพุ่งไปข้างหน้าเพื่อช่วยเจ้าของ "
            "เจ้าตัวกระโดดข้ามสะพานและข้ามกำแพงแล้วเข้าข้างและเข้ามาในหอคอย "
            "เจ้าหญิงกับเจ้าชายและเจ้าเมืองต่างตกใจ พระเจ้าช่วยด้วย "
            "เจ้าพ่อกับเจ้าแม่กินข้าวสารเสร็จแล้ว ข้าราชการสู้ข้าศึก ข้าพเจ้าขอรายงานสถานการณ์ "
            "ฉันกับเธอและคุณต้องจัดการแกให้ได้"
        )
        mode, stats = rules.detect_style_mode({"ch1": modern_hunter_text})
        self.assertEqual(mode, "modern")
        self.assertEqual(stats["wuxia"], 0)
        self.assertGreaterEqual(stats["modern"], 4)

    def test_detect_style_mode_preserves_genuine_wuxia(self) -> None:
        wuxia_text = (
            "ข้าจะสังหารเจ้า ท่านผู้อาวุโสแห่งสำนักกระบี่ "
            "ลมปราณของเจ้าสำนักแข็งแกร่งนัก คุณชายกับคุณหนูต่างสำนึกบุญคุณและเตรียมแก้แค้น "
            "แก่นแท้แห่งวิชาเซียนอยู่ในมือข้า คุณวิเศษ คุณไสย คุณลักษณะ แกลเลอรี แกรนด์ แกลบ"
        )
        mode, stats = rules.detect_style_mode({"ch1": wuxia_text})
        self.assertEqual(mode, "wuxia")
        self.assertGreater(stats["wuxia"], stats["modern"])
        self.assertEqual(stats["modern"], 0)

    def test_detect_style_mode_preserves_wuxia_khaa_followed_by_ng_m_w_verbs(self) -> None:
        mode, stats = rules.detect_style_mode(
            {"ch1": "ข้ามาที่นี่เพื่อล้างแค้นให้ตระกูล เจ้าอย่าคิดว่าจะหนีรอดไปได้"}
        )
        self.assertEqual(mode, "wuxia")
        self.assertGreaterEqual(stats["wuxia"], 3)
        self.assertEqual(stats["modern"], 0)

        for clause in (
            "ข้ามีเรื่องจะบอก",
            "ข้ามองไม่เห็น",
            "ข้ามั่นใจว่าเจ้าชนะแน่",
            "ข้ามอบกระบี่เล่มนี้ให้เจ้า",
            "ข้าว่าเจ้าคิดผิดแล้ว",
            "ข้างงไปหมดแล้ว",
            "ข้าวางแผนไว้หมดแล้ว",
        ):
            with self.subTest(clause=clause):
                self.assertEqual(rules._count_marker(clause, "ข้า"), 1)

        for non_wuxia in (
            "ข้างหน้า",
            "ข้ามสะพาน",
            "ข้าวสาร",
            "เข้าข้าง",
            "ข้าราชการ",
            "ข้าศึก",
            "ข้าพเจ้า",
        ):
            with self.subTest(non_wuxia=non_wuxia):
                self.assertEqual(rules._count_marker(non_wuxia, "ข้า"), 0)
                self.assertEqual(rules._count_marker(non_wuxia, "เจ้า"), 0)

        for non_modern in ("คุณวิเศษ", "คุณไสย", "คุณลักษณะ", "แกลเลอรี", "แกรนด์", "แกลบ"):
            with self.subTest(non_modern=non_modern):
                self.assertEqual(rules._count_marker(non_modern, "คุณ"), 0)
                self.assertEqual(rules._count_marker(non_modern, "แก"), 0)

    def test_glossary_extraction_instruction_preserved(self) -> None:
        self.assertIn("JSON Array", rules.GLOSSARY_EXTRACTION_SYSTEM_INSTRUCTION)
        self.assertIn('"source"', rules.GLOSSARY_EXTRACTION_SYSTEM_INSTRUCTION)
        self.assertIn('"thai"', rules.GLOSSARY_EXTRACTION_SYSTEM_INSTRUCTION)


if __name__ == "__main__":
    unittest.main()
