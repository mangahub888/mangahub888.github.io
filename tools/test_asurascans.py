#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import io
import os
import sys
import unittest
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import asurascans_purchaser as asura

LIVE_SERIES_URL = "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8"
LIVE_CHAPTER_URL = "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/15"


class TestAsuraScansOffline(unittest.TestCase):
    def test_decode_astro_props(self):
        encoded = {
            "nullVal": [0],
            "strVal": [0, "Blade of the Discarded"],
            "intVal": [0, 15],
            "boolVal": [0, False],
            "listVal": [
                1,
                [
                    [0, {"url": [0, "https://cdn.asurascans.com/a.webp"], "width": [0, 900], "height": [0, 1600]}],
                    [0, {"url": [0, "https://cdn.asurascans.com/b.webp"], "width": [0, 900], "height": [0, 1800]}],
                ],
            ],
        }
        decoded = asura.decode_astro_props(encoded)
        self.assertIsNone(decoded["nullVal"])
        self.assertEqual(decoded["strVal"], "Blade of the Discarded")
        self.assertEqual(decoded["intVal"], 15)
        self.assertIs(decoded["boolVal"], False)
        self.assertEqual(len(decoded["listVal"]), 2)
        self.assertEqual(decoded["listVal"][0]["url"], "https://cdn.asurascans.com/a.webp")
        self.assertEqual(decoded["listVal"][1]["height"], 1800)

    def test_extract_astro_island_props_matches_substring_and_unescapes(self):
        sample_html = (
            '<html><body>'
            '<astro-island uid="1" component-url="/_astro/ChapterListReact.AbC12345.js" '
            'props="{&quot;publicUrl&quot;:[0,&quot;/comics/demo-1234abcd&quot;],'
            '&quot;totalChapters&quot;:[0,2]}"></astro-island>'
            '</body></html>'
        )
        props = asura.extract_astro_island_props(sample_html, "ChapterListReact")
        self.assertIsNotNone(props)
        self.assertEqual(props["publicUrl"], "/comics/demo-1234abcd")
        self.assertEqual(props["totalChapters"], 2)
        self.assertIsNone(asura.extract_astro_island_props(sample_html, "ChapterReader"))

    def test_url_normalization_and_parsing(self):
        series = asura.parse_asura_url("https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/")
        self.assertEqual(series["type"], "series")
        self.assertEqual(series["seriesSlug"], "blade-of-the-discarded-c987e2a8")
        self.assertEqual(series["url"], LIVE_SERIES_URL)

        chapter = asura.parse_asura_url("/comics/blade-of-the-discarded-c987e2a8/chapter/15.5/")
        self.assertEqual(chapter["type"], "chapter")
        self.assertEqual(chapter["seriesSlug"], "blade-of-the-discarded-c987e2a8")
        self.assertEqual(chapter["chapterNumber"], 15.5)
        self.assertEqual(
            chapter["url"],
            "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/15.5",
        )

        schemeless = asura.parse_asura_url("asurascans.com/comics/blade-of-the-discarded-c987e2a8")
        self.assertEqual(schemeless["type"], "series")
        self.assertEqual(schemeless["url"], LIVE_SERIES_URL)
        self.assertEqual(schemeless["seriesSlug"], "blade-of-the-discarded-c987e2a8")

    def test_filter_downloadable_chapters_skips_premium_and_old(self):
        chapters = [
            {"number": 17, "is_premium": True, "chapterUrl": "https://asurascans.com/comics/x-1/chapter/17"},
            {"number": 16, "is_premium": False, "chapterUrl": "https://asurascans.com/comics/x-1/chapter/16"},
            {"number": 15, "is_premium": False, "chapterUrl": "https://asurascans.com/comics/x-1/chapter/15"},
            {"number": 14, "is_premium": False, "chapterUrl": "https://asurascans.com/comics/x-1/chapter/14"},
        ]
        eligible, skipped = asura.filter_downloadable_chapters(chapters, current_chap=14)
        self.assertEqual([c["number"] for c in eligible], [15, 16])
        self.assertEqual([c["number"] for c in skipped], [17])

    def test_filter_credit_banner_option(self):
        pages = [
            {"url": "https://cdn.asurascans.com/banner.webp", "width": 1532, "height": 1024},
            {"url": "https://cdn.asurascans.com/p1.webp", "width": 900, "height": 4200},
            {"url": "https://cdn.asurascans.com/p2.webp", "width": 900, "height": 4200},
        ]
        kept_default, skipped_default = asura.filter_credit_banner(pages, skip_credit_banner=False)
        self.assertEqual(len(kept_default), 3)
        self.assertFalse(skipped_default)

        kept_filtered, skipped_filtered = asura.filter_credit_banner(pages, skip_credit_banner=True)
        self.assertEqual(len(kept_filtered), 2)
        self.assertTrue(skipped_filtered)
        self.assertEqual(kept_filtered[0]["url"], "https://cdn.asurascans.com/p1.webp")

        portrait_first = [
            {"url": "https://cdn.asurascans.com/p1.webp", "width": 900, "height": 4200},
            {"url": "https://cdn.asurascans.com/p2.webp", "width": 900, "height": 4200},
        ]
        kept_portrait, skipped_portrait = asura.filter_credit_banner(portrait_first, skip_credit_banner=True)
        self.assertEqual(len(kept_portrait), 2)
        self.assertFalse(skipped_portrait)

    def test_dom_fallback_extractor(self):
        html_doc = (
            '<div data-page="1"><img src="https://cdn.asurascans.com/1.webp"></div>'
            '<img data-page-index="2" src="https://cdn.asurascans.com/2.webp" />'
        )
        pages = asura.extract_dom_fallback_pages(html_doc)
        self.assertEqual(
            [p["url"] for p in pages],
            ["https://cdn.asurascans.com/1.webp", "https://cdn.asurascans.com/2.webp"],
        )

    def test_upload_aborts_before_phase_c_on_phase_b_failure(self):
        from unittest.mock import patch

        calls = []

        def fake_call_gas(action, payload):
            calls.append((action, payload.get("partIndex"), payload.get("isLastPart")))
            if action == "UPLOAD_CHAPTER_STITCHED_PART":
                if payload.get("partIndex") == 2:
                    return {"status": "error", "message": "boom"}
                return {"status": "success", "data": {"folderUrl": "https://drive.google.com/drive/folders/test"}}
            return {"status": "success", "message": "completed"}

        fake_task = {
            "mangaId": "4",
            "mangaName": "Test Manga",
            "chapterTitle": "Chapter 15",
            "chapterNum": 15,
            "chapterUrl": LIVE_CHAPTER_URL,
        }
        fake_info = {
            "success": True,
            "isLocked": False,
            "isPremium": False,
            "images": ["https://cdn.asurascans.com/p1.webp"],
        }
        fake_stitched = [(f"{i:03d}.jpg", b"\xff\xd8\xff\xe0test", 100) for i in range(1, 4)]
        with patch.object(asura, "fetch_chapter_info", return_value=fake_info), \
             patch.object(asura, "download_asura_image", return_value=b"img"), \
             patch.object(asura, "stitch_asurascans_pages_in_memory", return_value=fake_stitched), \
             patch.object(asura, "call_gas", side_effect=fake_call_gas), \
             patch.object(asura.time, "sleep", return_value=None):
            ok = asura.process_single_asurascans_chapter(fake_task, dry_run=False)

        self.assertFalse(ok)
        self.assertFalse(any(a == "COMPLETE_RAW_TRACKER_CHAPTER" for a, _, _ in calls))
        self.assertFalse(any(is_last for _, _, is_last in calls))

    def test_upload_aborts_on_partial_image_download_failure(self):
        from unittest.mock import patch

        fake_task = {
            "mangaId": "4",
            "mangaName": "Test Manga",
            "chapterTitle": "Chapter 15",
            "chapterNum": 15,
            "chapterUrl": LIVE_CHAPTER_URL,
        }
        fake_info = {
            "success": True,
            "isLocked": False,
            "isPremium": False,
            "images": [
                "https://cdn.asurascans.com/p1.webp",
                "https://cdn.asurascans.com/p2.webp",
            ],
        }
        with patch.object(asura, "fetch_chapter_info", return_value=fake_info), \
             patch.object(asura, "download_asura_image", side_effect=lambda u: b"img" if "p1" in u else None), \
             patch.object(asura, "stitch_asurascans_pages_in_memory") as mock_stitch, \
             patch.object(asura, "call_gas") as mock_gas:
            ok = asura.process_single_asurascans_chapter(fake_task, dry_run=False)

        self.assertFalse(ok)
        mock_stitch.assert_not_called()
        mock_gas.assert_not_called()

    def test_phase_b_preserves_error_and_checks_completion_rpc(self):
        from unittest.mock import patch
        import io
        from contextlib import redirect_stdout

        def fake_call_gas_phase_b(action, payload):
            if payload.get("partIndex") == 2:
                return {"status": "error", "message": "drive quota exceeded"}
            return {"status": "success", "data": {"folderUrl": "https://drive.google.com/drive/folders/test"}}

        fake_task = {
            "mangaId": "4",
            "mangaName": "Test Manga",
            "chapterTitle": "Chapter 15",
            "chapterNum": 15,
            "chapterUrl": LIVE_CHAPTER_URL,
        }
        fake_info = {
            "success": True,
            "isLocked": False,
            "isPremium": False,
            "images": ["https://cdn.asurascans.com/p1.webp"],
        }
        fake_stitched = [(f"{i:03d}.jpg", b"\xff\xd8\xff\xe0test", 100) for i in range(1, 4)]
        buf = io.StringIO()
        with patch.object(asura, "fetch_chapter_info", return_value=fake_info), \
             patch.object(asura, "download_asura_image", return_value=b"img"), \
             patch.object(asura, "stitch_asurascans_pages_in_memory", return_value=fake_stitched), \
             patch.object(asura, "call_gas", side_effect=fake_call_gas_phase_b), \
             patch.object(asura.time, "sleep", return_value=None), \
             redirect_stdout(buf):
            ok = asura.process_single_asurascans_chapter(fake_task, dry_run=False)
        self.assertFalse(ok)
        self.assertIn("drive quota exceeded", buf.getvalue())

        def fake_call_gas_comp_fail(action, payload):
            if action == "COMPLETE_RAW_TRACKER_CHAPTER":
                return {"status": "error", "message": "sheet locked"}
            return {"status": "success", "data": {"folderUrl": "https://drive.google.com/drive/folders/test"}}

        with patch.object(asura, "fetch_chapter_info", return_value=fake_info), \
             patch.object(asura, "download_asura_image", return_value=b"img"), \
             patch.object(asura, "stitch_asurascans_pages_in_memory", return_value=fake_stitched), \
             patch.object(asura, "call_gas", side_effect=fake_call_gas_comp_fail), \
             patch.object(asura.time, "sleep", return_value=None):
            ok = asura.process_single_asurascans_chapter(fake_task, dry_run=False)
        self.assertFalse(ok)

    def test_run_all_returns_nonzero_on_failure(self):
        from unittest.mock import patch

        with patch.object(asura, "get_pending_asurascans_tasks", return_value=[{"mangaName": "X", "chapterTitle": "Ch 1"}]), \
             patch.object(asura, "process_single_asurascans_chapter", return_value=False):
            rc = asura.main(["--run-all", "--dry-run"])
        self.assertEqual(rc, 1)


