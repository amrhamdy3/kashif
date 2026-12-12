# -*- coding: utf-8 -*-
"""Build the Kashif marketing site: Arabic home, English home, and both download pages."""

import hashlib
import os
import re

import content_ar as AR
import content_en as EN

BASE = "https://kashif-site-ujs.pages.dev"
APP = "https://kashif-cqk.pages.dev"
VERSION = "2.5.0"

# Where the desktop artifacts will be published. GitHub Releases on the public
# repo: Cloudflare Pages refuses single assets over 25 MiB, and the AppImage is
# far past that, so the binaries cannot live on this site.
RELEASE_BASE = "https://github.com/amrhamdy3/kashif-releases/releases/download/kashif-v%s/" % VERSION

HERE = os.path.dirname(os.path.abspath(__file__))


def asset_v(name):
    with open(os.path.join(HERE, name), "rb") as fh:
        return hashlib.sha1(fh.read()).hexdigest()[:8]


CSS_V = asset_v("styles.css")
JS_V = asset_v("site.js")

YES = {"ar": "مدعوم", "en": "supported"}
NO = {"ar": "غير مدعوم", "en": "not supported"}

CHROME = {
    "ar": {
        "nav_dl": "التحميل",
        "home": "الرئيسية",
        "foot_app": "افتح التطبيق",
        "foot_dl": "التحميل",
        "foot_sec": "الأمان",
        "foot_chains": "الشبكات",
        "foot_faq": "أسئلة",
        "foot_ver": "التطبيق نسخة %s" % VERSION,
        "foot_rule": "كاشف مش محفظة، ومش بيطلب منك أي مفتاح.",
        "soon": "في الطريق",
        "dl_aria": "تحميل %s",
        "back": "رجوع للصفحة الرئيسية",
        "dl_title": "التحميل — كاشف",
        "dl_desc": "نسخ كاشف لسطح المكتب: macOS وويندوز ولينكس. نفس التطبيق في غلاف مستقل، بنفس القاعدة: بدون مفاتيح وبدون توقيع.",
        "install": "طريقة التثبيت",
        "pv_title": "سياسة الخصوصية — كاشف",
        "pv_desc": "سياسة الخصوصية في كاشف: إيه اللي بيتخزن، وإيه اللي بيتبعت لمين، ومفيش تتبّع.",
        "foot_pv": "الخصوصية",
        "pv_href": "privacy/",
    },
    "en": {
        "nav_dl": "Download",
        "home": "Home",
        "foot_app": "Open the app",
        "foot_dl": "Download",
        "foot_sec": "Security",
        "foot_chains": "Chains",
        "foot_faq": "FAQ",
        "foot_ver": "App version %s" % VERSION,
        "foot_rule": "Kashif is not a wallet, and never asks you for a key.",
        "soon": "On the way",
        "dl_aria": "Download %s",
        "back": "Back to the home page",
        "dl_title": "Download — Kashif",
        "dl_desc": "Kashif for the desktop: macOS, Windows and Linux. The same app in its own shell, with the same rule: no keys, no signing.",
        "install": "How to install",
        "pv_title": "Privacy policy — Kashif",
        "pv_desc": "Kashif privacy policy: what is stored, what goes where, and no tracking.",
        "foot_pv": "Privacy",
        "pv_href": "privacy/",
    },
}

THEME_SCRIPT = (
    "<script>(function(){try{var t=localStorage.getItem('kashif-site-theme');"
    "if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);}"
    "else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches)"
    "{document.documentElement.setAttribute('data-theme','light');}}catch(e){}})();</script>"
)


def fill(html, mod, prefix, depth, lang):
    """Replace icon, app and asset placeholders."""
    html = html.replace("__APP__", APP)
    html = html.replace("__OPEN_APP__", mod.UI["open_app"])
    html = html.replace("__ARROW__", mod.ICON["arrow"])
    html = html.replace("__LOCK__", mod.ICON["lock"])
    for name, svg in mod.ICON.items():
        html = html.replace("__I_%s__" % name.upper(), svg)
    html = re.sub(r"(?:\.\./)*assets/", prefix + "assets/", html)
    return html


