#!/usr/bin/env python3
"""Turn a working paper written in Word or Google Docs (.docx) into the Markdown make_paper.py reads.

make_paper.py calls this itself when given a .docx, so normally you just run:
    python3 make_paper.py paper.docx --date "November 2026"

The document should follow the working paper guide: Title style for the title, then the author
line, an optional lead image, Heading 1 for sections, Heading 2 for subsections, superscript
citation numbers, references written "[1] ...", and a bold "Figure 1. ..." / "Table 1. ..."
caption on the line above each figure or table.

Needs python-docx (pip install python-docx).
"""
import base64, re, sys
from pathlib import Path

SUPS = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")

def convert(path):
    import docx
    from docx.oxml.ns import qn

    d = docx.Document(str(path))
    rels = d.part.rels

    def on(rpr, tag):
        el = rpr.find(qn(tag)) if rpr is not None else None
        return el is not None and el.get(qn("w:val")) not in ("0", "false")

    def image(blip):
        part = d.part.related_parts[blip.get(qn("r:embed"))]
        kind = part.content_type.split("/")[-1].replace("jpg", "jpeg")
        return f"![](data:image/{kind};base64,{base64.b64encode(part.blob).decode()})"

    def pieces(el, link=None):
        """(kind, text) for each run: kind is sup, b, i, bi, plain, img or a link url."""
        out = []
        for ch in el.iterchildren():
            tag = ch.tag.split("}")[1]
            if tag == "r":
                rpr = ch.find(qn("w:rPr"))
                va = rpr.find(qn("w:vertAlign")) if rpr is not None else None
                sup = va is not None and va.get(qn("w:val")) == "superscript"
                b, i = on(rpr, "w:b"), on(rpr, "w:i")
                text = ""
                for x in ch.iterchildren():
                    if x.tag == qn("w:t"):
                        text += x.text or ""
                    elif x.tag in (qn("w:tab"), qn("w:br")):
                        text += " "
                for blip in ch.iter(qn("a:blip")):
                    out.append(("img", image(blip)))
                if text:
                    out.append((("link", link) if link else ("sup" if sup else ("bi" if b and i else "b" if b else "i" if i else "plain")), text))
            elif tag == "hyperlink":
                rid = ch.get(qn("r:id"))
                out += pieces(ch, rels[rid].target_ref if rid in rels else None)
            elif tag in ("ins", "smartTag", "sdt", "sdtContent", "fldSimple"):
                out += pieces(ch, link)
        return out

    def md_runs(el):
        """Markdown for a paragraph's runs, plus any images found in it."""
        groups, imgs = [], []
        for kind, text in pieces(el):
            if kind == "img":
                imgs.append(text); continue
            if groups and groups[-1][0] == kind:
                groups[-1][1] += text
            else:
                groups.append([kind, text])
        out = ""
        for kind, text in groups:
            if kind == "sup":
                nums = re.findall(r"\d+", text)
                if not nums:
                    out += text; continue
                out = out.rstrip()
                if out and out[-1] in "⁰¹²³⁴⁵⁶⁷⁸⁹":
                    out += " "
                out += " ".join(n.translate(SUPS) for n in nums)
                continue
            if isinstance(kind, tuple):
                out += f"[{text.strip()}]({kind[1]})" if kind[1] else text
                continue
            if kind != "plain" and text.strip():
                lead, core, trail = re.match(r"(\s*)(.*?)(\s*)$", text, re.S).groups()
                mark = {"b": "**", "i": "*", "bi": "***"}[kind]
                text = f"{lead}{mark}{core}{mark}{trail}"
            out += text
        out = re.sub(r"\*\*(\s*)\*\*", r"\1", out)  # bold runs split by a stray break
        return re.sub(r"[ \t]+", " ", out).strip(), imgs

    styles = {s.style_id: s for s in d.styles}

    def style(el):
        ppr = el.find(qn("w:pPr"))
        st = ppr.find(qn("w:pStyle")) if ppr is not None else None
        sid = st.get(qn("w:val")) if st is not None else ""
        return styles[sid].name if sid in styles else (sid or "Normal")

    # list numbering: which lists are numbered and which are bullets
    fmt = {}
    try:
        num = d.part.numbering_part.element
        abstract = {a.get(qn("w:abstractNumId")): a for a in num.findall(qn("w:abstractNum"))}
        for n in num.findall(qn("w:num")):
            a = abstract.get(n.find(qn("w:abstractNumId")).get(qn("w:val")))
            for lvl in (a.findall(qn("w:lvl")) if a is not None else []):
                nf = lvl.find(qn("w:numFmt"))
                fmt[(n.get(qn("w:numId")), lvl.get(qn("w:ilvl")))] = nf.get(qn("w:val")) if nf is not None else "bullet"
    except Exception:
        pass

    def list_mark(el):
        # numbering can sit on the paragraph or on its style (Word's List Bullet / List Number)
        nprs = []
        ppr = el.find(qn("w:pPr"))
        if ppr is not None and ppr.find(qn("w:numPr")) is not None:
            nprs.append(ppr.find(qn("w:numPr")))
        st = ppr.find(qn("w:pStyle")) if ppr is not None else None
        s = styles.get(st.get(qn("w:val"))) if st is not None else None
        for _ in range(10):
            if s is None:
                break
            sp = s.element.pPr
            if sp is not None and sp.find(qn("w:numPr")) is not None:
                nprs.append(sp.find(qn("w:numPr")))
            s = s.base_style
        get = lambda tag: next((n.find(qn(tag)).get(qn("w:val")) for n in nprs if n.find(qn(tag)) is not None), None)
        nid, lvl = get("w:numId"), get("w:ilvl") or "0"
        if nid in (None, "0"):
            return None
        return "-" if fmt.get((nid, lvl), "decimal") == "bullet" else "1."

    def stats(s):
        # statistics in italics, as in APA style: p = .03, r = 0.85, n = 150, R²
        s = re.sub(r"(?<![\w*/.?&=-])([prnN])(?=\s?[=<>≤≥]\s?[−–-]?\.?\d)", r"*\1*", s)
        return re.sub(r"(?<![\w*])R²", "*R²*", s)

    lines, in_refs, title_done = [], False, False
    for el in d.element.body.iterchildren():
        tag = el.tag.split("}")[1]
        if tag == "tbl":
            rows = []
            for tr in el.iter(qn("w:tr")):
                cells = []
                for tc in tr.findall(qn("w:tc")):
                    cells.append(" ".join(md_runs(p)[0] for p in tc.findall(qn("w:p"))).replace("|", "\\|").strip())
                rows.append(cells)
            if rows:
                head = [re.sub(r"^\*\*(.*)\*\*$", r"\1", c) for c in rows[0]]
                lines += ["| " + " | ".join(stats(c) for c in head) + " |", "|" + "---|" * len(head)]
                lines += ["| " + " | ".join(stats(c) for c in r) + " |" for r in rows[1:]]
                lines.append("")
            continue
        if tag != "p":
            continue
        text, imgs = md_runs(el)
        st = style(el).lower()
        plain = re.sub(r"[*]", "", text).strip()
        if st == "title" or (not title_done and st.startswith("heading") and text):
            lines += [f"# {plain}", ""]; title_done = True
        elif st.startswith("heading 1") or st == "heading1":
            name = re.sub(r"^\d+\.?\s+", "", plain)
            in_refs = name.lower() in ("references", "bibliography")
            lines += [f"## {name}", ""]
        elif re.match(r"heading ?[2-6]", st):
            lines += [f"### {re.sub(r'^([A-Z]?\.?\d+(?:\.\d+)*)\.(\s)', r'\1\2', plain)}", ""]
        elif text:
            if in_refs:
                text = re.sub(r"^\[(\d+)\]\s*", lambda m: m.group(1).translate(SUPS) + " ", text)
            else:
                text = stats(text)
            mark = list_mark(el)
            lines += [f"{mark} {text}" if mark else text, "" if not mark else None]
        for im in imgs:
            lines += [im, ""]
    # list items sit on consecutive lines; everything else is separated by a blank line
    md = "\n".join(l for l in lines if l is not None)
    md = re.sub(r"^((?:- |1\. ).*)\n(?!- |1\. |\n)", r"\1\n\n", md, flags=re.M)  # a list ends before what follows
    return re.sub(r"\n{3,}", "\n\n", md).strip() + "\n"

if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python3 docx2md.py paper.docx paper.md")
    Path(sys.argv[2]).write_text(convert(sys.argv[1]), encoding="utf-8")