class TestAsuraScansLive(unittest.TestCase):
    def test_live_series_metadata_and_chapters(self):
        info = asura.fetch_series_info(LIVE_SERIES_URL)
        self.assertTrue(info.get("success"), msg=info.get("error"))
        self.assertEqual(info.get("publicUrl"), "/comics/blade-of-the-discarded-c987e2a8")
        self.assertGreaterEqual(len(info.get("chapters", [])), 15)
        self.assertTrue(
            info["chapters"][0]["chapterUrl"].startswith(
                "https://asurascans.com/comics/blade-of-the-discarded-c987e2a8/chapter/"
            )
        )

    def test_live_chapter_15_download_and_dry_run_stitch(self):
        info = asura.fetch_chapter_info(LIVE_CHAPTER_URL)
        self.assertTrue(info.get("success"), msg=info.get("error"))
        self.assertFalse(info.get("isLocked"))
        self.assertFalse(info.get("isPremium"))
        self.assertEqual(info.get("imagesCount"), 23)

        first_img_bytes = asura.download_asura_image(info["images"][0])
        self.assertIsNotNone(first_img_bytes)
        first_img = Image.open(io.BytesIO(first_img_bytes))
        self.assertGreater(first_img.width, 0)
        self.assertGreater(first_img.height, 0)

        second_img_bytes = asura.download_asura_image(info["images"][1])
        self.assertIsNotNone(second_img_bytes)

        stitched = asura.stitch_asurascans_pages_in_memory([first_img_bytes, second_img_bytes])
        self.assertEqual(len(stitched), asura.TARGET_TOTAL_PAGES)
        self.assertEqual(stitched[0][0], "001.jpg")
        self.assertEqual(stitched[-1][0], "020.jpg")
        sample_out = Image.open(io.BytesIO(stitched[0][1]))
        self.assertEqual(sample_out.format, "JPEG")


if __name__ == "__main__":
    unittest.main(verbosity=2)
