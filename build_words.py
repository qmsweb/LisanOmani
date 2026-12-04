#!/usr/bin/env python3
"""توليد صفحات المفردات الثابتة في word/<id>/index.html.

يقرأ data/dialect.json (مكتبة Python القياسية فقط) ويعيد التوليد بأمان:
- ينشئ صفحة لكل مفردة.
- يحذف المجلدات القديمة التي لم تبقَ لها مفردة في البيانات.
- إعادة التشغيل لا تغيّر الناتج ولا تكرّر الآثار.
"""

from __future__ import annotations

import html
import json
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent
DATA_FILE = ROOT / "data" / "dialect.json"
WORDS_DIR = ROOT / "word"

SITE_URL = "https://lisanomani.basirah.me"
SITE_NAME = "اللسان العماني"

SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")

SOURCES: dict = {}


def esc(value: object) -> str:
    """تهريب نص للاستخدام في HTML (نصًا أو داخل سمة)."""
    return html.escape("" if value is None else str(value), quote=True)


def one_line(value: object) -> str:
    return re.sub(r"\s+", " ", "" if value is None else str(value)).strip()


def json_ld_script(payload: dict) -> str:
    """JSON-LD آمن عند تضمينه داخل <script>."""
    raw = json.dumps(payload, ensure_ascii=False, indent=2)
    raw = (
        raw.replace("<", "\\u003c")
        .replace(">", "\\u003e")
        .replace("&", "\\u0026")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )
    return raw


def render_page(entry: dict, previous: dict | None, following: dict | None) -> str:
    word = one_line(entry.get("word"))
    meaning = one_line(entry.get("meaning"))
    example = one_line(entry.get("example"))
    region = one_line(entry.get("region"))
    origin = one_line(entry.get("origin"))
    page = one_line(entry.get("page"))
    note = one_line(entry.get("note"))
    source_key = one_line(entry.get("source"))
    source_info = SOURCES.get(source_key, {})
    source_text = one_line(source_info.get("short") or source_info.get("author") or source_key)
    if source_text and page:
        source_text = f"{source_text}، ص {page}"
    entry_id = str(entry["id"])

    canonical = f"{SITE_URL}/word/{quote(entry_id)}/"
    page_title = f"«{word}» — {SITE_NAME}"
    description = f"{meaning} — {origin}" if origin and meaning else (meaning or f"مفردة من {SITE_NAME}.")
    og_title = page_title

    note_html = ""
    if note:
        note_html = f"""
          <div class="word-block">
            <h2 class="word-label">ملاحظة</h2>
            <p class="word-note">{esc(note)}</p>
          </div>"""

    example_html = ""
    if example:
        example_html = f"""
          <div class="word-block">
            <h2 class="word-label">الشاهد</h2>
            <blockquote class="word-example">{esc(example)}</blockquote>
          </div>"""

    source_html = ""
    if source_text:
        source_html = (
            f'\n\n          <p class="word-source">المصدر: {esc(source_text)}</p>'
        )

    share_text = f"«{word}» — {SITE_NAME}\n{canonical}"
    whatsapp_href = "https://wa.me/?text=" + quote(share_text, safe="")

    def nav_link(item: dict | None, rel: str) -> str:
        if not item:
            return '<span class="word-nav-spacer" aria-hidden="true"></span>'
        item_id = str(item["id"])
        item_word = one_line(item.get("word"))
        label = "السابقة" if rel == "prev" else "التالية"
        arrow = "›" if rel == "prev" else "‹"
        if rel == "prev":
            word_html = (
                f'<span class="word-nav-arrow" aria-hidden="true">{arrow}</span>'
                f'<span class="word-nav-text">{esc(item_word)}</span>'
            )
        else:
            word_html = (
                f'<span class="word-nav-text">{esc(item_word)}</span>'
                f'<span class="word-nav-arrow" aria-hidden="true">{arrow}</span>'
            )
        return (
            f'<a class="word-nav-link" rel="{rel}" href="../{quote(item_id)}/">'
            f'<span class="word-nav-label">{label}</span>'
            f'<span class="word-nav-word">{word_html}</span>'
            f"</a>"
        )

    prev_html = nav_link(previous, "prev")
    next_html = nav_link(following, "next")

    json_ld_payload = {
        "@context": "https://schema.org",
        "@type": "DefinedTerm",
        "name": word,
        "description": description,
        "termCode": entry_id,
        "url": canonical,
        "inDefinedTermSet": {
            "@type": "DefinedTermSet",
            "name": "المعجم اللهجي — اللسان العماني",
            "url": f"{SITE_URL}/dialect.html",
        },
    }
    if example:
        json_ld_payload["example"] = example
    json_ld = json_ld_script(json_ld_payload)

    return f"""<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">
  <meta name="googlebot" content="noindex, nofollow">
  <title>{esc(page_title)}</title>
  <meta name="description" content="{esc(description)}">
  <link rel="canonical" href="{esc(canonical)}">
  <link rel="icon" type="image/svg+xml" href="../../assets/img/favicon.svg">
  <meta name="theme-color" content="#f7f6f2">
  <meta property="og:type" content="article">
  <meta property="og:title" content="{esc(og_title)}">
  <meta property="og:description" content="{esc(description)}">
  <meta property="og:url" content="{esc(canonical)}">
  <meta property="og:site_name" content="{esc(SITE_NAME)}">
  <meta property="og:locale" content="ar_OM">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="{esc(og_title)}">
  <meta name="twitter:description" content="{esc(description)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@200..700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../../assets/css/site.css">
  <script type="application/ld+json">
{json_ld}
  </script>
</head>
<body data-nav="dialect">
  <div id="site-header"></div>

  <main id="main">
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="مسار التصفح">
          <a href="../../index.html">الرئيسة</a><span>›</span><a href="../../dialect.html">المعجم اللهجي</a><span>›</span><span aria-current="page">{esc(word)}</span>
        </nav>
      </div>
    </section>

    <section class="tool-shell">
      <div class="container">
        <article class="word-card">
          <header class="word-head">
            <h1 class="word-title">{esc(word)}</h1>
            <span class="badge badge-soft">{esc(region)}</span>
            <span class="badge">{esc(origin)}</span>
          </header>

          <div class="word-block">
            <h2 class="word-label">المعنى</h2>
            <p class="word-meaning">{esc(meaning)}</p>
          </div>{example_html}{note_html}{source_html}

          <div class="word-share" aria-label="مشاركة المفردة">
            <button type="button" class="btn word-share-btn" data-copy-link>نسخ الرابط</button>
            <button type="button" class="btn btn-ghost word-share-btn" data-share-link hidden>مشاركة</button>
            <a class="btn btn-ghost word-share-btn share-icon" href="{esc(whatsapp_href)}" target="_blank" rel="noopener" aria-label="مشاركة عبر واتساب" title="مشاركة عبر واتساب">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>
            </a>
            <span class="word-share-status" data-share-status role="status" aria-live="polite"></span>
          </div>
        </article>

        <nav class="word-nav" aria-label="التنقل بين المفردات">
          {prev_html}
          <a class="word-nav-all" href="../../dialect.html">كل المفردات</a>
          {next_html}
        </nav>
      </div>
    </section>
  </main>

  <div id="site-footer"></div>

  <script src="../../assets/js/site.js"></script>
  <script src="../../assets/js/word.js"></script>
</body>
</html>
"""


