"""CLI entrypoint for Gemini API Auto-Translation (GitHub Actions & Local)."""

from __future__ import annotations

import argparse
import logging
import re
import sys
from pathlib import Path

from .context_store import extract_recent_tail, load_context, save_context
from .engine import GeminiTranslatorEngine, parse_part2_new_terms
from .gdocs_client import (
    GoogleWorkspaceClient,
    extract_doc_id,
    extract_folder_id,
)
from .glossary_reconciler import reconcile_glossary
from .rules import detect_style_mode, normalize_style_mode_setting
from .session import (
    read_locked_mode,
    write_locked_mode,
    DEFAULT_MEMORY_FOLDER_ID,
    append_chapter_memory,
    pull_session,
    push_and_clean_session,
    sync_glossary_md,
    update_synopsis_md,
)

TEMP_OUTPUT_SUFFIX = "(ชั่วคราว ห้ามใช้ลงคำ).txt"


def configure_translator_logging(level: int = logging.INFO) -> None:
    """Configure the tools.translator logger for clean console output without noisy root loggers."""
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    pkg_logger = logging.getLogger("tools.translator")
    pkg_logger.setLevel(level)
    pkg_logger.propagate = False
    if pkg_logger.handlers:
        for handler in pkg_logger.handlers:
            if isinstance(handler, logging.StreamHandler):
                handler.setStream(sys.stdout)
    else:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(logging.Formatter("%(message)s"))
        pkg_logger.addHandler(handler)


def natural_sort_key(path: Path) -> list[int | str]:
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", path.name)]


def infer_chapter_num(filename: str, fallback: str = "") -> str:
    if fallback and fallback.strip():
        return fallback.strip()
    stem = Path(filename).stem.strip()
    if re.search(r"prompt\d*[\s_-]*tempt", stem, re.IGNORECASE):
        m_ch = re.search(r"(?:ch(?:apter)?|ตอน(?:ที่)?)[\s_.-]*(\d+(?:\.\d+)?)", stem, re.IGNORECASE)
        return m_ch.group(1) if m_ch else ""
    if re.fullmatch(r"prompt\d*", stem, re.IGNORECASE):
        return ""
    m = re.search(r"(\d+(?:\.\d+)?)", filename)
    return m.group(1) if m else stem


def build_output_filename(chapter_num: str) -> str:
    return f"{chapter_num}{TEMP_OUTPUT_SUFFIX}"


def _matches_chapter_tab(tab_title: str, chapter_num: str) -> bool:
    target = (chapter_num or "").strip()
    if not target:
        return False
    title = (tab_title or "").strip()
    if title == target:
        return True
    m = re.search(r"(\d+(?:\.\d+)?)", title)
    if m and m.group(1) == target:
        return True
    return False


def select_glossary_target_tabs(
    ref_tabs: dict[str, str],
    chapter_num: str = "",
    max_chapters: int = 10,
) -> dict[str, str]:
    """Select latest up to `max_chapters` reference tabs, keeping `chapter_num` tab if matched."""
    if not ref_tabs:
        return {}
    items = list(ref_tabs.items())
    if max_chapters <= 0 or len(items) <= max_chapters:
        return dict(items)

    latest_keys = {k for k, _ in items[-max_chapters:]}
    matched_key: str | None = None
    if chapter_num and chapter_num.strip():
        for k, _ in reversed(items):
            if _matches_chapter_tab(k, chapter_num):
                matched_key = k
                break

    if matched_key and matched_key not in latest_keys:
        # Keep the matched chapter plus the latest (max_chapters - 1) tabs in original order.
        keep = {k for k, _ in items[-(max_chapters - 1) :]} if max_chapters > 1 else set()
        keep.add(matched_key)
        return {k: v for k, v in items if k in keep}

    return dict(items[-max_chapters:])


