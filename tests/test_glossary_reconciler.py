"""Unit tests for pure domain glossary reconciler."""

from __future__ import annotations

import unittest
from pathlib import Path
from unittest.mock import MagicMock

from tools.translator.gdocs_client import GlossaryData, GlossaryEntry
from tools.translator.glossary_reconciler import (
    TermConflict,
    parse_paired_balloons,
    reconcile_glossary,
    split_variants,
)


def _make_glossary(entries: list[GlossaryEntry]) -> GlossaryData:
    return GlossaryData(
        tab_id="tab-0",
        has_table=True,
        table_start_index=1,
        table_end_index=100,
        row_count=len(entries) + 1,
        entries=entries,
    )


def _apply_updates(entries: list[GlossaryEntry], updates: list) -> list[GlossaryEntry]:
    by_source = {u.source: u for u in updates}
    updated: list[GlossaryEntry] = []
    for e in entries:
        u = by_source.get(e.source)
        if u is None:
            updated.append(e)
            continue
        updated.append(
            GlossaryEntry(
                source=e.source,
                thai=u.thai if u.thai is not None else e.thai,
                category=e.category,
                status=u.status if u.status is not None else e.status,
                note=u.note if u.note is not None else e.note,
            )
        )
    return updated


def _parse_glossary_md(md_text: str) -> list[GlossaryEntry]:
    entries: list[GlossaryEntry] = []
    for raw_line in md_text.splitlines():
        line = raw_line.strip()
        if not line.startswith("|") or not line.endswith("|"):
            continue
        cols = [c.strip() for c in line.strip("|").split("|")]
        if len(cols) < 5:
            continue
        if cols[0] in ("ต้นฉบับ", "จีน", "Source") or set(cols[0].replace("-", "").strip()) == set():
            continue
        entries.append(
            GlossaryEntry(
                source=cols[0],
                thai=cols[1],
                category=cols[2],
                status=cols[3],
                note=cols[4],
            )
        )
    return entries


_INLINE_MANGA10_GLOSSARY = """# Glossary

| ต้นฉบับ | ไทย | ประเภท | สถานะ | หมายเหตุ |
| --- | --- | --- | --- | --- |
| 德尔 | เดล | ชื่อคน | ล็อกแล้ว | ตอนที่ 235 |
| 本源 / 本源之力 | แก่นแท้ / พลังต้นกำเนิด | ศัพท์ระบบ | ล็อกแล้ว | ตอนที่ 236-240 |
| 北辰紫帝 | จักรพรรดิม่วงเป่ยเฉิน | ชื่อคน | รอยืนยัน | 245-#13 |
| 帝级 | ระดับจักรพรรดิ | ศัพท์ | รอยืนยัน | 245-#16 |
| 魔力回音 | เสียงสะท้อนเวท | ท่า | รอยืนยัน | 246-#14, #15, #17 |
| 天使 / 天使族 | ทูตสวรรค์ / เผ่าทูตสวรรค์ | ศัพท์ | รอยืนยัน | 246-#56, #58, #61 |
| 堕天使 | ทูตสวรรค์ตกสวรรค์ | ศัพท์ | รอยืนยัน | 246-#66 |
"""


class TestGlossaryReconcilerHelpers(unittest.TestCase):
    def test_split_variants(self) -> None:
        self.assertEqual(split_variants("本源 / 本源之力"), ["本源", "本源之力"])
        self.assertEqual(
            split_variants("แก่นแท้ / พลังต้นกำเนิด"),
            ["แก่นแท้", "พลังต้นกำเนิด"],
        )
        self.assertEqual(split_variants("  A / / B  "), ["A", "B"])
        self.assertEqual(split_variants(""), [])

    def test_parse_paired_balloons_stops_before_part2(self) -> None:
        text = (
            "[#1] 你好世界\n"
            "[#1] สวัสดีโลก\n\n"
            "[#2] 北辰紫帝来了\n"
            "[#2] จักรพรรดิม่วงเป่ยเฉินมาแล้ว\n"
            "## ส่วนที่ 2 คำศัพท์ใหม่\n"
            "[#99] 不要解析\n"
            "[#99] ห้ามอ่านส่วนนี้\n"
        )
        self.assertEqual(
            parse_paired_balloons(text),
            [
                ("你好世界", "สวัสดีโลก"),
                ("北辰紫帝来了", "จักรพรรดิม่วงเป่ยเฉินมาแล้ว"),
            ],
        )

    def test_parse_paired_balloons_skips_unpaired_lines(self) -> None:
        text = (
            "[#1] 单独一行\n"
            "[#2] 魔力回音\n"
            "[#2] เสียงสะท้อนเวท\n"
            "ข้อความทั่วไป\n"
            "[#3] 只有原文\n"
        )
        self.assertEqual(parse_paired_balloons(text), [("魔力回音", "เสียงสะท้อนเวท")])