def load_entries() -> list[dict]:
    if not DATA_FILE.is_file():
        sys.exit(f"لم يتم العثور على ملف البيانات: {DATA_FILE}")

    try:
        with DATA_FILE.open(encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, json.JSONDecodeError) as error:
        sys.exit(f"تعذر قراءة data/dialect.json: {error}")

    global SOURCES
    SOURCES = data.get("sources", {}) if isinstance(data, dict) else {}

    raw_entries = data.get("entries", []) if isinstance(data, dict) else []
    if not isinstance(raw_entries, list):
        sys.exit("بنية data/dialect.json غير صحيحة: entries ليست قائمة.")

    entries: list[dict] = []
    seen: set[str] = set()
    for index, entry in enumerate(raw_entries):
        if not isinstance(entry, dict):
            print(f"تخطّي المدخلة رقم {index + 1}: ليست كائنًا.", file=sys.stderr)
            continue
        entry_id = str(entry.get("id", "")).strip()
        if not entry_id:
            print(f"تخطّي المدخلة رقم {index + 1}: بلا id.", file=sys.stderr)
            continue
        if not SAFE_ID.match(entry_id):
            print(f"تخطّي المدخلة «{entry_id}»: id غير صالح لاسم مجلد.", file=sys.stderr)
            continue
        if entry_id in seen:
            print(f"تخطّي المدخلة «{entry_id}»: id مكرر.", file=sys.stderr)
            continue
        seen.add(entry_id)
        entry = dict(entry)
        entry["id"] = entry_id
        entries.append(entry)

    return entries


def write_page(path: Path, content: str) -> bool:
    """يكتب الصفحة فقط إن تغيّر محتواها (إعادة تشغيل بلا تغييرات)."""
    if path.is_file():
        try:
            if path.read_text(encoding="utf-8") == content:
                return False
        except OSError:
            pass
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")
    return True


def main() -> int:
    entries = load_entries()
    WORDS_DIR.mkdir(parents=True, exist_ok=True)

    generated = 0
    changed = 0
    for index, entry in enumerate(entries):
        previous = entries[index - 1] if index > 0 else None
        following = entries[index + 1] if index + 1 < len(entries) else None
        page_path = WORDS_DIR / str(entry["id"]) / "index.html"
        content = render_page(entry, previous, following)
        if write_page(page_path, content):
            changed += 1
        generated += 1

    kept = {str(entry["id"]) for entry in entries}
    deleted = 0
    for child in WORDS_DIR.iterdir():
        if child.is_dir() and child.name not in kept:
            shutil.rmtree(child)
            deleted += 1

    print(f"تم توليد {generated} صفحة مفردة في word/ (تغيّر {changed} ملفًا).")
    print(f"تم حذف {deleted} مجلدًا قديمًا.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