def chain_rows(mod, lang):
    out = []
    for name, bal, tok, app, hist in mod.CHAIN_ROWS:
        cells = []
        for v in (bal, tok, app, hist):
            if v == "yes":
                cells.append('<td class="c"><span class="yes"><span aria-hidden="true">\u2713</span><span class="sr-only">%s</span></span></td>' % YES[lang])
            elif v == "no":
                cells.append('<td class="c"><span class="no"><span aria-hidden="true">\u2014</span><span class="sr-only">%s</span></span></td>' % NO[lang])
            else:
                cells.append('<td class="c"><span class="part">%s</span></td>' % v.split(":", 1)[1])
        out.append("          <tr><th scope=\"row\">%s</th>%s</tr>" % (name, "".join(cells)))
    return "\n".join(out)


def dl_cards(mod, lang, prefix):
    chrome = CHROME[lang]
    cards = []
    for g in mod.DL_GROUPS:
        rows = []
        for r in g["rows"]:
            if r["status"] == "live":
                href = r.get("url") or (RELEASE_BASE + r["file"])
                ctrl = ('<a class="dl-btn" href="%s" download aria-label="%s">%s</a>'
                        % (href, chrome["dl_aria"] % r["name"], mod.ICON["download"]))
            else:
                ctrl = '<span class="dl-soon">%s</span>' % chrome["soon"]
            meta = ""
            if r["status"] == "live" and r.get("sha"):
                meta = ('<p class="dl-meta"><span class="dl-size" dir="ltr">%s</span>'
                        '<span class="dl-sha" dir="ltr">sha256 <code>%s</code></span></p>'
                        % (r["size"], r["sha"]))
            rows.append(
                '          <li class="dl-row">\n'
                '            <div class="dl-info"><b>%s</b><span>%s</span><code class="dl-file">%s</code>%s</div>\n'
                '            %s\n'
                '          </li>' % (r["name"], r["detail"], r["file"], meta, ctrl)
            )
        install = "\n".join("            <li>%s</li>" % line for line in g["install"])
        cards.append(
            '      <article class="dl-card">\n'
            '        <header class="dl-head">\n'
            '          <span class="dl-ico">%s</span>\n'
            '          <div><h2>%s</h2><p>%s</p></div>\n'
            '        </header>\n'
            '        <ul class="dl-rows">\n%s\n        </ul>\n'
            '        <div class="dl-install"><h3>%s</h3><ul>\n%s\n        </ul></div>\n'
            '      </article>' % (mod.ICON[g["icon"]], g["title"], g["meta"], "\n".join(rows), chrome["install"], install)
        )
    return "\n".join(cards)


def head(mod, prefix, canonical, alt_ar, alt_en, title, desc):
    return """<!doctype html>
<html lang="{lang}" dir="{dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{canonical}">
<link rel="alternate" hreflang="ar" href="{alt_ar}">
<link rel="alternate" hreflang="en" href="{alt_en}">
<link rel="alternate" hreflang="x-default" href="{alt_ar}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Kashif">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{base}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{og_alt}">
<meta property="og:locale" content="{oglocale}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0A1020" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#F6F4EF" media="(prefers-color-scheme: light)">
<link rel="stylesheet" href="{p}styles.css?v={cssv}">
<link rel="icon" href="{p}assets/icons/favicon.ico" sizes="any">
<link rel="icon" href="{p}assets/icons/mark-brass.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="{p}assets/icons/apple-touch-icon.png">
{theme}
</head>
""".format(lang=mod.SITE["lang"], dir=mod.SITE["dir"], title=title, desc=desc, canonical=canonical,
           alt_ar=alt_ar, alt_en=alt_en, base=BASE, og_alt=mod.SITE["og_alt"], p=prefix, cssv=CSS_V,
           oglocale="ar_EG" if mod.SITE["lang"] == "ar" else "en_US", theme=THEME_SCRIPT)


