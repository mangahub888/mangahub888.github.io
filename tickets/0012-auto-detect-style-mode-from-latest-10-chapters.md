# 0012: Auto-Detect Style Mode (modern/wuxia) from Latest 10 Reference Chapters

**Goal:** Automatically detect whether a title uses `modern` (Mode A) or `wuxia` (Mode B) by scanning up to the latest 10 reference chapters from Google Docs + locked Glossary, so users never need to manually specify `--mode`.
**Scope & Objective:**
- Add `detect_style_mode(reference_tabs, glossary_terms)` in `tools/translator/rules.py` (scanning up to the latest 10 reference chapters + locked Glossary).
- Update `tools/translator/engine.py` to support `mode="auto"` (calling `detect_style_mode`) and keep up to the latest 10 reference tabs in the prompt.
- Change `--mode` default in `tools/translator/cli.py` from `"modern"` to `"auto"`.
**Blocked by:** None (can start immediately)
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Implement `detect_style_mode` (10-chapter scan) in `tools/translator/rules.py`, wire `mode="auto"` in `tools/translator/engine.py` & `tools/translator/cli.py`, and verify with unit tests (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `detect_style_mode` returns `"wuxia"` on wuxia reference chapters (`ข้า`, `เจ้า`, `ท่าน`, `ขอรับ`, `เจ้าค่ะ`, `ลมปราณ`, `จอมยุทธ์`) and `"modern"` on modern chapters (`ผม`, `ครับ`, `เลเวล`, `ดันเจี้ยน`, `สกิล`)
- [x] `tools/translator/cli.py` defaults `--mode` to `"auto"`
- [x] `engine.py` passes up to the latest 10 reference tabs to the prompt and logs the auto-detected mode
- [x] Slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** `--mode` previously defaulted to `"modern"` without inspecting previous reference chapters to confirm whether the title is modern or wuxia.
- **Solution:** Added `detect_style_mode` (scanning up to the latest 10 reference chapters + locked Glossary) in `tools/translator/rules.py`, wired `mode="auto"` and latest-10-chapter slicing in `tools/translator/engine.py`, and switched `--mode` default to `"auto"` in `tools/translator/cli.py`.
- **Evidence:** Unit tests verified `wuxia` detection (14 tabs -> scanned 10) and `modern` detection (5 tabs -> scanned 5).
