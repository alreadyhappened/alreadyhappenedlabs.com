"""Copy the newest posts from the Already Happened Substack onto this site.

    python3 make_blog.py        # the 10 most recent posts
    python3 make_blog.py 15     # or any other number

Each post becomes blog/<slug>.html, its images are saved under blog/img/<slug>/,
and the list on blog.html is rewritten (newest first). Running it again refreshes everything.
"""
import datetime, html, json, pathlib, re, shutil, subprocess, sys, urllib.parse, urllib.request

from bs4 import BeautifulSoup

SITE = "https://www.alreadyhappened.xyz"
ROOT = pathlib.Path(__file__).parent
OUT = ROOT / "blog"
LIST = ROOT / "blog.html"
MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (site build)"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read()


def when(iso):
    return datetime.datetime.fromisoformat(iso.replace("Z", "+00:00")).date()


# ---------------------------------------------------------------- images

def save_image(attrs, slug, n):
    """Save one image locally: a 1456px-wide WebP from Substack's CDN. An animated GIF becomes
    a small looping MP4 (GIFs here run to 10MB+); without ffmpeg the GIF is kept as it is."""
    src = attrs["src"]
    folder = OUT / "img" / slug
    folder.mkdir(parents=True, exist_ok=True)
    if attrs.get("type") == "image/gif" or src.lower().endswith(".gif"):
        gif = folder / f"{n:02d}.gif"
        gif.write_bytes(fetch(src))
        if shutil.which("ffmpeg"):
            mp4 = gif.with_suffix(".mp4")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(gif), "-movflags", "+faststart", "-an",
                            "-vf", "scale='min(1200,iw)':-2,format=yuv420p", "-c:v", "libx264", "-crf", "26",
                            "-preset", "slow", str(mp4)], check=True)
            gif.unlink()
            return f"img/{slug}/{mp4.name}", "video"
        return f"img/{slug}/{gif.name}", "img"
    url = "https://substackcdn.com/image/fetch/w_1456,c_limit,f_webp,q_auto:good/" + urllib.parse.quote(src, safe="")
    name = f"{n:02d}.webp"
    (folder / name).write_bytes(fetch(url))
    return f"img/{slug}/{name}", "img"


# ---------------------------------------------------------------- body

KEEP_CLASS = {"footnote", "footnote-anchor", "footnote-number", "footnote-content"}


def clean_body(body_html, slug, local):
    soup = BeautifulSoup(body_html, "html.parser")

    # Substack furniture: subscribe boxes, image buttons
    for sel in [".subscription-widget-wrap-editor", ".subscription-widget-wrap", "form", "button",
                ".image-link-expand", "svg", "input", ".button-wrapper"]:
        for n in soup.select(sel):
            n.decompose()

    # images: keep the picture and its caption, saved locally
    count = 0
    for box in soup.select(".captioned-image-container"):
        img = box.find("img")
        if not img:
            box.decompose()
            continue
        attrs = json.loads(img.get("data-attrs") or "{}")
        attrs.setdefault("src", img.get("src"))
        count += 1
        fig = soup.new_tag("figure")
        path, kind = save_image(attrs, slug, count)
        if kind == "video":
            new = soup.new_tag("video", src=path, autoplay="", muted="", loop="", playsinline="", preload="metadata")
            new["aria-label"] = attrs.get("alt") or ""
        else:
            new = soup.new_tag("img", src=path, alt=attrs.get("alt") or "", loading="lazy")
        if attrs.get("width") and attrs.get("height"):
            new["width"], new["height"] = str(attrs["width"]), str(attrs["height"])
        if attrs.get("href"):
            a = soup.new_tag("a", href=attrs["href"])
            a.append(new)
            fig.append(a)
        else:
            fig.append(new)
        cap = box.find("figcaption")
        if cap and cap.get_text(strip=True):
            fig.append(cap)
        box.replace_with(fig)

    # headings step down one level: the post title is the page's only h1
    for h in soup.find_all(["h1", "h2", "h3", "h4", "h5"]):
        h.name = "h" + str(min(int(h.name[1]) + 1, 6))

    # links: posts copied here point here; others open in a new tab
    for a in soup.find_all("a", href=True):
        href = a["href"]
        m = re.match(r"https?://(?:www\.)?alreadyhappened\.xyz/p/([^/?#]+)", href)
        if m and m.group(1) in local:
            a["href"] = m.group(1) + ".html"
            a.attrs.pop("target", None)
        elif href.startswith("http"):
            a["target"], a["rel"] = "_blank", "noopener"
        else:
            a.attrs.pop("target", None)

    # strip editor attributes and wrappers
    for n in soup.find_all(True):
        cls = [c for c in (n.get("class") or []) if c in KEEP_CLASS]
        for k in list(n.attrs):
            if k.startswith("data-") or k in ("contenteditable", "style"):
                del n.attrs[k]
        if cls:
            n["class"] = cls
        else:
            n.attrs.pop("class", None)
    for n in soup.find_all(["span"]):
        n.unwrap()
    for n in soup.find_all("div"):
        if not n.get("class"):
            n.unwrap()
    for p in soup.find_all("p"):
        if not p.get_text(strip=True) and not p.find(["img", "audio"]):
            p.decompose()
    return str(soup).strip()