def header(mod, prefix, nav, lang_href, download_href, is_download, home_href):
    links = "\n".join('        <a href="%s">%s</a>' % (h, t) for h, t in nav)
    dl = ('<a href="%s">%s</a>' % (download_href, CHROME[mod.SITE["lang"]]["nav_dl"]))
    if not is_download:
        links += "\n        " + dl
    return """<body>
<a class="skip-link" href="#main">{skip}</a>
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="{home}" aria-label="Kashif">
      <span class="mark">{mark}</span>
      <span class="brand-name"><b>كاشف</b><span>{tag}</span></span>
    </a>
    <nav class="nav" aria-label="Sections">
{links}
    </nav>
    <div class="top-actions">
      <button class="icon-btn" type="button" data-theme-toggle aria-pressed="false"
              data-label-light="{tl}" data-label-dark="{td}" aria-label="{td}">{sun}{moon}</button>
      <a class="lang-btn" href="{lang_href}" hreflang="{other}" lang="{other}">{lang_label}</a>
    </div>
  </div>
</header>
<main id="main">
""".format(skip=mod.UI["skip"], home=home_href,
           mark=mod.ICON["mark"], tag=mod.UI["brand_tag"], links=links,
           tl=mod.UI["theme_light"], td=mod.UI["theme_dark"],
           sun=mod.ICON["sun"], moon=mod.ICON["moon"], lang_href=lang_href,
           other="en" if mod.SITE["lang"] == "ar" else "ar", lang_label=mod.UI["lang_label"])


def footer(mod, prefix, home_href, dl_href):
    c = CHROME[mod.SITE["lang"]]
    return """</main>
<footer class="foot">
  <div class="wrap foot-in">
    <div class="foot-brand">
      <span class="mark">{mark}</span>
      <div><b>كاشف · Kashif</b><span>{tag}</span></div>
    </div>
    <nav class="foot-links" aria-label="Footer">
      <a href="{app}">{foot_app}</a>
      <a href="{dl}">{foot_dl}</a>
      <a href="{home}#security">{foot_sec}</a>
      <a href="{home}#chains">{foot_chains}</a>
      <a href="{home}#faq">{foot_faq}</a>
      <a href="{pv}">{foot_pv}</a>
    </nav>
    <p class="foot-meta">{rule}<span class="dot">·</span>{ver}<span class="dot">·</span>kashif-site-ujs.pages.dev</p>
  </div>
</footer>
<script src="{p}site.js?v={jsv}" defer></script>
</body>
</html>
""".format(mark=mod.ICON["mark"], tag=mod.UI["brand_tag"], app=APP, dl=dl_href, home=home_href,
           foot_app=c["foot_app"], foot_dl=c["foot_dl"], foot_sec=c["foot_sec"],
           foot_chains=c["foot_chains"], foot_faq=c["foot_faq"], pv=c["pv_href"], foot_pv=c["foot_pv"],
           rule=c["foot_rule"], ver=c["foot_ver"], p=prefix, jsv=JS_V)


def build_home(mod, prefix, depth, canonical, alt_ar, alt_en, home_href, lang_href):
    lang = mod.SITE["lang"]
    body = "\n".join([mod.HERO, mod.FACTS, mod.PROBLEM, mod.HOW, mod.FEATURES,
                      mod.SECURITY, mod.CHAINS, mod.LIMITS, mod.SHOTS, mod.FAQ, mod.CLOSE])
    body = fill(body, mod, prefix, depth, lang)
    body = body.replace("__CHAIN_ROWS__", chain_rows(mod, lang))
    html = head(mod, prefix, canonical, alt_ar, alt_en, mod.SITE["title"], mod.SITE["desc"])
    html += header(mod, prefix, mod.NAV, lang_href, "download/", False, home_href)
    html += body
    html += footer(mod, prefix, home_href, "download/")
    return html