def run_glossary_update(
    gws: GoogleWorkspaceClient,
    engine: GeminiTranslatorEngine,
    doc_id: str,
    ref_tabs_arg: str = "",
    chapter_num: str = "",
    session_slug: str = "",
    memory_folder_id: str = DEFAULT_MEMORY_FOLDER_ID,
    max_chapters: int = 10,
) -> int:
    """Extract new terms from target Docs tabs, reconcile Tab 1 Glossary, and sync glossary.md."""
    print(f"📖 [Glossary-Only] Checking Tab 1 Glossary in Google Doc: {doc_id}")
    glossary = gws.read_glossary(doc_id)
    ref_tabs = gws.read_reference_tabs(doc_id, ref_tabs_arg)

    if not ref_tabs:
        print("ℹ️ [Glossary-Only] No reference tabs found — nothing to update.")
        return 0

    selected_tabs = select_glossary_target_tabs(
        ref_tabs, chapter_num=chapter_num, max_chapters=max_chapters
    )
    print(
        f"🔍 [Glossary-Only] Extracting candidate terms from {len(selected_tabs)} tab(s): "
        f"{', '.join(selected_tabs.keys())}"
    )
    extracted = engine.extract_glossary_from_references(
        selected_tabs, max_chapters=max_chapters
    )

    if glossary.is_bootstrap_needed:
        gws.write_glossary_table(doc_id, extracted)
        print(
            f"✅ [Glossary-Only] Bootstrapped Tab 1 Glossary with {len(extracted)} term(s)."
        )
        glossary = gws.read_glossary(doc_id)
    else:
        reconcile = reconcile_glossary(
            glossary=glossary,
            reference_tabs=ref_tabs,
            chapter_num=chapter_num or "",
            translated_output="",
            new_terms=extracted,
            resolve_conflicts=engine.extract_reviewed_thai_terms,
        )
        glossary_changed = False
        if reconcile.updates and glossary.has_table:
            updated_rows = gws.update_glossary_rows(doc_id, reconcile.updates)
            if updated_rows:
                glossary_changed = True
                print(
                    f"🔒 [Glossary-Only] Updated {updated_rows} row(s) "
                    f"(promoted={reconcile.promoted_count}, overridden={reconcile.overridden_count})"
                )
        if reconcile.new_entries:
            if not glossary.has_table:
                gws.write_glossary_table(doc_id, reconcile.new_entries)
                print(
                    f"📝 [Glossary-Only] Created Tab 1 Glossary table with "
                    f"{len(reconcile.new_entries)} new pending term(s)"
                )
                glossary_changed = True
            else:
                added = gws.append_glossary_rows(doc_id, reconcile.new_entries)
                print(
                    f"📝 [Glossary-Only] Appended {added} new pending term(s) to Tab 1 Glossary"
                )
                if added:
                    glossary_changed = True
        if glossary_changed:
            glossary = gws.read_glossary(doc_id)
        else:
            print("ℹ️ [Glossary-Only] Glossary already up to date (no changes needed).")

    if session_slug:
        mem_folder = extract_folder_id(memory_folder_id)
        session_dir = pull_session(
            gws.drive,
            slug=session_slug,
            memory_folder_id=mem_folder,
        )
        try:
            sync_glossary_md(session_dir, glossary)
            print(f"🔄 [Glossary-Only] Synced glossary.md in {session_dir}")
        finally:
            uploaded = push_and_clean_session(
                gws.drive,
                slug=session_slug,
                session_dir=session_dir,
                memory_folder_id=mem_folder,
            )
            print(
                f"☁️ [Glossary-Only] Pushed {uploaded} to Memory Drive folder and cleaned {session_dir}"
            )

    return 0


