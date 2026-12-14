#!/usr/bin/env python3
"""Build the public Sa Editions site from the app page.

Usage:
  python3 tools/build.py APP_HTML PHOTOS_DIR FILMS_DIR
  python3 tools/build.py --seo-only     rewrite only the search-engine pages and
                                        the home page head, on the public/ already built

APP_HTML    the app's index.html (as published in the claude.ai artifact)
PHOTOS_DIR  folder holding the app's p/*.webp files
FILMS_DIR   folder holding the app's v/*.mp4 files

What it does:
  * bakes the studio settings kept in state/*.json (room, lights, editions,
    Subjects layout, edition sales, photo order) into the page, because the public site
    has no access to the app's shared store;
  * moves the large embedded pictures (IMG and AL in the asset pack) out of
    the page into separate, content-hashed files under public/i and public/a,
    so the first visit downloads far less;
  * copies photos and films, and writes public/_headers for long caching of
    the hashed files;
  * removes the claude.ai page wrapper, so the site is one clean HTML document;
  * writes the search-engine pages (tools/seo.py): one page per piece, an
    index of all pieces, About, link-preview pictures, sitemap.xml, robots.txt,
    and the home page's title, description and structured data.
The site address and the contact e-mail used in those pages are read from
state/site.json ("url", "email"): change the e-mail there, once, to change it everywhere.
The result is written to public/, which Cloudflare Pages serves.
"""
import base64, hashlib, json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public")
STATE = os.path.join(ROOT, "state")
EXT = {"image/webp": "webp", "image/jpeg": "jpg", "image/png": "png",
       "image/gif": "gif", "image/svg+xml": "svg"}


def load_state(name, default):
    p = os.path.join(STATE, name)
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else default


def js(o):
    t = json.dumps(o, separators=(",", ":"), ensure_ascii=False)
    if "</" in t:
        raise SystemExit("refusing to bake data containing '</'")
    return t


def unwrap(s):
    """The app as saved from claude.ai sits inside a small host page:
    <!doctype html><html><head>HOST STYLE</head><body> APP DOCUMENT  LATE SCRIPTS </body></html>.
    Keep the app document, move the host style into its head and the late scripts into its body."""
    m = re.match(r"(?is)\s*<!doctype html><html><head>(.*?)</head><body>\s*(<!DOCTYPE html>.*)$", s)
    if not m:
        return s
    host_head, rest = m.group(1), m.group(2)
    end = rest.rfind("</body>")
    inner_end = rest.find("</body>\n</html>")
    if inner_end < 0 or end <= inner_end:
        return s
    inner, late = rest[:inner_end], rest[inner_end + len("</body>\n</html>"):end]
    style = "".join(re.findall(r"(?is)<style>.*?</style>", host_head))
    inner = inner.replace("<head>", "<head>" + style, 1)
    return inner + late + "</body>\n</html>\n"