def build_download(mod, prefix, depth, canonical, alt_ar, alt_en, home_href, lang_href):
    lang = mod.SITE["lang"]
    c = CHROME[lang]
    intro = mod.DL_INTRO
    foot = mod.DL_FOOT
    body = """
<section class="hero dl-hero">
  <div class="wrap hero-in">
    <div class="hero-copy">
      <p class="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p class="lead">{lead}</p>
      <p class="hero-note">{info} <span>{note}</span></p>
    </div>
  </div>
</section>
<section class="block dl-block">
  <div class="wrap">
    <div class="dl-grid">
{cards}
    </div>
    <div class="dl-foot">
      <div class="dl-foot-col">
        <h3>{st}</h3>
        <p>{sb}</p>
      </div>
      <div class="dl-foot-col">
        <h3>{vt}</h3>
        <p>{vb}</p>
      </div>
    </div>
    <p class="hint-row"><a href="{home}">{back}</a></p>
  </div>
</section>
""".format(eyebrow=intro["eyebrow"], title=intro["title"], lead=intro["lead"],
           info=mod.ICON["info"], note=intro["note"], cards=dl_cards(mod, lang, prefix),
           st=foot["status_title"], sb=foot["status_body"], vt=foot["versions_title"],
           vb=foot["versions_body"], back=c["back"], home=home_href)

    html = head(mod, prefix, canonical, alt_ar, alt_en, c["dl_title"], c["dl_desc"])
    nav = [(home_href, c["home"])]
    html += header(mod, prefix, nav, lang_href, "", True, home_href)
    html += body
    html += footer(mod, prefix, home_href, "")
    return html



def build_privacy(mod, prefix, depth, canonical, alt_ar, alt_en, home_href, lang_href):
    lang = mod.SITE["lang"]
    c = CHROME[lang]
    p = mod.PRIVACY
    body = """
<section class="hero dl-hero">
  <div class="wrap hero-in">
    <div class="hero-copy">
      <p class="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p class="hero-note"><span>{updated}</span></p>
    </div>
  </div>
</section>
<section class="block">
  <div class="wrap legal">
{body}
    <p class="hint-row"><a href="{home}">{back}</a></p>
  </div>
</section>
""".format(eyebrow=p["eyebrow"], title=p["title"], updated=p["updated"],
           body=p["body"], home=home_href, back=c["back"])

    html = head(mod, prefix, canonical, alt_ar, alt_en, c["pv_title"], p["desc"])
    nav = [(home_href, c["home"])]
    html += header(mod, prefix, nav, lang_href, "download/", False, home_href)
    html += body
    html += footer(mod, prefix, home_href, "download/")
    return html


PAGES = [
    # path, builder, prefix, depth, canonical, home_href, lang_href
    ("index.html", build_home, "", 0, BASE + "/", "./", "en/"),
    ("en/index.html", build_home, "../", 1, BASE + "/en/", "../", "../"),
    ("download/index.html", build_download, "../", 1, BASE + "/download/", "../", "../en/download/"),
    ("en/download/index.html", build_download, "../../", 2, BASE + "/en/download/", "../../", "../../download/"),
    ("privacy/index.html", build_privacy, "../", 1, BASE + "/privacy/", "../", "../en/privacy/"),
    ("en/privacy/index.html", build_privacy, "../../", 2, BASE + "/en/privacy/", "../../", "../../privacy/"),
]

# Arabic and English twins, so hreflang is right on every page.
ALTERNATES = {
    "index.html": (BASE + "/", BASE + "/en/"),
    "en/index.html": (BASE + "/", BASE + "/en/"),
    "download/index.html": (BASE + "/download/", BASE + "/en/download/"),
    "en/download/index.html": (BASE + "/download/", BASE + "/en/download/"),
    "privacy/index.html": (BASE + "/privacy/", BASE + "/en/privacy/"),
    "en/privacy/index.html": (BASE + "/privacy/", BASE + "/en/privacy/"),
}

for path, builder, prefix, depth, canonical, home_href, lang_href in PAGES:
    alt_ar, alt_en = ALTERNATES[path]
    mod = AR if path in ("index.html", "download/index.html", "privacy/index.html") else EN
    html = builder(mod, prefix, depth, canonical, alt_ar, alt_en, home_href, lang_href)
    out = os.path.join(HERE, path)
    os.makedirs(os.path.dirname(out) or HERE, exist_ok=True)
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(html)
    print("wrote %s (%d bytes)" % (path, len(html.encode("utf-8"))))
