#!/usr/bin/env python3
"""Turn a working paper written in the Google Docs template into a site page + PDF.

1. In Google Docs: File > Download > Markdown (.md)
2. Run:
     python3 make_paper.py ~/Downloads/my-paper.md --psyarxiv https://osf.io/preprints/psyarxiv/xxxxx

Creates papers/<slug>.html and papers/<slug>.pdf, and adds the paper to the top
of the Working papers page. Running it again for the same paper replaces it.
Options:
  --psyarxiv URL   link for the "Open on PsyArXiv" button (button is left out if not given)
  --slug NAME      file name to use (default: made from the title)
"""
import argparse, html, re, subprocess, sys
from pathlib import Path

SITE = Path(__file__).resolve().parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

# ---------------------------------------------------------------- markdown -> html

def unescape_md(s):
    return re.sub(r"\\([!-/:-@\[-`{-~])", r"\1", s)

def inline(s):
    """Inline markdown (as exported by Google Docs) -> HTML."""
    s = s.strip()
    parts, out = re.split(r"(!?\[[^\]]*\]\([^)]*\))", s), []
    for p in parts:
        m = re.fullmatch(r"(!?)\[([^\]]*)\]\(([^)\s]*)(?:\s+\"[^\"]*\")?\)", p)
        if m:
            bang, text, url = m.groups()
            url = html.escape(unescape_md(url), quote=True)
            if bang:
                out.append(f'<img src="{url}" alt="{html.escape(unescape_md(text), quote=True)}">')
            else:
                out.append(f'<a href="{url}">{fmt(text)}</a>')
        else:
            out.append(fmt(p))
    return "".join(out)

def fmt(s):
    s = html.escape(unescape_md(s), quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", s)
    s = re.sub(r"(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)", r"<em>\1</em>", s)
    return s

def plain(s):
    """Heading text without markdown decoration."""
    return re.sub(r"<[^>]+>", "", html.unescape(fmt(s.strip()))).strip()

def blocks_to_html(lines):
    out, para, lst, table = [], [], None, []

    def flush():
        nonlocal para, lst, table
        if para:
            out.append(f"<p>{inline(' '.join(para))}</p>"); para = []
        if lst:
            tag, items = lst
            out.append(f"<{tag}>" + "".join(f"<li>{inline(i)}</li>" for i in items) + f"</{tag}>"); lst = None
        if table:
            rows = [r for r in table if not re.fullmatch(r"\|?[\s:|-]+\|?", r)]
            cells = [[c.strip() for c in r.strip().strip("|").split("|")] for r in rows]
            if cells:
                h = "".join(f"<th>{inline(c)}</th>" for c in cells[0])
                b = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in cells[1:])
                out.append(f"<table><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table>")
            table = []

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
            flush(); out.append(f"<h3>{html.escape(plain(m.group(2)))}</h3>"); continue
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
    return "\n".join(out)

# ---------------------------------------------------------------- read the template

def parse(md_text):
    # Google Docs puts long base64 images as reference links at the bottom: [image1]: <data:...>
    refs = dict(re.findall(r"^\[([^\]]+)\]:\s*<?([^>\s]+)>?\s*$", md_text, flags=re.M))
    md_text = re.sub(r"^\[[^\]]+\]:\s*<?[^>\s]+>?\s*$", "", md_text, flags=re.M)
    md_text = re.sub(r"!\[([^\]]*)\]\[([^\]]+)\]", lambda m: f"![{m.group(1)}]({refs.get(m.group(2), '')})", md_text)

    title, authors, sections, cur = None, [], [], None
    for line in md_text.splitlines():
        m = re.match(r"\s*(#{1,2})\s+(.*)", line)
        if m and len(m.group(1)) == 1 and title is None:
            title = plain(m.group(2)); continue
        if m:
            cur = (plain(m.group(2)), []); sections.append(cur); continue
        if cur is None:
            if title is not None and line.strip():
                authors.append(plain(line))
        else:
            cur[1].append(line)
    if not title:
        sys.exit("Couldn't find the title: it should be the first big heading in the doc.")
    return title, ", ".join(a for a in authors if a), sections

def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:70] or "paper"

# ---------------------------------------------------------------- page

NAV = """<header class="site-header">
  <div class="header-row wrap">
    <a class="brand" href="../index.html"><span>Already Happened Labs</span><img src="../assets/logo.png" alt="" width="60" height="34"></a>
    <nav class="site-nav" aria-label="Main">
    <a href="../index.html">Home</a>
    <a href="../papers.html" aria-current="page">Working papers</a>
    <a href="../mission.html">Mission/Ethos</a>
    <a href="../blog.html">Blog</a>
    <a href="../contact.html">Contact</a>
    </nav>
  </div>
</header>"""

def page(title, authors, sections, slug, psyarxiv):
    buttons = [f'<a href="{slug}.pdf" download>Download PDF</a>']
    if psyarxiv:
        buttons.append(f'<a href="{html.escape(psyarxiv, quote=True)}" target="_blank" rel="noopener">Open on PsyArXiv</a>')
    body = []
    for name, lines in sections:
        content = blocks_to_html(lines)
        if not content.strip():
            continue  # skip sections left empty
        body.append(f'  <section id="{slugify(name)}">\n    <h2>{html.escape(name)}</h2>\n{content}\n  </section>')
    t = html.escape(title)
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{t} · Already Happened Labs</title>
  <link rel="stylesheet" href="../style.css">
</head>
<body>

{NAV}

<main class="wrap">
<article class="paper">
  <h1>{t}</h1>
  {f'<p class="authors">{html.escape(authors)}</p>' if authors else ''}
  <div class="actions">{' '.join(buttons)}</div>
{chr(10).join(body)}
</article>
</main>

</body>
</html>
"""

def add_to_list(title, authors, slug):
    f = SITE / "papers.html"
    s = f.read_text()
    s = re.sub(rf'\n    <li data-slug="{re.escape(slug)}">.*?</li>', "", s, flags=re.S)
    item = (f'\n    <li data-slug="{slug}"><a href="papers/{slug}.html">{html.escape(title)}</a>'
            + (f'<p class="authors">{html.escape(authors)}</p>' if authors else "") + "</li>")
    s = s.replace("<!-- papers:start -->", "<!-- papers:start -->" + item, 1)
    f.write_text(s)

def make_pdf(html_path, pdf_path):
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                    f"--print-to-pdf={pdf_path}", html_path.as_uri()],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("markdown")
    ap.add_argument("--psyarxiv")
    ap.add_argument("--slug")
    a = ap.parse_args()
    title, authors, sections = parse(Path(a.markdown).expanduser().read_text(encoding="utf-8"))
    slug = a.slug or slugify(title)
    out = SITE / "papers" / f"{slug}.html"
    out.parent.mkdir(exist_ok=True)
    out.write_text(page(title, authors, sections, slug, a.psyarxiv), encoding="utf-8")
    make_pdf(out, out.with_suffix(".pdf"))
    add_to_list(title, authors, slug)
    print(f"Made papers/{slug}.html and papers/{slug}.pdf, and added it to the Working papers page.")

if __name__ == "__main__":
    main()
