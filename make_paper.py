#!/usr/bin/env python3
"""Turn a working paper written in the Google Docs template into a site page + PDF.

1. In Google Docs: File > Download > Microsoft Word (.docx)   (Markdown (.md) works too)
2. Run:
     python3 make_paper.py ~/Downloads/my-paper.docx --date "November 2026" --tag "Digital Minds"

Creates papers/<slug>.html, papers/<slug>.pdf and papers/<slug>/ (images), and
adds the paper to the top of the Working papers page. Running it again for the
same paper replaces it.

The PDF is typeset like a standard LaTeX article (Latin Modern fonts, US Letter).

Options:
  --psyarxiv URL   link for the "Open on PsyArXiv" button (left out if not given)
  --blog URL       link for the "Read the blog version" button (left out if not given),
                   e.g. ../blog/i-analysed-58406-portraits-to-see.html
  --slug NAME      file name to use (default: made from the title)
  --date "Month Year"  shown under the title on the Working papers list
  --tag NAME       topic label beside the title on the Working papers list, e.g. "Digital Minds"
  --cover FILE     cover image for the top of the web page: a stripped-down picture with no labels,
                   shown in place of the lead figure (the PDF keeps the lead)
  --keep-print     keep the intermediate print HTML (for checking the PDF layout)
"""
import argparse, base64, html, re, shutil, subprocess, sys
from pathlib import Path

SITE = Path(__file__).resolve().parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SUP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")
SUP_RUN = r"[⁰¹²³⁴⁵⁶⁷⁸⁹]+(?:\s*[⁰¹²³⁴⁵⁶⁷⁸⁹]+)*"

# ---------------------------------------------------------------- clean Google Docs export

def clean_export(md):
    # Google Docs writes each inline equation twice: "p\<.001p\<.001", "≥0.15≥0.15", "pp values"
    md = re.sub(r"(?<![\w.\\])((?:\\?[<>=≥≤]|[A-Za-z]\\?[<>=≥≤])[\d.]+)\1(?![\w])", r"\1", md)
    md = re.sub(r"\bpp\b(?=\s+values?\b)", "*p*", md)
    md = re.sub(r"(?<![\w*])p(?=\\?[<>=≤≥]\s*\.?\d)", "*p*", md)
    md = re.sub(r'(^|[\s(\[])"(?=\S)', "\\1\u201c", md, flags=re.M)
    md = md.replace('"', "\u201d")
    # template labels
    md = re.sub(r"^(#\s*\**)\s*Title:\s*", r"\1", md, count=1, flags=re.M)
    md = re.sub(r"^(\**)\s*Authors?:\s*", r"\1", md, count=1, flags=re.M)
    return md

# ---------------------------------------------------------------- markdown -> html

def unescape_md(s):
    return re.sub(r"\\([!-/:-@\[-`{-~])", r"\1", s)

class Ctx:
    """Collects images so they are written as files instead of inline base64."""
    def __init__(self, slug, outdir):
        self.slug, self.outdir, self.n = slug, outdir, 0
    def image(self, src):
        m = re.match(r"data:image/(\w+);base64,(.+)", src, flags=re.S)
        if not m:
            return src
        self.n += 1
        ext = "jpg" if m.group(1) == "jpeg" else m.group(1)
        name = f"image{self.n}.{ext}"
        self.outdir.mkdir(parents=True, exist_ok=True)
        (self.outdir / name).write_bytes(base64.b64decode(m.group(2)))
        return f"{self.slug}/{name}"

def inline(s, ctx):
    s = s.strip()
    parts, out = re.split(r"(!?\[[^\]]*\]\([^)]*\))", s), []
    for p in parts:
        m = re.fullmatch(r"(!?)\[([^\]]*)\]\(([^)\s]*)(?:\s+\"[^\"]*\")?\)", p, flags=re.S)
        if m:
            bang, text, url = m.groups()
            if bang:
                out.append(f'<img src="{html.escape(ctx.image(url), quote=True)}" alt="">')
            else:
                out.append(f'<a href="{html.escape(unescape_md(url), quote=True)}">{fmt(text)}</a>')
        else:
            out.append(fmt(p))
    return "".join(out)

