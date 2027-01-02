"""Unit tests for tools.translator.en_ocr_cleaner (V2.1 EN OCR pre-cleaner)."""

from __future__ import annotations

import unittest
from unittest.mock import patch

from tools.translator import en_ocr_cleaner


class TestEnglishDetectionAndNoOp(unittest.TestCase):
    def test_cjk_korean_japanese_chapters_are_100_percent_noop(self) -> None:
        samples = [
            "[#1] 江浩你好，ASURASCANS.COM\n\n[#2] 我很好，谢谢！",
            "[#1] 안녕하세요 반갑습니다\n\n[#2] 무림맹에 오신 것을 환영합니다",
            "[#1] こんにちは、これはテストです\n\n[#2] よろしくお願いします",
        ]
        for sample in samples:
            with self.subTest(sample=sample[:20]):
                cleaned, stats = en_ocr_cleaner.clean_en_ocr_text(sample)
                self.assertEqual(cleaned, sample)
                self.assertFalse(stats["applied"])
                self.assertEqual(stats["filtered_watermarks"], 0)
                self.assertEqual(stats["filtered_noise"], 0)
                self.assertEqual(stats["tokens_fixed"], 0)

    def test_english_chapter_detected(self) -> None:
        sample = "[#1] HELLO WORLD\n\n[#2] THIS IS AN ENGLISH CHAPTER.\n\n[#3] 嘩"
        self.assertTrue(en_ocr_cleaner.is_english_ocr(sample))


class TestWatermarkAndNoiseFiltering(unittest.TestCase):
    def test_filters_watermarks_and_preserves_original_balloon_ids(self) -> None:
        src = "\n\n".join(
            [
                "[#1] ASURASCANS.COM",
                "[#2] Join Our Discord at asura.gg/discord for the fastest releases!",
                "[#3] HELLO THERE, FRIEND.",
                "[#4] THIS MANHWA CHAPTER ENDS ON NOVEL CHAPTER 142",
                "[#5] CONTINUE READING THE NOVEL AT example.com",
                "[#6] https://en-thunderscans.com/chapter-10",
                "[#7] WE MOVE AT DAWN.",
            ]
        )
        cleaned, stats = en_ocr_cleaner.clean_en_ocr_text(src)
        self.assertTrue(stats["applied"])
        self.assertEqual(stats["filtered_watermarks"], 5)
        self.assertEqual(cleaned, "[#3] HELLO THERE, FRIEND.\n\n[#7] WE MOVE AT DAWN.")

    def test_filters_cjk_symbol_and_short_noise_while_preserving_valid_tokens(self) -> None:
        src = "\n\n".join(
            [
                "[#1] THIS IS A NORMAL SENTENCE FOR ENGLISH DETECTION.",
                "[#2] 轟隆",
                "[#3] !!!...",
                "[#4] x",
                "[#5] qr",
                "[#6] 1",
                "[#7] 2.",
                "[#8] 4.",
                "[#9] NO,",
                "[#10] M-ME?",
                "[#11] OH,",
            ]
        )
        cleaned, stats = en_ocr_cleaner.clean_en_ocr_text(src)
        self.assertEqual(stats["filtered_noise"], 4)
        for kept in ("[#1]", "[#6] 1", "[#7] 2.", "[#8] 4.", "[#9] NO,", "[#10] M-ME?", "[#11] OH,"):
            self.assertIn(kept, cleaned)
        for dropped in ("[#2]", "[#3]", "[#4]", "[#5]"):
            self.assertNotIn(dropped, cleaned)

    def test_preserves_short_contractions_titles_and_gaming_tokens(self) -> None:
        src = "\n\n".join(
            [
                "[#1] THIS IS AN ENGLISH CHAPTER.",
                "[#2] I'm",
                "[#3] I'd",
                "[#4] Mr.",
                "[#5] Dr.",
                "[#6] A?",
                "[#7] HP",
                "[#8] MP",
                "[#9] KO!",
                "[#10] VS",
                "[#11] GG",
                "[#12] TV",
            ]
        )
        cleaned, stats = en_ocr_cleaner.clean_en_ocr_text(src)
        self.assertEqual(stats["filtered_noise"], 0)
        for token in ("[#2] I'm", "[#3] I'd", "[#4] Mr.", "[#5] Dr.", "[#6] A?", "[#7] HP", "[#8] MP", "[#9] KO!", "[#10] VS", "[#11] GG", "[#12] TV"):
            self.assertIn(token, cleaned)


