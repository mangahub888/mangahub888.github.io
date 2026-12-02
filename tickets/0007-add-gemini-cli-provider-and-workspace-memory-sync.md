# 0007: Ephemeral Session Translator with Gemini CLI & Dedicated Memory Drive Folder

**Goal:** Enable zero-cost local translation using Gemini CLI (Google AI Pro OAuth quota) with an ephemeral local session (`workspace/_session/`) that pulls/pushes per-title `.md` memory (`glossary.md`, `memory.md`) from the dedicated Google Drive folder (`1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`) and keeps the GitHub repo clean.
**Scope & Objective:**
- Keep GitHub repo clean: remove static title folder from git, add `workspace/_session/` to `.gitignore`, and document the dedicated Memory Drive Folder (`1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`) in `workspace/rules/workflow-rule.md`.
- Add `provider="gemini-cli"` backend to `tools/translator/engine.py` (invoking `gemini -p` via subprocess).
- Add ephemeral session manager (`tools/translator/session.py` + CLI flags) to `pull` `.md` memory from the Memory Drive Folder + OCR `.txt` from the Chapter Drive Folder, `translate` via `gemini-cli`, and `push` updated `.md` + translated `.txt` back to their respective Drive folders, then clean up `workspace/_session/`.
**Blocked by:** 0006
**Status:** ready-for-agent

## Task Slices & Micro-Commit Checklist

- [x] Slice 1: Clean static title folder from git, add `workspace/_session/` to `.gitignore`, and update `workspace/rules/workflow-rule.md` with the ephemeral session flow & Memory Drive Folder ID `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ` (Verify -> `/scrutinize` -> `ship` -> commit)
- [x] Slice 2: Add `provider="gemini-cli"` backend to `tools/translator/engine.py` invoking `gemini -p` via subprocess with clean error handling and unit test (Verify -> `/scrutinize` -> `ship` -> commit)
- [ ] Slice 3: Add ephemeral session helper (`tools/translator/session.py`) and wire `--provider gemini-cli` + `--memory-folder-id` (default `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ`) in `tools/translator/cli.py` to pull -> translate -> push & clean `workspace/_session/` (Verify -> `/scrutinize` -> `ship` -> commit)

## Acceptance Criteria

- [ ] `workspace/_session/` is gitignored and no per-title `.md` files remain tracked in git
- [ ] `TranslationEngine(provider="gemini-cli")` invokes `gemini` CLI cleanly and returns translated output (unit-tested with mock subprocess)
- [ ] Ephemeral session flow pulls `.md` memory from Drive folder `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ` into `workspace/_session/<slug>/`, translates, pushes updated `.md` back to `1OW4EZVzOjWXzXCIP_muL1rgxbqel_iRJ` and translated `.txt` to the chapter folder, then deletes `workspace/_session/<slug>/`
- [ ] Existing `--provider api` path remains backward-compatible
- [ ] Every task slice verified, passed pre-commit scrutiny (`/scrutinize` -> `ship`), and micro-committed immediately

## Resolution / Notes

{Populated upon completion}