def fmt(s):
    s = html.escape(unescape_md(s), quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", s)
    s = re.sub(r"(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)", r"<em>\1</em>", s)
    # bare links
    s = re.sub(r"(?<![\"'>=])(https?://[^\s<]+[^\s<.,;:)])", r'<a href="\1">\1</a>', s)
    # citation superscripts ¹ ² -> linked superscript numbers
    def sup(m):
        nums = re.findall(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]+", m.group(0))
        return "<sup>" + ",".join(f'<a href="#ref-{n.translate(SUP)}">{n.translate(SUP)}</a>' for n in nums) + "</sup>"
    # a lone letter with ² or ³ is maths (R², x³), not a citation
    s = re.sub(r"(?<![\w])([A-Za-z])([²³])", lambda m: f"{m.group(1)}<sup>{m.group(2).translate(SUP)}</sup>", s)
    s = re.sub(SUP_RUN, sup, s)
    return s

def plain(s):
    return re.sub(r"<[^>]+>", "", html.unescape(fmt(s.strip()))).strip()

def blocks(lines):
    """Split markdown lines into blocks: (kind, data)."""
    out, para, lst, table = [], [], None, []
    def flush():
        nonlocal para, lst, table
        if para: out.append(("p", " ".join(para))); para = []
        if lst: out.append(lst); lst = None
        if table: out.append(("table", table)); table = []
    for raw in lines:
        line = raw.rstrip()
        if not line.strip():
            flush(); continue
        if line.lstrip().startswith("|"):
            if para or lst: flush()
            table.append(line); continue
        elif table:
            flush()
        m = re.match(r"\s*(#{3,6})\s+(.*)", line)
        if m:
            flush(); out.append(("h3", m.group(2))); continue
        m = re.match(r"\s*([*+-]|\d+[.)])\s+(.*)", line)
        if m:
            tag = "ol" if m.group(1)[0].isdigit() else "ul"
            if para: flush()
            if lst and lst[0] != tag: flush()
            if not lst: lst = (tag, [])
            lst[1].append(m.group(2)); continue
        if lst and raw.startswith(("  ", "\t")):
            lst[1][-1] += " " + line.strip(); continue
        if lst: flush()
        para.append(line.strip())
    flush()
    return out

def image_size(data):
    """Width and height of PNG or WebP bytes, or None."""
    import struct
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        kind = data[12:16]
        if kind == b"VP8X":
            return 1 + int.from_bytes(data[24:27], "little"), 1 + int.from_bytes(data[27:30], "little")
        if kind == b"VP8 ":
            w, h = struct.unpack("<HH", data[26:30])
            return w & 0x3FFF, h & 0x3FFF
        if kind == b"VP8L":
            b = int.from_bytes(data[21:25], "little")
            return (b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1
    return None

def wide(md_image):
    """' class="wide"' for landscape charts and diagrams, which need the full width to stay legible."""
    m = re.search(r"data:image/\w+;base64,([^)\s]+)", md_image)
    size = image_size(base64.b64decode(m.group(1))[:64]) if m else None
    return ' class="wide"' if size and size[0] > 1.9 * size[1] else ""

def render(bl, ctx, refs=False):
    out, i = [], 0
    while i < len(bl):
        kind, data = bl[i]
        nxt = bl[i + 1] if i + 1 < len(bl) else None
        if kind == "p" and re.fullmatch(r"\*\*Table\s+[A-Z]?\d+.*\*\*", data.strip()) and nxt and nxt[0] == "table":
            cap = re.fullmatch(r"\*\*(.*)\*\*", data.strip()).group(1)
            m = re.match(r"(Table\s+[A-Z]?\d+[.:]?)\s*(.*)", cap)
            out.append(f'<figure class="table"><figcaption><span class="figlabel">{fmt(m.group(1))}</span> {fmt(m.group(2))}</figcaption>{render([nxt], ctx)}</figure>')
            i += 2; continue
        if kind == "p" and re.fullmatch(r"\*\*Figure\s+[A-Z]?\d+.*\*\*", data.strip()) and nxt and nxt[0] == "p" \
                and re.fullmatch(r"!\[[^\]]*\]\([^)]*\)", nxt[1].strip(), flags=re.S):
            cap = re.fullmatch(r"\*\*(.*)\*\*", data.strip()).group(1)
            m = re.match(r"(Figure\s+[A-Z]?\d+[.:]?)\s*(.*)", cap)
            out.append(f'<figure{wide(nxt[1])}>{inline(nxt[1], ctx)}<figcaption><span class="figlabel">{fmt(m.group(1))}</span> {fmt(m.group(2))}</figcaption></figure>')
            i += 2; continue
        if kind == "p" and re.fullmatch(r"!\[[^\]]*\]\([^)]*\)", data.strip(), flags=re.S):
            out.append(f"<figure{wide(data)}>{inline(data, ctx)}</figure>")
        elif kind == "p" and refs and re.match(SUP_RUN, data.strip()):
            n = re.match(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]+", data.strip()).group(0).translate(SUP)
            body = re.sub(r"^" + SUP_RUN + r"\s*", "", data.strip())
            out.append(f'<p class="ref" id="ref-{n}"><span class="refnum">[{n}]</span> {inline(body, ctx)}</p>')
        elif kind == "p":
            cls = ' class="runin"' if data.strip().startswith("**") else ""
            out.append(f"<p{cls}>{inline(data, ctx)}</p>")
        elif kind == "h3":
            out.append(f'<h3 id="{slugify(plain(data))}">{html.escape(plain(data))}</h3>')
        elif kind in ("ul", "ol"):
            out.append(f"<{kind}>" + "".join(f"<li>{inline(x, ctx)}</li>" for x in data) + f"</{kind}>")
        elif kind == "table":
            rows = [r for r in data if not re.fullmatch(r"\|?[\s:|-]+\|?", r)]
            cells = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows]
            if cells:
                # columns of figures are right-aligned
                # figures such as 52.8% (48.0–57.4%), −0.83, 123 / 200 (61.5%), +25.3 pp or –
                isnum = lambda c: re.fullmatch(r"\**(?:[+−–-]?[\d.,]+\s?(?:%|pp)?(?:\s*/\s*[\d.,]+\s?%?)?(?:\s*\([^)]*\))?|[–-])\**", c.strip()) is not None
                num = [bool(cells[1:]) and all(isnum(r[j]) for r in cells[1:] if j < len(r)) for j in range(len(cells[0]))]
                cl = lambda j: ' class="num"' if j < len(num) and num[j] else ""
                # keep ranges such as (1–5) or 1500–1749 on one line inside table cells
                cell = lambda c: re.sub(r"\(?\d[\d.,]*–\d[\d.,]*\)?", lambda m: f'<span class="nowrap">{m.group(0)}</span>', inline(c, ctx))
                h = "".join(f"<th{cl(j)}>{cell(c)}</th>" for j, c in enumerate(cells[0]))
                b = "".join("<tr>" + "".join(f"<td{cl(j)}>{cell(c)}</td>" for j, c in enumerate(r)) + "</tr>" for r in cells[1:])
                dense = ' class="dense"' if len(cells[0]) >= 5 else ""
                out.append(f'<div class="table-scroll"><table{dense}><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table></div>')
        i += 1
    return "\n".join(out)

# ---------------------------------------------------------------- read the template

def parse(md_text):
    refs = dict(re.findall(r"^\[([^\]]+)\]:\s*<?([^>\s]+)>?\s*$", md_text, flags=re.M))
    md_text = re.sub(r"^\[[^\]]+\]:\s*<?[^>\s]+>?\s*$", "", md_text, flags=re.M)
    md_text = re.sub(r"!\[([^\]]*)\]\[([^\]]+)\]", lambda m: f"![{m.group(1)}]({refs.get(m.group(2), '')})", md_text)
    md_text = clean_export(md_text)

    title, authors, lead, sections, cur = None, [], [], [], None
    for line in md_text.splitlines():
        m = re.match(r"\s*(#{1,2})\s+(.*)", line)
        if m and len(m.group(1)) == 1 and title is None:
            title = plain(m.group(2)); continue
        if m:
            cur = (plain(m.group(2)), []); sections.append(cur); continue
        if cur is None:
            if title is None or not line.strip():
                continue
            if re.fullmatch(r"\s*!\[[^\]]*\]\([^)]*\)\s*", line, flags=re.S):
                lead.append(line.strip())
            else:
                authors.append(plain(line))
        else:
            cur[1].append(line)
    if not title:
        sys.exit("Couldn't find the title: it should be the first big heading in the doc.")
    return title, ", ".join(a for a in authors if a), lead, sections

def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:70] or "paper"

