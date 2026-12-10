"""Add a content hash to every CSS/JS link in the site's HTML, so browsers fetch the new file after each change.
Run before committing: python3 stamp.py"""
import hashlib, pathlib, re

root = pathlib.Path(__file__).parent
pages = list(root.glob("*.html")) + list(root.glob("papers/*.html")) + list(root.glob("blog/*.html"))
pat = re.compile(r'((?:href|src)=")([^"?#]+\.(?:css|js|mp4))(?:\?v=[0-9a-f]+)?(")')

for page in pages:
    html = page.read_text()
    def repl(m):
        target = (page.parent / m.group(2)).resolve()
        if not target.exists():
            return m.group(0)
        v = hashlib.sha1(target.read_bytes()).hexdigest()[:8]
        return f"{m.group(1)}{m.group(2)}?v={v}{m.group(3)}"
    new = pat.sub(repl, html)
    if new != html:
        page.write_text(new)