class TestReconcileGlossary(unittest.TestCase):
    def test_pending_seen_in_two_docs_tabs_promoted(self) -> None:
        entry = GlossaryEntry("魔力回音", "เสียงสะท้อนเวท", "ท่า", "รอยืนยัน", "-")
        glossary = _make_glossary([entry])
        ref_tabs = {
            "ตอน 245": "[#1] 释放魔力回音\n[#1] ปล่อยเสียงสะท้อนเวท",
            "ตอน 246": "[#5] 又是魔力回音\n[#5] เสียงสะท้อนเวทอีกแล้ว",
        }
        resolver = MagicMock(return_value={})

        result = reconcile_glossary(
            glossary=glossary,
            reference_tabs=ref_tabs,
            chapter_num="247",
            translated_output="",
            new_terms=[],
            resolve_conflicts=resolver,
        )

        resolver.assert_not_called()
        self.assertEqual(result.promoted_count, 1)
        self.assertEqual(result.overridden_count, 0)
        self.assertEqual(len(result.updates), 1)
        upd = result.updates[0]
        self.assertEqual(upd.source, "魔力回音")
        self.assertIsNone(upd.thai)
        self.assertEqual(upd.status, "ล็อกแล้ว")
        self.assertEqual(upd.reason, "auto_lock_repeat")
        self.assertIn("ตอน 246", upd.note or "")

    def test_pending_from_prior_chapter_seen_in_part1_promoted(self) -> None:
        entry = GlossaryEntry("北辰紫帝", "จักรพรรดิม่วงเป่ยเฉิน", "ชื่อคน", "รอยืนยัน", "245-#13")
        glossary = _make_glossary([entry])
        output = "[#4] 北辰紫帝降临\n[#4] จักรพรรดิม่วงเป่ยเฉินจุติแล้ว"

        result = reconcile_glossary(
            glossary=glossary,
            reference_tabs={},
            chapter_num="246",
            translated_output=output,
            new_terms=[],
        )

        self.assertEqual(result.promoted_count, 1)
        self.assertEqual(result.updates[0].status, "ล็อกแล้ว")
        self.assertEqual(result.updates[0].reason, "auto_lock_repeat")
        self.assertIn("245-#13", result.updates[0].note or "")
        self.assertIn("ตอน 246", result.updates[0].note or "")

    def test_pending_from_prior_chapter_seen_in_part2_promoted(self) -> None:
        entry = GlossaryEntry("北辰紫帝", "จักรพรรดิม่วงเป่ยเฉิน", "ชื่อคน", "รอยืนยัน", "245-#13")
        glossary = _make_glossary([entry])
        new_terms = [
            GlossaryEntry("北辰紫帝", "จักรพรรดิม่วงเป่ยเฉิน", "ชื่อคน", "รอยืนยัน", "246-#8"),
            GlossaryEntry("新术语", "ศัพท์ใหม่", "ศัพท์", "รอยืนยัน", "246-#9"),
            GlossaryEntry("新术语", "ศัพท์ใหม่ซ้ำ", "ศัพท์", "รอยืนยัน", "246-#10"),
        ]

        result = reconcile_glossary(
            glossary=glossary,
            reference_tabs={},
            chapter_num="246",
            translated_output="",
            new_terms=new_terms,
        )

        self.assertEqual(result.promoted_count, 1)
        self.assertEqual(result.updates[0].source, "北辰紫帝")
        self.assertEqual(result.updates[0].status, "ล็อกแล้ว")
        # New entries filtered & deduplicated
        self.assertEqual([e.source for e in result.new_entries], ["新术语"])
        self.assertEqual(result.new_entries[0].status, "รอยืนยัน")

    def test_pending_same_chapter_rerun_is_idempotent(self) -> None:
        entry = GlossaryEntry("魔力回音", "เสียงสะท้อนเวท", "ท่า", "รอยืนยัน", "246-#14, #15, #17")
        glossary = _make_glossary([entry])
        output = "[#14] 魔力回音\n[#14] เสียงสะท้อนเวท"
        ref_tabs = {"ตอน 246": "[#14] 魔力回音\n[#14] เสียงสะท้อนเวท"}

        result = reconcile_glossary(
            glossary=glossary,
            reference_tabs=ref_tabs,
            chapter_num="246",
            translated_output=output,
            new_terms=[GlossaryEntry("魔力回音", "เสียงสะท้อนเวท", "ท่า", "รอยืนยัน", "246-#14")],
        )

        self.assertEqual(result.promoted_count, 0)
        self.assertEqual(result.overridden_count, 0)
        self.assertEqual(result.updates, [])
        self.assertEqual(result.new_entries, [])

    def test_locked_matching_docs_triggers_zero_updates_and_zero_calls(self) -> None:
        entry = GlossaryEntry("本源 / 本源之力", "แก่นแท้ / พลังต้นกำเนิด", "ศัพท์ระบบ", "ล็อกแล้ว", "ตอนที่ 236-240")
        glossary = _make_glossary([entry])
        ref_tabs = {"ตอน 246": "[#10] 吸收本源之力\n[#10] ดูดซับพลังต้นกำเนิด"}
        resolver = MagicMock(return_value={})

        result = reconcile_glossary(
            glossary=glossary,
            reference_tabs=ref_tabs,
            chapter_num="247",
            translated_output="",
            new_terms=[],
            resolve_conflicts=resolver,
        )

        resolver.assert_not_called()
        self.assertEqual(result.updates, [])
        self.assertEqual(result.promoted_count, 0)
        self.assertEqual(result.overridden_count, 0)

    def test_conflict_in_latest_10_docs_calls_resolver_once_and_overrides(self) -> None:
        pending_entry = GlossaryEntry("堕天使", "ทูตสวรรค์ตกสวรรค์", "ศัพท์", "รอยืนยัน", "246-#66")
        locked_entry = GlossaryEntry("德尔", "เดล", "ชื่อคน", "ล็อกแล้ว", "ตอนที่ 235")
        glossary = _make_glossary([pending_entry, locked_entry])
        ref_tabs = {
            "ตอน 245": "[#1] 德尔来了\n[#1] เดลมาแล้ว",
            "ตอน 246": (
                "[#2] 堕天使出现\n[#2] เทวทูตตกสวรรค์ปรากฏตัว\n"
                "[#3] 德尔说话\n[#3] เดล์พูดขึ้น"
            ),
        }

        def fake_resolve(conflicts: list[TermConflict]) -> dict[str, str]:
            return {
                "堕天使": "เทวทูตตกสวรรค์",
                "德尔": "เดล์",
            }

        resolver = MagicMock(side_effect=fake_resolve)

        result = reconcile_glossary(
            glossary=glossary,
            reference_tabs=ref_tabs,
            chapter_num="247",
            translated_output="[#2] 堕天使\n[#2] ทูตสวรรค์ตกสวรรค์",
            new_terms=[],
            resolve_conflicts=resolver,
        )

        resolver.assert_called_once()
        seen_conflicts = resolver.call_args[0][0]
        self.assertEqual([c.entry.source for c in seen_conflicts], ["堕天使", "德尔"])
        self.assertEqual(seen_conflicts[0].latest_chapter, "ตอน 246")
        self.assertEqual(result.overridden_count, 2)
        self.assertEqual(result.promoted_count, 0)
        by_source = {u.source: u for u in result.updates}
        self.assertEqual(by_source["堕天使"].thai, "เทวทูตตกสวรรค์")
        self.assertEqual(by_source["堕天使"].status, "ล็อกแล้ว")
        self.assertEqual(by_source["堕天使"].reason, "reviewed_override")
        self.assertIn("อัปเดตจาก ตอน 246", by_source["堕天使"].note or "")
        self.assertEqual(by_source["德尔"].thai, "เดล์")
        self.assertEqual(by_source["德尔"].status, "ล็อกแล้ว")

    def test_mismatch_outside_latest_10_tabs_not_overridden(self) -> None:
        entry = GlossaryEntry("魔石", "หินเวท", "ศัพท์", "ล็อกแล้ว", "ตอนที่ 246")
        glossary = _make_glossary([entry])
        ref_tabs = {"ตอน 230": "[#1] 魔石\n[#1] ศิลาเวท"}  # 11th oldest -> outside window
        for ch in range(231, 241):
            ref_tabs[f"ตอน {ch}"] = "[#1] 无关台词\n[#1] บทพูดอื่น"
        resolver = MagicMock(return_value={"魔石": "ศิลาเวท"})

        result = reconcile_glossary(
            glossary=glossary,
            reference_tabs=ref_tabs,
            chapter_num="241",
            translated_output="",
            new_terms=[],
            resolve_conflicts=resolver,
            max_ref_chapters=10,
        )

        resolver.assert_not_called()
        self.assertEqual(result.overridden_count, 0)
        self.assertEqual(result.updates, [])

    def test_deprecated_term_never_promoted_or_overridden(self) -> None:
        deprecated = GlossaryEntry("古灵人", "ชาวกู่หลิง", "ศัพท์", "เลิกใช้", "242-#1")
        glossary = _make_glossary([deprecated])
        ref_tabs = {
            "ตอน 245": "[#1] 古灵人\n[#1] เผ่ากู่หลิง",
            "ตอน 246": "[#1] 古灵人\n[#1] เผ่ากู่หลิง",
        }
        resolver = MagicMock(return_value={"古灵人": "เผ่ากู่หลิง"})

        result = reconcile_glossary(
            glossary=glossary,
            reference_tabs=ref_tabs,
            chapter_num="247",
            translated_output="[#1] 古灵人\n[#1] ชาวกู่หลิง",
            new_terms=[GlossaryEntry("古灵人", "ชาวกู่หลิง", "ศัพท์", "รอยืนยัน", "247-#1")],
            resolve_conflicts=resolver,
        )

        resolver.assert_not_called()
        self.assertEqual(result.updates, [])
        self.assertEqual(result.new_entries, [])
        self.assertEqual(result.promoted_count, 0)
        self.assertEqual(result.overridden_count, 0)

    def test_thai_only_tab_counts_hit_without_conflict(self) -> None:
        entry = GlossaryEntry("帝级", "ระดับจักรพรรดิ", "ศัพท์", "รอยืนยัน", "245-#16")
        glossary = _make_glossary([entry])
        ref_tabs = {"ตอน 246": "เขาบรรลุพลังระดับจักรพรรดิแล้วในที่สุด"}
        resolver = MagicMock(return_value={})

        result = reconcile_glossary(
            glossary=glossary,
            reference_tabs=ref_tabs,
            chapter_num="247",
            translated_output="",
            new_terms=[],
            resolve_conflicts=resolver,
        )

        resolver.assert_not_called()
        self.assertEqual(result.promoted_count, 1)
        self.assertEqual(result.updates[0].status, "ล็อกแล้ว")

    def test_replay_manga10_glossary_promotion_and_idempotency(self) -> None:
        glossary_path = Path("workspace/_session/manga-10/glossary.md")
        md_text = (
            glossary_path.read_text(encoding="utf-8")
            if glossary_path.exists()
            else _INLINE_MANGA10_GLOSSARY
        )
        entries = _parse_glossary_md(md_text)
        self.assertGreater(len(entries), 0)

        glossary = _make_glossary(entries)
        ref_tabs = {
            "ตอน 246": "[#10] 天使降临\n[#10] ทูตสวรรค์จุติ",
        }
        # Chapter 248 repeats 北辰紫帝 (prior 245-#13) and 魔力回音 (prior 246-#14)
        translated_output = (
            "[#1] 北辰紫帝现身\n"
            "[#1] จักรพรรดิม่วงเป่ยเฉินปรากฏตัว\n"
            "[#2] 魔力回音\n"
            "[#2] เสียงสะท้อนเวท\n"
        )
        resolver = MagicMock(return_value={})

        first = reconcile_glossary(
            glossary=glossary,
            reference_tabs=ref_tabs,
            chapter_num="248",
            translated_output=translated_output,
            new_terms=[],
            resolve_conflicts=resolver,
        )

        resolver.assert_not_called()
        promoted_sources = {u.source for u in first.updates if u.reason == "auto_lock_repeat"}
        self.assertIn("北辰紫帝", promoted_sources)
        self.assertIn("魔力回音", promoted_sources)
        self.assertEqual(first.overridden_count, 0)

        # Re-run after applying updates -> strictly idempotent (0 updates, 0 resolver calls)
        applied_glossary = _make_glossary(_apply_updates(entries, first.updates))
        second = reconcile_glossary(
            glossary=applied_glossary,
            reference_tabs=ref_tabs,
            chapter_num="248",
            translated_output=translated_output,
            new_terms=[],
            resolve_conflicts=resolver,
        )

        resolver.assert_not_called()
        self.assertEqual(second.updates, [])
        self.assertEqual(second.promoted_count, 0)
        self.assertEqual(second.overridden_count, 0)


if __name__ == "__main__":
    unittest.main()