def build_sections(sections, ctx, numbered):
    out, n = [], 0
    for name, lines in sections:
        is_abs = name.lower() == "abstract"
        is_refs = name.lower() in ("references", "bibliography")
        is_app = name.lower().startswith("appendi")
        content = render(blocks(lines), ctx, refs=is_refs)
        if not content.strip():
            continue
        if numbered and not (is_abs or is_refs or is_app):
            n += 1
            head = f'<h2><span class="secnum">{n}</span>{html.escape(name)}</h2>'
        else:
            head = f"<h2>{html.escape(name)}</h2>"
        cls = "abstract" if is_abs else ("references" if is_refs else "")
        out.append(f'<section id="{slugify(name)}" class="{cls}">\n{head}\n{content}\n</section>')
    return "\n".join(out)

# ---------------------------------------------------------------- web page

NAV = """<header class="site-header">
  <div class="header-row wrap">
    <a class="brand" href="../index.html"><span>Already Happened Labs</span><img src="../assets/logo.svg" alt="" width="60" height="34"></a>
    <nav class="site-nav" aria-label="Main">
    <a href="../index.html">Home</a>
    <a href="../papers.html" aria-current="page">Working papers</a>
    <a href="../mission.html">Mission/Ethos</a>
    <a href="../blog.html">Blog</a>
    <a href="../contact.html">Contact</a>
    </nav>
  </div>
</header>"""

