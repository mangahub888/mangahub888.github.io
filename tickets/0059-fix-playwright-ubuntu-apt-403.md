# Ticket 0059: Fix Playwright GitHub Actions APT 403 on Ubuntu Runner

- **Status:** done
- **Owner:** @coordinator
- **Created:** 2026-12-21
- **Blocked by:** none

**Goal:** Fix `playwright install --with-deps chromium` failing with `403 Forbidden` from `https://packages.microsoft.com/ubuntu/26.04/prod resolute InRelease` on GitHub Actions `ubuntu-latest` runners across all Playwright workflows.

**Scope & Objective:**
- `.github/workflows/auto_raw_tracker.yml`: Pin `runs-on: ubuntu-24.04` and remove `/etc/apt/sources.list.d/microsoft*.list` and `microsoft*.sources` before `playwright install --with-deps chromium`.
- `.github/workflows/kuaikan_auto_purchaser.yml`: Same fix.
- `.github/workflows/readrealm_tracker.yml`: Same fix.

## Task Slices & Micro-Commit Checklist
- [x] Update the 3 Playwright workflow files.
- [x] Validate YAML syntax across all 3 files.
- [x] Local scrutinize (`@verifier` verdict: `ship`) and commit on `main` (push & live runner trigger await explicit user approval).

## Acceptance Criteria
1. [x] All 3 Playwright workflows pin `runs-on: ubuntu-24.04` and strip Microsoft APT sources before `playwright install --with-deps chromium`.
2. [x] YAML validation passes for all 3 workflow files.
3. [ ] Triggered `Auto Raw Tracker Pipeline` run passes Step `Install Dependencies` with exit code `0` (pending user approval to push to `origin main`).

## Resolution / Notes
- `@coder-ci` applied surgical `+2/-1` edits to all 3 workflows in linked worktree `D:\new backend\.worktrees\ticket-0059`, landed to main working tree.
- `@verifier` passed independent `yaml.safe_load`, full `.github/workflows/` scan, and outsider `scrutinize` (`verdict: ship`).