def main(argv: list[str] | None = None) -> int:
    configure_translator_logging()
    parser = argparse.ArgumentParser(description="Gemini API Manga/Novel Auto-Translator")
    parser.add_argument("--doc-url", required=True, help="Google Docs Reference URL or ID (Tab 1 = Glossary)")
    parser.add_argument("--ref-tabs", default="", help="Comma-separated reference tab names (optional)")
    parser.add_argument("--folder-id", default="", help="Google Drive source folder ID or URL")
    parser.add_argument("--input", default="", help="Local .txt file or directory of .txt files")
    parser.add_argument("--chapter-num", default="", help="Chapter number (e.g. 158)")
    parser.add_argument("--mode", default="auto", help="Style mode: auto (scan latest 10 chapters), modern (Mode A), or wuxia (Mode B)")
    parser.add_argument("--model", default="", help="Gemini model ID (overrides GEMINI_MODEL env)")
    parser.add_argument("--effort", default="", help="Optional reasoning effort passed to Antigravity CLI (--effort)")
    parser.add_argument("--provider", default="api", choices=["api", "antigravity"], help="LLM backend: api or antigravity (default: api)")
    parser.add_argument("--batch-size", type=int, default=80, help="Max [#n] balloons per batch before splitting (default: 80)")
    parser.add_argument("--passes", type=int, choices=[1, 2], default=1, help="Translation passes: 1 (default) or 2 (add whole-chapter polish)")
    parser.add_argument("--translate-temp", type=float, default=0.2, help="Sampling temperature for Pass 1 translation (API provider only, default: 0.2)")
    parser.add_argument("--polish-temp", type=float, default=0.4, help="Sampling temperature for Pass 2 polish (API provider only, default: 0.4)")
    parser.add_argument("--glossary-only", action="store_true", help="Extract/reconcile Tab 1 Glossary from Docs tabs and sync glossary.md without translating")
    parser.add_argument("--session-slug", default="", help="Ephemeral session title slug (pulls/pushes .md memory from Drive and cleans up)")
    parser.add_argument("--memory-folder-id", default=DEFAULT_MEMORY_FOLDER_ID, help="Google Drive folder ID for per-title .md memory")
    parser.add_argument("--output-dir", default="./translated_output", help="Local output directory")
    parser.add_argument("--google-access-token", default="", help="OAuth Bearer token from GAS")
    parser.add_argument("--service-account", default="", help="Service Account JSON string or file path")
    parser.add_argument("--no-upload", action="store_true", help="Skip uploading translated .txt to Drive")
    args = parser.parse_args(argv)

    doc_id = extract_doc_id(args.doc_url)
    folder_id = extract_folder_id(args.folder_id) if args.folder_id else ""

    gws = GoogleWorkspaceClient(
        google_access_token=args.google_access_token or None,
        service_account_json=args.service_account or None,
    )
    engine = GeminiTranslatorEngine(
        model=args.model or None,
        provider=args.provider,
        effort=args.effort or None,
    )

    if args.glossary_only:
        return run_glossary_update(
            gws=gws,
            engine=engine,
            doc_id=doc_id,
            ref_tabs_arg=args.ref_tabs,
            chapter_num=args.chapter_num,
            session_slug=args.session_slug,
            memory_folder_id=args.memory_folder_id,
        )

    print(f"📖 Checking Tab 1 Glossary in Google Doc: {doc_id}")
    glossary = gws.read_glossary(doc_id)
    ref_tabs = gws.read_reference_tabs(doc_id, args.ref_tabs)

    # Case ก: Tab 1 has no Glossary table or is empty/header-only
    if glossary.is_bootstrap_needed:
        if not ref_tabs:
            print(
                "ℹ️ แท็บแรกยังไม่มี Glossary และยังไม่มีตอนอ้างอิง (เรื่องใหม่) — เริ่มแปลด้วย Glossary ว่าง"
            )
        else:
            print(f"🔍 Case ก: Extracting Glossary from {len(ref_tabs)} reference tab(s): {', '.join(ref_tabs.keys())}")
            extracted = engine.extract_glossary_from_references(ref_tabs)
            gws.write_glossary_table(doc_id, extracted)
            print(
                f"✅ ดึงคำศัพท์มา {len(extracted)} คำ จากตอน {', '.join(ref_tabs.keys())} "
                "ลงแท็บแรกเรียบร้อยแล้ว ให้กดยืนยันการแก้ไข ตรวจรายการสถานะรอยืนยัน แล้วรันอีกครั้งได้เลย"
            )
            return 0

    # Case ข: Translate
    print(
        f"✅ Case ข: Loaded Glossary ({len(glossary.locked)} locked, "
        f"{len(glossary.pending)} pending, {len(glossary.deprecated)} deprecated)"
    )

    jobs: list[tuple[str, str]] = []  # (chapter_num, source_text)
    if args.input:
        inp = Path(args.input)
        if inp.is_dir():
            for p in sorted(inp.glob("*.txt"), key=natural_sort_key):
                if TEMP_OUTPUT_SUFFIX in p.name:
                    continue
                ch = infer_chapter_num(p.name)
                if not ch:
                    print(
                        f"❌ Cannot infer chapter number from '{p.name}'. Please provide --chapter-num.",
                        file=sys.stderr,
                    )
                    return 1
                jobs.append((ch, p.read_text(encoding="utf-8")))
        else:
            ch = infer_chapter_num(inp.name, args.chapter_num)
            if not ch:
                print(
                    f"❌ Cannot infer chapter number from '{inp.name}'. Please provide --chapter-num.",
                    file=sys.stderr,
                )
                return 1
            jobs.append((ch, inp.read_text(encoding="utf-8")))
    elif folder_id:
        src_name, src_text = gws.download_source_txt_from_folder(folder_id, args.chapter_num or None)
        ch = infer_chapter_num(src_name, args.chapter_num)
        if not ch:
            print(
                f"❌ Cannot infer chapter number from '{src_name}'. Please provide --chapter-num.",
                file=sys.stderr,
            )
            return 1
        print(f"📥 Downloaded source OCR text from Drive: {src_name} (Chapter {ch})")
        jobs.append((ch, src_text))
    else:
        print("❌ Must provide either --folder-id or --input.", file=sys.stderr)
        return 1

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    ctx = load_context(doc_id)

    session_dir: Path | None = None
    if args.session_slug:
        session_dir = pull_session(
            gws.drive,
            slug=args.session_slug,
            memory_folder_id=extract_folder_id(args.memory_folder_id),
        )
        print(f"Pulled ephemeral session from Drive: {session_dir}")

    requested_mode = normalize_style_mode_setting(args.mode)
    if requested_mode in ("modern", "wuxia"):
        effective_mode = requested_mode
        if session_dir is not None and read_locked_mode(session_dir) != effective_mode:
            write_locked_mode(session_dir, effective_mode, 0)
            print(f"Synced Mode.md to explicit style mode '{effective_mode}'")
    else:
        locked_mode = read_locked_mode(session_dir) if session_dir is not None else None
        if locked_mode:
            effective_mode = locked_mode
            print(f"Loaded locked style mode from Mode.md: '{effective_mode}'")
        else:
            detected, stats = detect_style_mode(
                reference_tabs=ref_tabs,
                glossary_terms=[e.thai for e in glossary.locked],
                max_chapters=10,
            )
            effective_mode = detected
            print(
                f"Auto-detected style mode: '{effective_mode}' "
                f"(scanned {stats['chapters_scanned']} ref chapter(s); "
                f"wuxia={stats['wuxia']}, modern={stats['modern']})"
            )
            if session_dir is not None and stats["chapters_scanned"] >= 5:
                write_locked_mode(session_dir, effective_mode, stats["chapters_scanned"])
                print(f"Saved locked Mode.md ({effective_mode}) for future runs")

    try:
        for chapter_num, source_text in jobs:
            print(
                f"🚀 Translating Chapter {chapter_num} using model '{engine.model}' "
                f"(mode={effective_mode} (arg={args.mode}))..."
            )
            translated = engine.translate_chapter(
                source_text=source_text,
                chapter_num=chapter_num,
                glossary=glossary,
                reference_tabs=ref_tabs,
                rolling_context=ctx,
                mode=effective_mode,
                characters_profile=(
                    (session_dir / "characters.md").read_text(encoding="utf-8")
                    if session_dir is not None and (session_dir / "characters.md").exists()
                    else ""
                ),
                synopsis_md=(
                    (session_dir / "เรื่องย่อ.md").read_text(encoding="utf-8")
                    if session_dir is not None and (session_dir / "เรื่องย่อ.md").exists()
                    else ""
                ),
                memory_md=(
                    (session_dir / "memory.md").read_text(encoding="utf-8")
                    if session_dir is not None and (session_dir / "memory.md").exists()
                    else ""
                ),
                glossary_md=(
                    (session_dir / "glossary.md").read_text(encoding="utf-8")
                    if session_dir is not None and (session_dir / "glossary.md").exists()
                    else ""
                ),
                batch_size=args.batch_size,
                passes=args.passes,
                translate_temperature=args.translate_temp,
                polish_temperature=args.polish_temp,
            )

            out_name = build_output_filename(chapter_num)
            out_path = out_dir / out_name
            out_path.write_text(translated + "\n", encoding="utf-8")
            print(f"💾 Saved local output: {out_path}")

            if folder_id and not args.no_upload:
                file_id = gws.upload_txt_to_folder(folder_id, out_name, translated + "\n")
                print(f"☁️ Uploaded to source Drive folder: {out_name} (id={file_id})")

            # Reconcile Tab 1 Glossary (auto-lock repeated terms, resolve latest-10 Docs conflicts, append new pending terms)
            new_terms = parse_part2_new_terms(translated, chapter_num)
            reconcile = reconcile_glossary(
                glossary=glossary,
                reference_tabs=ref_tabs,
                chapter_num=chapter_num,
                translated_output=translated,
                new_terms=new_terms,
                resolve_conflicts=engine.extract_reviewed_thai_terms,
            )
            glossary_changed = False
            if reconcile.updates and glossary.has_table:
                updated_rows = gws.update_glossary_rows(doc_id, reconcile.updates)
                if updated_rows:
                    glossary_changed = True
                    print(
                        f"🔒 Reconciled Tab 1 Glossary: updated {updated_rows} row(s) "
                        f"(promoted={reconcile.promoted_count}, overridden={reconcile.overridden_count})"
                    )
            if reconcile.new_entries:
                if not glossary.has_table:
                    gws.write_glossary_table(doc_id, reconcile.new_entries)
                    print(f"📝 Created Tab 1 Glossary table with {len(reconcile.new_entries)} new pending term(s)")
                    glossary_changed = True
                else:
                    added = gws.append_glossary_rows(doc_id, reconcile.new_entries)
                    print(f"📝 Appended {added} new pending term(s) to Tab 1 Glossary")
                    if added:
                        glossary_changed = True
            if glossary_changed:
                glossary = gws.read_glossary(doc_id)

            # Update Rolling Context
            ctx.summary = engine.update_rolling_summary(ctx.summary, chapter_num, translated, glossary=glossary)
            ctx.recent_tail = extract_recent_tail(translated, max_bubbles=15)
            ctx.last_chapter = chapter_num
            state_path = save_context(ctx)
            print(f"🧠 Updated Rolling Context: {state_path}")
            if session_dir is not None:
                append_chapter_memory(session_dir, chapter_num, ctx.summary)
                sync_glossary_md(session_dir, glossary)
                update_synopsis_md(session_dir, chapter_num, ctx.summary)
                char_path = session_dir / "characters.md"
                existing_chars = char_path.read_text(encoding="utf-8") if char_path.exists() else ""
                updated_chars = engine.update_characters_profile(
                    existing_chars, chapter_num, translated, glossary=glossary
                )
                char_path.write_text(updated_chars.strip() + "\n", encoding="utf-8")
                print(f"Updated Character Profiles (with gender): {char_path}")

    finally:
        if session_dir is not None and args.session_slug:
            uploaded = push_and_clean_session(
                gws.drive,
                slug=args.session_slug,
                session_dir=session_dir,
                memory_folder_id=extract_folder_id(args.memory_folder_id),
            )
            print(f"Pushed {uploaded} to Memory Drive folder and cleaned {session_dir}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