def toc_html(body):
    """Section list for the left-hand navigation, read from the finished page body."""
    items = re.findall(r'<section id="([^"]+)"[^>]*>\s*<h2>(?:<span class="secnum">(\d+)</span>)?(.*?)</h2>', body)
    li = "".join(f'<li><a href="#{i}">' + (f'<span class="n">{n}</span>' if n else "") + f"<span>{t}</span></a></li>"
                 for i, n, t in items)
    return f'<nav class="toc" aria-label="Sections"><ol>{li}</ol></nav>'

def web_page(title, authors, lead_html, body, slug, psyarxiv, blog=None):
    buttons = [f'<a href="{slug}.pdf" download>Download PDF</a>']
    if blog:
        buttons.append(f'<a href="{html.escape(blog, quote=True)}">Read the blog version</a>')
    if psyarxiv:
        buttons.append(f'<a href="{html.escape(psyarxiv, quote=True)}" target="_blank" rel="noopener">Open on PsyArXiv</a>')
    t = html.escape(title)
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{t} · Already Happened Labs</title>
  <link rel="icon" type="image/png" sizes="32x32" href="../assets/favicon-32.png">
  <link rel="icon" type="image/png" sizes="512x512" href="../assets/favicon.png">
  <link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@500&display=swap">
  <link rel="stylesheet" href="../style.css">
  <link rel="stylesheet" href="../assets/paper-web.css">
</head>
<body>

{NAV}

<main class="wrap paper-layout">
{toc_html(body)}
<article class="latex">
<header class="titleblock">
  <h1>{t}</h1>
  {f'<p class="author">{html.escape(authors)}</p>' if authors else ''}
  <div class="actions">{' '.join(buttons)}</div>
</header>
{lead_html}
{body}
</article>
</main>

<script src="../assets/paper-toc.js"></script>
</body>
</html>
"""

# ---------------------------------------------------------------- PDF (LaTeX article look)

def print_page(title, authors, lead_html, body):
    t = html.escape(title)
    # running header: the short title (before a colon) when there is one, and a touch smaller when long, so it fits on one line
    head = html.escape(title.split(":")[0] if ":" in title else title).replace('"', "'")
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>{t}</title>
  <link rel="stylesheet" href="../assets/paper-print.css">
  <style>@page {{ @top-left {{ content: "{head}";{' font-size: 10pt;' if len(head) > 60 else ''} }} }} @page :first {{ @top-left {{ content: none; }} }}</style>
</head>
<body>
<div class="fontload" aria-hidden="true"><span>0123456789</span><span class="c">{t}</span><span class="m">≥≤</span></div>
<header class="titleblock">
  <h1>{t}</h1>
  {f'<p class="author">{html.escape(authors)}</p>' if authors else ''}
</header>
{lead_html}
{body}
</body>
</html>
"""

def find_chrome():
    """Chrome on a Mac, or Chromium/Chrome on Linux (set CHROME=/path to override)."""
    import os
    for c in [os.environ.get("CHROME"), CHROME, "/opt/pw-browsers/chromium",
              shutil.which("google-chrome"), shutil.which("chromium"), shutil.which("chromium-browser")]:
        if c and Path(c).exists():
            return c
    sys.exit("Chrome not found: set CHROME=/path/to/chrome")

