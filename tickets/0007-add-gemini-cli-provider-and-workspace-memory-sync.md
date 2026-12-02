# 0007: Ephemeral Session Translator with Gemini CLI & Dedicated Memory Drive Folder

**Goal:** Enable zero-cost local translation using Gemini CLI (Google AI Pro OAuth quota) with an ephemeral local session (`workspace/_session/`) that pulls/pushes per-title `.md` memory (`glossary.md`, `memory.md`) from the dedicated Google Drive folder (`1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`) and keeps the GitHub repo clean.
**Scope & Objective:**
- Keep GitHub repo clean: remove static title folder from git, add `workspace/_session/` to `.gitignore`, and document the dedicated Memory Drive Folder (`1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`) in `workspace/rules/workflow-rule.md`.
- Add `provider="gemini-cli"` backend to `tools/translator/engine.py` (invoking `gemini -p` via subprocess).
- Add ephemeral session manager (`tools/translator/session.py` + CLI flags) to `pull` `.md` memory from the Memory Drive Folder + OCR `.txt` from the Chapter Drive Folder, `translate` via `gemini-cli`, and `push` updated `.md` + translated `.txt` back to their respective Drive folders, then clean up `workspace/_session/`.
**Blocked by:** 0006
**Status:** done

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Clean static title folder from git, add `workspace/_session/` to `.gitignore`, and update `workspace/rules/workflow-rule.md` with the ephemeral session flow & Memory Drive Folder ID `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ` (Verify -> `/scrutinize` -> `ship` -> commit)
- [x] Slice 2: Add `provider="gemini-cli"` backend to `tools/translator/engine.py` invoking `gemini -p` via subprocess with clean error handling and unit test (Verify -> `/scrutinize` -> `ship` -> commit)
- [x] Slice 3: Add ephemeral session helper (`tools/translator/session.py`) and wire `--provider gemini-cli` + `--memory-folder-id` (default `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`) in `tools/translator/cli.py` to pull -> translate -> push & clean `workspace/_session/` (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [x] `workspace/_session/` is gitignored and no per-title `.md` files remain tracked in git
- [x] `TranslationEngine(provider="gemini-cli")` invokes `gemini` CLI cleanly and returns translated output (unit-tested with mock subprocess)
- [x] Ephemeral session flow pulls `.md` memory from Drive folder `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ` into `workspace/_session/<slug>/`, translates, pushes updated `.md` back to `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ` and translated `.txt` to the chapter folder, then deletes `workspace/_session/<slug>/`
- [x] Existing `--provider api` path remains backward-compatible
- [x] Every task slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

- **Problem Encountered:** Gemini Developer API Free Tier quota (`429`) and high demand (`503`) blocked CI translation, while keeping per-title `.md` memory in git would bloat the repo.
- **Solution:** Implemented Ephemeral Session pattern (`workspace/_session/` in `.gitignore`, dedicated Memory Drive Folder `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`), added `provider="gemini-cli"` to `tools/translator/engine.py` (invoking `gemini -p` via stdin subprocess using personal Google AI Pro OAuth quota), and created `tools/translator/session.py` wired into `tools/translator/cli.py` (`--provider`, `--session-slug`, `--memory-folder-id`).
- **Evidence:** Unit tests passed for `GeminiTranslatorEngine(provider="gemini-cli")` (mock subprocess) and `session.py` (`append_chapter_memory` + `push_and_clean_session` Drive upload & local cleanup); `python -m tools.translator.cli --help` verified.