# ---------------------------------------------------------------- pages

def site_header(prefix):
    head = re.search(r'<header class="site-header">.*?</header>', LIST.read_text(), re.S).group(0)
    return re.sub(r'(href|src)="(?!https?:|#|\.\./)([^"]+)"', lambda m: f'{m.group(1)}="{prefix}{m.group(2)}"', head)


def post_page(p, body):
    t = html.escape(p["title"])
    d = when(p["post_date"])
    sub = f'\n  <p class="subtitle">{html.escape(p["subtitle"])}</p>' if p.get("subtitle") else ""
    audio = ""
    if p.get("podcast_url"):
        audio = f'\n<audio controls preload="none" src="{html.escape(p["podcast_url"], quote=True)}"></audio>'
    canon = p.get("canonical_url") or f"{SITE}/p/{p['slug']}"
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{t} · Already Happened Labs</title>
  <link rel="canonical" href="{html.escape(canon, quote=True)}">
  <link rel="icon" type="image/png" sizes="32x32" href="../assets/favicon-32.png">
  <link rel="icon" type="image/png" sizes="512x512" href="../assets/favicon.png">
  <link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@500&display=swap">
  <link rel="stylesheet" href="../style.css">
</head>
<body>

{site_header("../")}

<main class="wrap">
<article class="post">
<header>
  <h1>{t}</h1>{sub}
  <p class="date">{d.day} {MONTHS[d.month - 1]} {d.year}</p>
</header>{audio}
{body}
</article>
</main>

</body>
</html>
"""


def write_list(posts):
    items = "\n".join(
        f'    <li data-slug="{p["slug"]}"><a href="blog/{p["slug"]}.html">{html.escape(p["title"])}</a>'
        f'<p class="date">{MONTHS[when(p["post_date"]).month - 1]} {when(p["post_date"]).year}</p></li>'
        for p in posts)
    page = LIST.read_text()
    block = f'<main class="wrap">\n  <ul class="paper-list">\n    <!-- posts:start -->\n{items}\n    <!-- posts:end -->\n  </ul>\n</main>'
    page = re.sub(r'<main class="wrap">.*?</main>', lambda m: block, page, flags=re.S)
    LIST.write_text(page)


def main():
    count = int(sys.argv[1]) if len(sys.argv) > 1 else 10
    listing = json.loads(fetch(f"{SITE}/api/v1/archive?sort=new&limit={count}"))
    if isinstance(listing, dict):
        listing = listing.get("posts", [])
    posts = [json.loads(fetch(f"{SITE}/api/v1/posts/{p['slug']}")) for p in listing][:count]
    posts = [p for p in posts if p.get("audience", "everyone") == "everyone"]
    local = {p["slug"] for p in posts}
    if (OUT / "img").exists():
        shutil.rmtree(OUT / "img")
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.html"):
        old.unlink()
    for p in posts:
        body = clean_body(p.get("body_html") or "", p["slug"], local)
        (OUT / f"{p['slug']}.html").write_text(post_page(p, body))
        print("wrote", p["slug"])
    write_list(posts)
    subprocess.run([sys.executable, str(ROOT / "stamp.py")], check=True)


if __name__ == "__main__":
    main()