def make_pdf(html_path, pdf_path):
    chrome = find_chrome()
    subprocess.run([chrome, "--headless=new", "--no-sandbox", "--disable-gpu", "--no-pdf-header-footer",
                    "--virtual-time-budget=5000", f"--print-to-pdf={pdf_path}", html_path.as_uri()],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def add_to_list(title, date, slug, tag=None):
    """Put the paper on the Working papers page: in its old place if it is already listed, else at the top.
    A date or tag not given is kept from the existing entry."""
    f = SITE / "papers.html"
    s = f.read_text()
    old = re.search(rf'\n    <li data-slug="{re.escape(slug)}">(.*?)</li>', s, flags=re.S)
    if old:
        keep = lambda pat: (lambda m: html.unescape(m.group(1)) if m else None)(re.search(pat, old.group(1)))
        tag = tag if tag is not None else keep(r'<span class="tag">(.*?)</span>')
        date = date if date is not None else keep(r'<p class="date">(.*?)</p>')
    item = (f'\n    <li data-slug="{slug}"><a href="papers/{slug}.html">{html.escape(title)}</a>'
            + (f'<span class="tag">{html.escape(tag)}</span>' if tag else "")
            + (f'<p class="date">{html.escape(date)}</p>' if date else "") + "</li>")
    if old:
        s = s[:old.start()] + item + s[old.end():]
    else:
        s = s.replace("<!-- papers:start -->", "<!-- papers:start -->" + item, 1)
    f.write_text(s)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("markdown", help="the paper: a .docx from Word or Google Docs, or Markdown")
    ap.add_argument("--psyarxiv")
    ap.add_argument("--blog")
    ap.add_argument("--slug")
    ap.add_argument("--date", help='month shown on the Working papers list, e.g. "August 2026"')
    ap.add_argument("--tag", help='topic label shown beside the title on the Working papers list, e.g. "Digital Minds"')
    ap.add_argument("--cover", help="a cover image for the top of the web page, in place of the lead figure (the PDF keeps its lead)")
    ap.add_argument("--keep-print", action="store_true")
    a = ap.parse_args()
    src = Path(a.markdown).expanduser()
    if src.suffix.lower() == ".docx":
        sys.path.insert(0, str(SITE))
        from docx2md import convert
        text = convert(src)
    else:
        text = src.read_text(encoding="utf-8")
    title, authors, lead, sections = parse(text)
    slug = a.slug or slugify(title)
    papers = SITE / "papers"
    imgdir = papers / slug
    if imgdir.exists():
        shutil.rmtree(imgdir)

    ctx = Ctx(slug, imgdir)
    lead_html = "\n".join(f'<figure class="{"lead wide" if wide(l) else "lead"}">{inline(l, ctx)}</figure>' for l in lead)
    if a.cover:  # a cover image replaces the lead on the web page only; the PDF keeps the paper's own lead
        cover = Path(a.cover).expanduser()
        imgdir.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(cover, imgdir / f"cover{cover.suffix.lower()}")
        lead_html = f'<figure class="lead wide cover"><img src="{slug}/cover{cover.suffix.lower()}" alt=""></figure>'
    web_body = build_sections(sections, ctx, numbered=True)
    out = papers / f"{slug}.html"
    out.write_text(web_page(title, authors, lead_html, web_body, slug, a.psyarxiv, a.blog), encoding="utf-8")

    # same images, numbered sections, LaTeX-article styling
    ctx = Ctx(slug, imgdir)
    lead_html = "\n".join(f'<figure class="{"lead wide" if wide(l) else "lead"}">{inline(l, ctx)}</figure>' for l in lead)
    pdf_body = build_sections(sections, ctx, numbered=True)
    tmp = papers / f"{slug}.print.html"
    tmp.write_text(print_page(title, authors, lead_html, pdf_body), encoding="utf-8")
    make_pdf(tmp, out.with_suffix(".pdf"))
    if not a.keep_print:
        tmp.unlink()

    add_to_list(title, a.date, slug, a.tag)
    subprocess.run([sys.executable, str(Path(__file__).with_name("stamp.py"))], check=True)
    print(f"Made papers/{slug}.html and papers/{slug}.pdf, and added it to the Working papers page.")

if __name__ == "__main__":
    main()
