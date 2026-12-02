# 0011: Enforce Thousand-Separator Commas in Translation Rules

**Goal:** Ensure all 4+ digit numbers (including status window values) consistently use thousand-separator commas in translated output.
**Scope & Objective:** Update Rule #9 in `tools/translator/rules.py` and `workspace/rules/translation-rule.md` to mandate commas for all 4+ digit numbers (e.g., `2,000`, `4,000`, `5,000 แต้ม`).
**Blocked by:** None (can start immediately)
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Update Rule #9 in `tools/translator/rules.py` and `workspace/rules/translation-rule.md` to enforce thousand-separator commas for 4+ digit numbers (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `tools/translator/rules.py` Rule #9 explicitly requires commas for 4+ digit numbers including status windows
- [x] `workspace/rules/translation-rule.md` Rule #9 matches `tools/translator/rules.py`
- [x] Slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** Chapter 9 translation output formatted 4-digit status window numbers without commas (`4000`, `2400`, `2000`) despite Rule #9 showing `5,000 แต้ม`.
- **Solution:** Updated Rule #9 in `tools/translator/rules.py` and `workspace/rules/translation-rule.md` to mandate thousand-separator commas for all 4+ digit numbers including status windows.
- **Evidence:** Verified against `translated_output/9(ชั่วคราว ห้ามใช้ลงคำ).txt` lines 277 & 292 and synced both rule files.