class TestGlossaryProtection(unittest.TestCase):
    def test_glossary_terms_and_markdown_table_are_protected(self) -> None:
        glossary_md = (
            "| Source | Thai | Category |\n"
            "| --- | --- | --- |\n"
            "| SOWOL | โซวอล | ชื่อคน |\n"
            "| YUBAEK | ยูแบ็ก | ชื่อคน |\n"
            "| JO MANSEOK | โจมันซอก | ชื่อคน |\n"
            "| SINHEUNG | ซินฮึง | องค์กร |\n"
            "| JEON TAEGWANG | จอนแทกวาง | ชื่อคน |\n"
            "| SO CHEONG | โซชอง | ชื่อคน |\n"
            "| JEGAL | เจกัล | ตระกูล |\n"
            "| BAEKRI | แบ็กรี | ตระกูล |\n"
        )
        src = (
            "[#1] SOWOL AND YUBAEK MET JO MANSEOK AT SINHEUNG.\n\n"
            "[#2] JEON TAEGWANG WARNED SO CHEONG ABOUT JEGAL AND BAEKRI.\n\n"
            "[#3] JOMANSEOK WAS THERE TOO."
        )
        cleaned, stats = en_ocr_cleaner.clean_en_ocr_text(src, glossary_terms=glossary_md)
        self.assertTrue(stats["applied"])
        self.assertIn("[#1] SOWOL AND YUBAEK MET JO MANSEOK AT SINHEUNG.", cleaned)
        self.assertIn("[#2] JEON TAEGWANG WARNED SO CHEONG ABOUT JEGAL AND BAEKRI.", cleaned)
        self.assertIn("[#3] JO MANSEOK WAS THERE TOO.", cleaned)

    def test_glossary_substring_does_not_mangle_valid_english_words(self) -> None:
        src = (
            "[#1] WARLORDS OVERLORDS SOULFUL IRONING UNIRONIC "
            "BACKPACKS BACKSTABBER GANGPLANK MOONLIT HELLFIRE HELLISH"
        )
        cleaned, _ = en_ocr_cleaner.clean_en_ocr_text(
            src,
            glossary_terms=["LORD", "KING", "SOUL", "IRON", "BACK", "GANG", "MOON", "HELL"],
        )
        self.assertEqual(cleaned, src)

    def test_extract_latin_glossary_terms_ignores_headings_prose_and_deprecated(self) -> None:
        md = (
            "# Glossary\n"
            "## Locked Character Terms\n"
            "Do not change locked terms\n"
            "| Source | Thai | Status |\n"
            "| --- | --- | --- |\n"
            "| SOWOL | โซวอล | ล็อกแล้ว |\n"
            "| OLDNAME | ชื่อเก่า | เลิกใช้ |\n"
            "- YUBAEK => ยูแบ็ก\n"
        )
        self.assertEqual(en_ocr_cleaner.extract_latin_glossary_terms(md), ["SOWOL", "YUBAEK"])
        self.assertEqual(
            en_ocr_cleaner.extract_latin_glossary_terms(
                "# Glossary\n## Locked Character Terms\nDo not change locked terms"
            ),
            [],
        )


class TestStutterDedupAndV21Splitting(unittest.TestCase):
    def test_stutter_dedup_fixes_ocr_stutters_without_mangling_real_words(self) -> None:
        src = (
            "[#1] SSKIN GGREED BBEALONE THEESILKS USEE THEREE TTURNBACK IFF SSMELL NOGGUARANTEE\n\n"
            "[#2] FREE TREE GOOD BOOK SMELL STILL WILL OFF TOO SEE GUARANTEE COFFEE"
        )
        cleaned, stats = en_ocr_cleaner.clean_en_ocr_text(src)
        self.assertTrue(stats["applied"])
        self.assertIn(
            "[#1] SKIN GREED BE ALONE THE SILKS USE THERE TURN BACK IF SMELL NO GUARANTEE",
            cleaned,
        )
        self.assertIn(
            "[#2] FREE TREE GOOD BOOK SMELL STILL WILL OFF TOO SEE GUARANTEE COFFEE",
            cleaned,
        )

    def test_v21_len4_whitelist_splitting(self) -> None:
        src = "[#1] TOMY OFMy DOIS FORA SOIF AND NORMAL WORDS LIKE FROM INTO OVER"
        cleaned, _ = en_ocr_cleaner.clean_en_ocr_text(src)
        self.assertEqual(
            cleaned,
            "[#1] TO MY OF My DO IS FOR A SO IF AND NORMAL WORDS LIKE FROM INTO OVER",
        )

    def test_v21_hyphen_side_splitting(self) -> None:
        src = "[#1] THISFOUL-SMELLINGMARTIALWORLD D-DID M-ME N-nEvEr RULES-BASED FAR-FETCHED"
        cleaned, _ = en_ocr_cleaner.clean_en_ocr_text(src)
        self.assertEqual(
            cleaned,
            "[#1] THIS FOUL-SMELLING MARTIAL WORLD D-DID M-ME N-nEvEr RULES-BASED FAR-FETCHED",
        )

    def test_apostrophe_glued_contraction_tails(self) -> None:
        src = "[#1] IT'SNOT OVER YET. YOU'REREADY NOW. HE'SBEEN WAITING."
        cleaned, _ = en_ocr_cleaner.clean_en_ocr_text(src)
        self.assertEqual(
            cleaned,
            "[#1] IT'S NOT OVER YET. YOU'RE READY NOW. HE'S BEEN WAITING.",
        )


class TestWordninjaFallback(unittest.TestCase):
    def test_graceful_fallback_when_wordninja_unavailable(self) -> None:
        src = "[#1] ASURASCANS.COM\n\n[#2] THISFOUL-SMELLINGMARTIALWORLD TOMY"
        with patch.object(en_ocr_cleaner, "_get_wordninja", return_value=None):
            cleaned, stats = en_ocr_cleaner.clean_en_ocr_text(src)
        self.assertTrue(stats["applied"])
        self.assertFalse(stats["wordninja_available"])
        self.assertEqual(stats["filtered_watermarks"], 1)
        self.assertEqual(stats["tokens_fixed"], 0)
        self.assertEqual(cleaned, "[#2] THISFOUL-SMELLINGMARTIALWORLD TOMY")


if __name__ == "__main__":
    unittest.main()