def main(app_html, photos, films):
    s = open(app_html, encoding="utf-8").read()

    # 1) bake studio settings just before the app's first render
    bake = ("/* public site: studio settings baked in */window.SA_SITE=true;try{"
            f"ROOMCFG={js(load_state('room.json', None))};"
            f"Object.assign(LIGHTS,{js(load_state('lights.json', {}))});"
            f"Object.assign(EDB,{js(load_state('editions.json', {}))});"
            f"Object.assign(SJPOS,{js(load_state('subj.json', {}))});"
            f"EDSOLD=Object.assign({{}},{js(load_state('edsold.json', {}))},EDSOLD)"
            "}catch(_){}"
            f"try{{Object.assign(FILMFIT,{js(load_state('filmfit.json', {}))});filmFitApply()}}catch(_){{}}"
            f"try{{Object.assign(IXS,{js(load_state('ixscale.json', {}))})}}catch(_){{}}"
            f"try{{Object.assign(LAY,{js(load_state('layout.json', {}))});layApply()}}catch(_){{}}"
            f"try{{Object.assign(ORD,{js(load_state('photoord.json', {}))});ordAll()}}catch(_){{}}\n")
    anchor = "renderChrome(); route();"
    if s.count(anchor) != 1:
        raise SystemExit("render anchor not found exactly once")
    s = s.replace(anchor, bake + anchor)

    # 2) move embedded pictures out of the asset pack
    i = s.find("const PACK=")
    j = s.find("\n", i)
    body = s[i + len("const PACK="):j].rstrip().rstrip(";")
    pack = json.loads(body)
    if os.path.exists(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    # private collections (Love Collection, Future Fossils): their pictures go to public/members/i,
    # which worker.js serves only after the members' password; the public page gets none of them.
    private = private_keys(s, pack)
    mpack = json.loads(json.dumps(pack))
    moved = 0
    for group, folder in (("IMG", "i"), ("AL", "a")):
        os.makedirs(os.path.join(OUT, folder), exist_ok=True)
        for key, val in list(pack.get(group, {}).items()):
            m = re.match(r"data:([a-z]+/[a-z0-9.+-]+);base64,(.*)$", val or "", re.S)
            if not m or m.group(1) not in EXT:
                continue
            raw = base64.b64decode(m.group(2))
            h = hashlib.sha1(raw).hexdigest()[:10]
            safe = re.sub(r"[^A-Za-z0-9_-]", "_", key)
            if group == "IMG" and key in private:
                name = f"members/i/{safe}.{h}.{EXT[m.group(1)]}"
                os.makedirs(os.path.join(OUT, "members", "i"), exist_ok=True)
                pack[group][key] = ""
            else:
                name = f"{folder}/{safe}.{h}.{EXT[m.group(1)]}"
                pack[group][key] = name
            with open(os.path.join(OUT, name), "wb") as f:
                f.write(raw)
            mpack[group][key] = name
            moved += 1
    pack["LS"] = []
    dumps = lambda o: json.dumps(o, separators=(",", ":"), ensure_ascii=False)
    sm = s[:i] + "const PACK=" + dumps(mpack) + ";" + s[j:]
    s = s[:i] + "const PACK=" + dumps(pack) + ";" + s[j:]
    sm = sm.replace("const APP=1;", "const APP=3;", 1)
    s = strip_private_text(s)

    # 2b) every other large inline file (films, posters, fonts, logo, pattern tiles) -> its own hashed file,
    #     so the page itself stays small and the browser caches and streams these separately
    big_ext = dict(EXT, **{"video/mp4": "mp4", "font/woff": "woff", "font/woff2": "woff2", "font/ttf": "ttf", "application/font-woff": "woff"})
    def _out(m):
        nonlocal moved
        mime, b64 = m.group(1), m.group(2)
        if mime not in big_ext:
            return m.group(0)
        raw = base64.b64decode(b64)
        name = f"i/x.{hashlib.sha1(raw).hexdigest()[:12]}.{big_ext[mime]}"
        p = os.path.join(OUT, name)
        if not os.path.exists(p):
            with open(p, "wb") as f:
                f.write(raw)
        moved += 1
        return name
    s = re.sub(r"data:([a-z]+/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]{4000,})", _out, s)
    sm = re.sub(r"data:([a-z]+/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]{4000,})", _out, sm)

    s = unwrap(s)
    sm = unwrap(sm)
    with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8") as f:
        f.write(s)

    # 3) photos, films, caching rules
    shutil.copytree(photos, os.path.join(OUT, "p"))
    shutil.copytree(films, os.path.join(OUT, "v"))
    with open(os.path.join(OUT, "_headers"), "w") as f:
        f.write("/i/*\n  Cache-Control: public, max-age=31536000, immutable\n"
                "/a/*\n  Cache-Control: public, max-age=31536000, immutable\n"
                "/p/*\n  Cache-Control: public, max-age=86400\n"
                "/v/*\n  Cache-Control: public, max-age=604800\n"
                "/catalogues/list.json\n  Cache-Control: no-cache\n  Access-Control-Allow-Origin: *\n"
                "/catalogues/*\n  Cache-Control: public, max-age=3600\n  Access-Control-Allow-Origin: *\n"
                "/\n  Cache-Control: no-cache\n"
                "/index.html\n  Cache-Control: no-cache\n"
                "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n"
                "  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()\n"
                "  Strict-Transport-Security: max-age=15552000\n"
                "  Content-Security-Policy: upgrade-insecure-requests; frame-ancestors 'self'; object-src 'none'; base-uri 'self'\n")
    # 4) search-engine pages, then the home page's own head
    s = seo_pages(s)
    # tab icons as real files: Safari ignores data: icons and falls back to a letter in a circle
    brand = os.path.join(STATE, "brand")
    for n, out in (("favicon.ico", "favicon.ico"), ("favicon-32.png", "favicon-32.png"), ("favicon-512.png", "favicon-512.png"), ("sa-apple180.png", "apple-touch-icon.png"),
                   ("googleef38dd41548a3d4c.html", "googleef38dd41548a3d4c.html")):  # Google Search Console ownership file
        shutil.copy(os.path.join(brand, n), os.path.join(OUT, out))
    s = re.sub(r'<link rel="(?:icon|apple-touch-icon)"[^>]*>', "", s)
    s = s.replace("</head>", '<link rel="icon" href="/favicon.ico?v=4" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=4"><link rel="icon" type="image/png" sizes="512x512" href="/favicon-512.png?v=4"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=4"></head>', 1)
    with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8") as f:
        f.write(s)
    # the members' page (served at /members behind worker.js): same app in its private-collections mode
    sm = re.sub(r'<link rel="(?:icon|apple-touch-icon)"[^>]*>', "", sm)
    sm = sm.replace("</head>", '<meta name="robots" content="noindex,nofollow"><link rel="icon" href="/favicon.ico?v=4" sizes="any"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=4"></head>', 1)
    with open(os.path.join(OUT, "members.html"), "w", encoding="utf-8") as f:
        f.write(sm)
    print(f"members page: {len(private)} private pictures in public/members/i, members.html {os.path.getsize(os.path.join(OUT, 'members.html'))/1e6:.1f} MB")
    size = os.path.getsize(os.path.join(OUT, "index.html"))
    print(f"moved {moved} pictures out of the page; index.html is now {size/1e6:.1f} MB")
    # downloadable catalogues published from Sa hub: state/catalogues/* -> public/catalogues/ (see tools/catalogues.py)
    from catalogues import mirror
    print(mirror())
    # a design test page (not indexed), kept between builds: state/testpage/* -> public/
    tp = os.path.join(STATE, "testpage")
    if os.path.isdir(tp):
        for root_, _, files_ in os.walk(tp):
            for fn in files_:
                src = os.path.join(root_, fn)
                dst = os.path.join(OUT, os.path.relpath(src, tp))
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy(src, dst)
        print("copied the test page (state/testpage) into public/")


def private_keys(s, pack):
    """Picture keys of the private collections: Love Seat (PACK.LS) and Future Fossils (JEWEL, JSINGLE)."""
    keys = {k for x in pack.get("LS", []) for k in x.get("imgs", [])}
    for name in ("JEWEL", "JSINGLE"):
        m = re.search(r"const %s=\[([^\]]*)\]" % name, s)
        if m:
            keys |= set(re.findall(r'"([^"]+)"', m.group(1)))
    return keys


def _object_end(s, k):
    """Index just past the JS object literal that starts at s[k] == '{' (strings respected)."""
    d, q, esc = 0, None, False
    for p in range(k, len(s)):
        c = s[p]
        if q:
            if esc: esc = False
            elif c == "\\": esc = True
            elif c == q: q = None
            continue
        if c in "\"'`": q = c
        elif c == "{": d += 1
        elif c == "}":
            d -= 1
            if d == 0: return p + 1
    raise SystemExit("unbalanced object literal")


def strip_private_text(s):
    """The public page keeps no Love Collection texts (they live only in members.html)."""
    i = s.find("const LTXT=")
    if i >= 0:
        k = s.find("{", i); e = _object_end(s, k)
        s = s[:k] + "{en:{},fa:{}}" + s[e:]
    i = s.find("const TRX=")
    if i >= 0:
        k = s.find("{", i); e = _object_end(s, k)
        try:
            trx = json.loads(s[k:e])
            for v in trx.values():
                if isinstance(v, dict): v.pop("love", None)
            s = s[:k] + json.dumps(trx, separators=(",", ":"), ensure_ascii=False) + s[e:]
        except ValueError:
            print("note: TRX is not plain JSON; its Love Collection texts were left in place")
    return s


def seo_pages(s):
    """Write the static pages and put the home page's head and <noscript> into s (the app page)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import seo
    cfg = load_state("site.json", {})
    site = cfg.get("url", "https://sa-editions.com")
    brand = os.path.join(STATE, "brand")
    org, pieces = seo.build(OUT, os.path.dirname(os.path.abspath(__file__)), site,
                            {n: os.path.join(brand, n) for n in ("sa-logo.png", "sa-k64.png", "sa-w64.png", "sa-apple180.png")},
                            email=cfg.get("email"))
    head, noscript = seo.home_head(site, org, pieces)
    a, b = seo.HOME_MARK
    if a in s:  # page built before: replace the previous head and noscript
        s = s[:s.index(a)] + head + s[s.index(b) + len(b):]
        s = re.sub(r"(?s)<noscript><main><h1>.*?</noscript>", lambda _: noscript, s, count=1)
    elif s.count("<title>Sa</title>") == 1 and "<title>Sa</title><meta name=\"description\"" not in s:
        s = s.replace("<title>Sa</title>", head, 1)
        s = s.replace("<body>", "<body>" + noscript, 1)
    else:  # public/ built by the older version of this script (head without markers)
        n0 = len(s)
        s = re.sub(r'(?s)<title>[^<]*</title><meta name="description".*?<link rel="sitemap"[^>]*>(?:<script type="application/ld\+json">.*?</script>){2}',
                   lambda _: head, s, count=1)
        if len(s) == n0 and head not in s:
            raise SystemExit("home head not found")
        s = re.sub(r"(?s)<noscript><main><h1>.*?</noscript>", lambda _: noscript, s, count=1)
    s = re.sub(r"<html lang=\"fa\" dir=\"rtl\">", '<html lang="en" dir="ltr">', s, count=1)
    print(f"wrote {len(pieces)} piece pages and spec sheets, /pieces/, /collections/, /designers/, /editions/, /about/, /contact/, sitemap.xml, robots.txt for {site}")
    return s


def seo_only():
    p = os.path.join(OUT, "index.html")
    s = open(p, encoding="utf-8").read()
    s = seo_pages(s)
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)


if __name__ == "__main__":
    if sys.argv[1:] == ["--seo-only"]:
        seo_only()
    elif len(sys.argv) != 4:
        raise SystemExit(__doc__)
    else:
        main(*sys.argv[1:])
