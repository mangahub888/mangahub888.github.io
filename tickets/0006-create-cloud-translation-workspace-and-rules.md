# 0006: Create Cloud Translation Workspace & Unified Rules

**Goal:** Establish a unified, cloud-first translation workspace (`workspace/`) with shared translation/workflow rules and per-title character/memory folders.
**Scope & Objective:** Create `workspace/rules/translation-rule.md` and `workspace/rules/workflow-rule.md` (one shared rule set for all titles) and scaffold the first manhua title folder `workspace/jobless-player-slays-gods/` with `meta.json`, `glossary.md`, `memory.md`, and `chapters/`.
**Blocked by:** None (can start immediately)
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Create unified `workspace/rules/translation-rule.md` and `workspace/rules/workflow-rule.md` aligned with `tools/translator/rules.py` (Verify -> `/scrutinize` -> `ship` -> commit)
- [x] Slice 2: Scaffold first title folder `workspace/jobless-player-slays-gods/` (`meta.json`, `glossary.md`, `memory.md`, `chapters/.gitkeep`) (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `workspace/rules/translation-rule.md` defines shared Mode A (modern) / Mode B (wuxia) rules, pronoun/glossary locking, and output format
- [x] `workspace/rules/workflow-rule.md` defines the exact step-by-step workflow: load shared rules -> load title `glossary.md` & `memory.md` -> translate chapter -> update character/glossary & rolling memory -> optional Google Docs/Drive sync
- [x] `workspace/jobless-player-slays-gods/` exists with valid `meta.json`, structured `glossary.md`, `memory.md`, and `chapters/.gitkeep`
- [x] Every task slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** Translation rules and per-title character memory needed a cloud-first workspace structure where one shared rule set governs all titles while each title maintains its own character glossary and rolling memory folder.
- **Solution:** Created unified `workspace/rules/translation-rule.md` and `workspace/rules/workflow-rule.md` (Slice 1, `c8b3f2f`), and scaffolded the first title folder `workspace/jobless-player-slays-gods/` (`meta.json`, `glossary.md`, `memory.md`, `chapters/.gitkeep`) (Slice 2).
- **Evidence:** Validated `meta.json` structure and verified alignment with `tools/translator/rules.py`.
