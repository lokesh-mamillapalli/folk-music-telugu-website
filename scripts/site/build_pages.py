"""Regenerate the site's HTML pages with a shared head, header and footer.

Run from anywhere:  python3 scripts/site/build_pages.py
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
P = str(HERE.parents[1])

FONTS = ("https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,500"
         "&family=Inter:wght@400;500;600&family=Noto+Sans+Telugu:wght@400;500;600&family=Noto+Serif+Telugu:wght@500;600;700&display=swap")

FAVICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23a8431f'/%3E"
           "%3Cg fill='none' stroke='%23fffaf1' stroke-width='2' stroke-linejoin='round'%3E%3Cpath d='M20 7c4.5 4.3 4.5 8.7 0 13-4.5-4.3-4.5-8.7 0-13Zm0 26c-4.5-4.3-4.5-8.7 0-13 4.5 4.3 4.5 8.7 0 13ZM7 20c4.3-4.5 8.7-4.5 13 0-4.3 4.5-8.7 4.5-13 0Zm26 0c-4.3 4.5-8.7 4.5-13 0 4.3-4.5 8.7-4.5 13 0Z'/%3E%3C/g%3E%3C/svg%3E")

THEME_SCRIPT = ("<script>(function(){var t;try{t=localStorage.getItem('folkSite_theme')}catch(e){}"
                "if(t!=='light'&&t!=='dark'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}"
                "document.documentElement.setAttribute('data-theme',t)})();</script>")

BRAND_MARK = """<svg class="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <circle cx="20" cy="20" r="18.5" stroke="currentColor" stroke-width="1.6"/>
            <path d="M20 7.5c4.2 4 4.2 8.2 0 12.3-4.2-4.1-4.2-8.3 0-12.3Zm0 25c-4.2-4-4.2-8.2 0-12.3 4.2 4.1 4.2 8.3 0 12.3ZM7.5 20c4-4.2 8.2-4.2 12.3 0-4.1 4.2-8.3 4.2-12.3 0Zm25 0c-4 4.2-8.2 4.2-12.3 0 4.1-4.2 8.3-4.2 12.3 0Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
            <circle cx="11.5" cy="11.5" r="1.5" fill="currentColor"/><circle cx="28.5" cy="11.5" r="1.5" fill="currentColor"/>
            <circle cx="11.5" cy="28.5" r="1.5" fill="currentColor"/><circle cx="28.5" cy="28.5" r="1.5" fill="currentColor"/>
          </svg>"""


def head(title, description, prefix):
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="{description}" />
  <meta name="theme-color" content="#a8431f" />
  <title>{title}</title>
  <link rel="icon" href="{FAVICON}" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="{FONTS}" rel="stylesheet">
  <link rel="stylesheet" href="{prefix}assets/css/styles.css" />
  {THEME_SCRIPT}
</head>"""


def header(prefix, current):
    items = [
        ("home", f"{prefix}index.html", "Home"),
        ("andhra", f"{prefix}songs/andhra.html", "Andhra Songs"),
        ("telangana", f"{prefix}songs/telangana.html", "Telangana Songs"),
        ("womensongs", f"{prefix}songs/women.html", "Women’s Songs"),
        ("women", f"{prefix}women/index.html", "Women’s Songs Research"),
        ("instruments", f"{prefix}instruments/index.html", "Instruments"),
        ("artists", f"{prefix}artists/index.html", "Artists"),
        ("contribute", f"{prefix}contribute/index.html", "Contribute"),
        ("admin", f"{prefix}admin/login.html", "Admin"),
    ]
    if current == "admin":
        # Contributing is for site visitors, so admin pages leave the link out.
        items = [item for item in items if item[0] != "contribute"]
    current_attr = ' aria-current="page"'
    links = "\n".join(
        f'          <a href="{href}"{current_attr if key == current else ""}>{label}</a>' for key, href, label in items
    )
    return f"""<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="container nav-wrap">
      <a class="brand" href="{prefix}index.html" aria-label="Telugu Folk Songs — home">
        <span class="brand-text">
          <span class="brand-name">Telugu Folk Songs</span>
          <span class="brand-te" lang="te">తెలుగు జానపద గీతాలు</span>
        </span>
      </a>
      <div class="nav-actions">
        <nav class="nav-links" id="site-nav" aria-label="Main">
{links}
        </nav>
        <button id="theme-toggle" class="btn-icon theme-toggle" type="button" aria-label="Switch between light and dark theme">
          <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/></svg>
          <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        </button>
        <button id="nav-toggle" class="btn-icon nav-toggle" type="button" aria-controls="site-nav" aria-expanded="false" aria-label="Open menu">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
      </div>
    </div>
  </header>
"""


def footer(prefix, current=""):
    contribute = "" if current == "admin" else f'''
          <li><a href="{prefix}contribute/index.html">Contribute a song</a></li>'''
    return f"""
  <footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-about">
        <a class="brand" href="{prefix}index.html">
          {BRAND_MARK}
          <span class="brand-text">
            <span class="brand-name">Telugu Folk Songs</span>
            <span class="brand-te" lang="te">తెలుగు జానపద గీతాలు</span>
          </span>
        </a>
        <p>A digital archive of folk songs from Andhra Pradesh and Telangana: original Telugu lyrics, transliteration, line-by-line English translation and notes on every song.</p>
      </div>
      <nav class="footer-links" aria-label="Footer">
        <h4>Explore</h4>
        <ul>
          <li><a href="{prefix}songs/andhra.html">Andhra Pradesh Songs</a></li>
          <li><a href="{prefix}songs/telangana.html">Telangana Songs</a></li>
          <li><a href="{prefix}songs/index.html">All Songs</a></li>
          <li><a href="{prefix}songs/women.html">Women’s Songs</a></li>
          <li><a href="{prefix}women/index.html">Women’s Songs Research</a></li>
          <li><a href="{prefix}instruments/index.html">Instruments</a></li>
          <li><a href="{prefix}artists/index.html">Artists</a></li>{contribute}
        </ul>
      </nav>
      <div class="footer-project">
        <h4>The project</h4>
        <p class="project-title">Folk Music of Andhra Pradesh and Telangana: A Linguistic, Musical, and Cultural Study</p>
        <p class="project-title"><a href="{prefix}women/index.html">Women’s Voices in Telugu Folk Music: A Linguistic, Cultural and Musical Study</a></p>
        <p>Y. Suneetha Reddy · Prof. T. K. Saroja</p>
      </div>
    </div>
    <div class="container footer-bottom">
      <p>Recordings belong to their original artists and labels. Each song page links to its source.</p>
      <a href="{prefix}admin/login.html">Admin</a>
    </div>
  </footer>
"""


def scripts(prefix, names):
    tags = "\n".join(f'  <script src="{prefix}assets/js/{name}"></script>' for name in ["data.js", "common.js", *names])
    return f"{tags}\n</body>\n</html>\n"


def page(path, title, description, prefix, current, main, js):
    html = head(title, description, prefix) + "\n" + header(prefix, current) + "\n" + main.strip("\n") + "\n" + footer(prefix, current) + "\n" + scripts(prefix, js)
    target = Path(P) / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(html, encoding="utf-8")
    print("wrote", path)


# ---------------------------------------------------------------- song lists
FILTERS = """
      <section class="filters-panel" aria-label="Filter songs">
        <div class="filter-grid">
          <label>
            Search
            <input id="songs-search" type="search" placeholder="Title, lyrics, artist… (Telugu or English)" />
          </label>
          <label>
            Category
            <select id="filter-category"></select>
          </label>
          <label>
            Artist
            <select id="filter-artist"></select>
          </label>
          <label>
            Sort
            <select id="sort-by">
              <option value="latest">Collection order</option>
              <option value="alphabetical">A to Z</option>
            </select>
          </label>
        </div>
      </section>"""


def song_list_main(region, eyebrow, h1, te, lead, links, heading, section=""):
    region_attr = f' data-region="{region}"' if region else ""
    if section:
        region_attr = f' data-section="{section}"' 
    eyebrow_html = f'        <p class="eyebrow">{eyebrow}</p>' if eyebrow else ""
    lead_html = f'\n        <p class="page-hero__lead">{lead}</p>' if lead else ""
    return f"""
  <main id="main" class="page-content"{region_attr}>
    <section class="page-hero">
      <div class="dot-field" aria-hidden="true"></div>
      <div class="container">
{eyebrow_html}
        <h1>{h1}</h1>
        <p class="page-hero__te" lang="te">{te}</p>{lead_html}
        <p class="page-hero__links">{links}</p>
      </div>
    </section>

    <div class="container">
{FILTERS}

      <section class="results">
        <div class="section-head">
          <h2>{heading}</h2>
          <p id="songs-count" class="muted" aria-live="polite"></p>
        </div>
        <div id="songs-grid" class="song-grid"></div>
      </section>
    </div>
  </main>
"""


page(
    "songs/andhra.html",
    "Andhra Pradesh Folk Songs | Telugu Folk Songs",
    "Folk songs from Andhra Pradesh with Telugu lyrics, transliteration, English translation and notes on each song.",
    "../", "andhra",
    song_list_main(
        "Andhra", "", "Andhra Pradesh Folk Songs", "ఆంధ్రప్రదేశ్ జానపద గీతాలు",
        "",
        '<a class="text-link" href="telangana.html">Telangana songs →</a><a class="text-link" href="../artists/index.html?region=Andhra">Andhra Pradesh artists →</a><a class="text-link" href="women.html">Women’s songs →</a>',
        "Songs",
    ),
    ["songs.js"],
)

page(
    "songs/telangana.html",
    "Telangana Folk Songs | Telugu Folk Songs",
    "Folk songs from Telangana with Telugu lyrics, transliteration, English translation and notes on each song.",
    "../", "telangana",
    song_list_main(
        "Telangana", "", "Telangana Folk Songs", "తెలంగాణ జానపద గీతాలు",
        "",
        '<a class="text-link" href="andhra.html">Andhra Pradesh songs →</a><a class="text-link" href="../artists/index.html?region=Telangana">Telangana artists →</a><a class="text-link" href="women.html">Women’s songs →</a>',
        "Songs",
    ),
    ["songs.js"],
)

page(
    "songs/women.html",
    "Women’s Folk Songs Collection | Telugu Folk Songs",
    "Telugu women’s folk songs with lyrics, transliteration, English translation, recordings and notes on each song.",
    "../", "womensongs",
    song_list_main(
        "", "", "Women’s Folk Songs", "స్త్రీల జానపద గీతాలు",
        "",
        '<a class="text-link" href="andhra.html">Andhra Pradesh songs →</a><a class="text-link" href="telangana.html">Telangana songs →</a><a class="text-link" href="../women/index.html">Women’s songs research →</a>',
        "Songs", section="women",
    ),
    ["songs.js"],
)

page(
    "songs/index.html",
    "All Songs | Telugu Folk Songs",
    "Browse every Telugu folk song in the collection, from Andhra Pradesh and Telangana.",
    "../", "",
    song_list_main(
        "", "The complete collection", "All Songs", "అన్ని జానపద గీతాలు",
        "Every song in the archive from both regions, with Telugu lyrics, transliteration, English translation and notes.",
        '<a class="text-link" href="andhra.html">Andhra Pradesh songs →</a><a class="text-link" href="telangana.html">Telangana songs →</a><a class="text-link" href="women.html">Women’s songs →</a>',
        "Songs",
    ),
    ["songs.js"],
)

# ---------------------------------------------------------------- song detail
page(
    "songs/song.html",
    "Song | Telugu Folk Songs",
    "Listen to a Telugu folk song and read its lyrics in Telugu, transliteration and English translation, with notes on its meaning.",
    "../", "",
    """
  <main id="main" class="page-content">
    <div class="container" id="song-detail-root">
      <div class="song-hero">
        <div class="skeleton" style="height: 18px; width: 180px;"></div>
        <div class="skeleton" style="height: 56px; width: min(420px, 90%); margin-top: 28px;"></div>
        <div class="skeleton" style="height: 22px; width: 220px; margin-top: 14px;"></div>
      </div>
      <div class="song-layout">
        <div class="song-main"><div class="skeleton" style="height: 120px;"></div><div class="skeleton" style="height: 420px;"></div></div>
        <div class="song-aside"><div class="skeleton" style="height: 260px;"></div></div>
      </div>
    </div>
  </main>
""",
    ["song-detail.js"],
)

# ---------------------------------------------------------------- artists
page(
    "artists/index.html",
    "Artists | Telugu Folk Songs",
    "The singers and performers behind the Telugu folk songs in the collection, from Andhra Pradesh and Telangana.",
    "../", "artists",
    """
  <main id="main" class="page-content">
    <section class="page-hero">
      <div class="dot-field" aria-hidden="true"></div>
      <div class="container">
        <p class="eyebrow">Singers &amp; performers</p>
        <h1>Artists</h1>
        <p class="page-hero__te" lang="te">గాయకులు · కళాకారులు</p>
        <p class="page-hero__lead">The voices behind the collection. Each profile lists the songs an artist performs, and you can view artists from Andhra Pradesh, Telangana or both.</p>
      </div>
    </section>

    <div class="container">
      <div class="artists-toolbar">
        <div id="artist-region-toggle" class="segmented" role="group" aria-label="Show artists by region">
          <button type="button" data-region="All" aria-pressed="true">All Artists</button>
          <button type="button" data-region="Andhra" aria-pressed="false">Andhra Pradesh</button>
          <button type="button" data-region="Telangana" aria-pressed="false">Telangana</button>
        </div>
        <p id="artists-count" class="muted" aria-live="polite"></p>
      </div>
      <div id="artists-grid" class="artist-grid"></div>
    </div>
  </main>
""",
    ["artists.js"],
)

# ---------------------------------------------------------------- song submission form
def song_fields(p, extra_notes=True, admin=False):
    """Form fields shared by the Contribute page and the admin review panel. `p` prefixes every id."""
    note = f"""
          <label class="full-row">
            Note for the reviewer (optional)
            <textarea id="{p}-note" rows="3" maxlength="2000" placeholder="Where the song comes from, who sings it, whether you recorded it yourself…"></textarea>
          </label>""" if extra_notes else ""
    return f"""
          <label>
            <span class="label-row">Telugu title <span class="req">required</span></span>
            <input id="{p}-title-te" type="text" lang="te" maxlength="200" required />
          </label>
          <label>
            <span class="label-row">English title <span class="req">required</span></span>
            <input id="{p}-title-en" type="text" maxlength="200" placeholder="e.g. Bandenaka Bandi" required />
          </label>
          <label>
            <span class="label-row">Region <span class="req">required</span></span>
            <select id="{p}-region" required>
              <option value="">Choose…</option>
              <option value="Andhra">Andhra Pradesh</option>
              <option value="Telangana">Telangana</option>
            </select>
          </label>
          <label>
            <span class="label-row">Category <span class="req">required</span></span>
            <input id="{p}-category" list="{p}-category-options" type="text" maxlength="80" placeholder="e.g. Work &amp; Farming" required />
            <datalist id="{p}-category-options"></datalist>
          </label>
          <label>
            Singers (comma separated, optional)
            <input id="{p}-artist" type="text" maxlength="300" placeholder="Leave blank if not known" />
          </label>
          <label>
            Album or collection (optional)
            <input id="{p}-album" type="text" maxlength="200" />
          </label>
          <label class="full-row">
            {"Audio link" if admin else "Audio link (optional)"}
            <input id="{p}-audio-url" type="url" maxlength="500" placeholder="https://drive.google.com/file/d/…" />
            <span class="hint">{"Required before approving. A Google Drive file shared with “Anyone with the link”, or another direct audio link." if admin else "A Google Drive file shared with “Anyone with the link”, or another direct audio link. Every published song needs a recording, so the admin adds one if you can’t."}</span>
          </label>
          <label>
            Source link label (optional)
            <input id="{p}-link-label" type="text" maxlength="120" placeholder="YouTube performance" />
          </label>
          <label>
            Source link (optional)
            <input id="{p}-link-url" type="url" maxlength="500" placeholder="https://…" />
          </label>
          <label class="full-row">
            <span class="label-row">Telugu lyrics, one line per line <span class="req">required</span></span>
            <textarea id="{p}-lyrics" rows="8" lang="te" maxlength="20000" required></textarea>
          </label>
          <label class="full-row">
            Transliteration (optional, same lines in the same order)
            <textarea id="{p}-transliteration" rows="6" maxlength="20000"></textarea>
          </label>
          <label class="full-row">
            English translation (optional, same lines in the same order)
            <textarea id="{p}-translation" rows="6" maxlength="20000"></textarea>
          </label>
          <label class="full-row">
            About this song, English (optional)
            <textarea id="{p}-summary-en" rows="4" maxlength="5000"></textarea>
          </label>
          <label class="full-row">
            పాట గురించి, Telugu (optional)
            <textarea id="{p}-summary-te" rows="4" lang="te" maxlength="5000"></textarea>
          </label>{note}"""


# ---------------------------------------------------------------- contribute
page(
    "contribute/index.html",
    "Contribute a Song | Telugu Folk Songs",
    "Know a Telugu folk song that is missing from the archive? Create a free account and send it in. An admin reviews every song before it is published.",
    "../", "contribute",
    f"""
  <main id="main" class="page-content">
    <section class="page-hero">
      <div class="container">
        <p class="eyebrow">Contribute</p>
        <h1>Add a song to the archive</h1>
        <p class="page-hero__lead">Know a folk song that is missing? Create a free account and send it in. An admin reviews every song before it appears on the site, and you can follow its progress here.</p>
      </div>
    </section>

    <div class="container contribute-layout">
      <p id="contribute-loading" class="muted">Loading…</p>

      <!-- Signed out -->
      <section id="auth-panel" class="card auth-card" hidden>
        <div class="segmented" role="tablist" aria-label="Sign in or create an account">
          <button type="button" role="tab" id="tab-login" aria-selected="true" aria-pressed="true" aria-controls="login-form">Sign in</button>
          <button type="button" role="tab" id="tab-register" aria-selected="false" aria-pressed="false" aria-controls="register-form">Create account</button>
        </div>

        <form id="login-form" class="admin-form" novalidate>
          <label>
            Email
            <input id="login-email" type="email" autocomplete="username" required />
          </label>
          <label>
            Password
            <input id="login-password" type="password" autocomplete="current-password" required />
          </label>
          <button class="btn" type="submit">Sign in</button>
        </form>

        <form id="register-form" class="admin-form" novalidate hidden>
          <label>
            Your name
            <input id="register-name" type="text" autocomplete="name" maxlength="80" required />
            <span class="hint">Shown to the admin who reviews your songs.</span>
          </label>
          <label>
            Email
            <input id="register-email" type="email" autocomplete="email" maxlength="200" required />
          </label>
          <label>
            Password
            <input id="register-password" type="password" autocomplete="new-password" minlength="8" required />
            <span class="hint">At least 8 characters.</span>
          </label>
          <label class="hp" aria-hidden="true">
            Leave this empty
            <input id="register-website" type="text" tabindex="-1" autocomplete="off" />
          </label>
          <button class="btn" type="submit">Create account</button>
        </form>
        <p id="auth-message" class="form-message" role="status" aria-live="polite"></p>
      </section>

      <!-- Signed in -->
      <div id="contributor-panel" hidden>
        <div class="contributor-bar">
          <p>Signed in as <strong id="contributor-name"></strong> <span class="muted" id="contributor-email"></span></p>
          <button id="contributor-logout" class="btn-secondary" type="button">Sign out</button>
        </div>

        <section class="card" id="submit-card">
          <div class="section-head">
            <h2 id="submit-title">Send a song</h2>
            <button id="submit-cancel" class="btn-secondary" type="button" hidden>Cancel editing</button>
          </div>
          <p class="muted" id="submit-lead">Only the fields marked “required” are needed. The more you add, the faster the song can be published.</p>
          <form id="submit-form" class="admin-form-grid" novalidate>
            <input id="sub-id" type="hidden" />{song_fields("sub")}
            <label class="hp" aria-hidden="true">
              Leave this empty
              <input id="sub-website" type="text" tabindex="-1" autocomplete="off" />
            </label>
            <div class="admin-actions full-row">
              <button class="btn" type="submit" id="submit-btn">Send for review</button>
            </div>
          </form>
          <p id="submit-message" class="form-message" role="status" aria-live="polite"></p>
        </section>

        <section class="card">
          <h2>Your songs</h2>
          <div id="my-submissions" class="submission-list"></div>
        </section>
      </div>

      <aside class="card contribute-guide">
        <h2>Before you send a song</h2>
        <ul>
          <li><strong>Folk songs only:</strong> songs from Andhra Pradesh or Telangana that are sung in villages, at work, at festivals or in movements.</li>
          <li><strong>Lyrics in Telugu script,</strong> one sung line per line. A transliteration and translation are welcome, line by line in the same order.</li>
          <li><strong>Credit the singers</strong> and the album or source if you know them.</li>
          <li><strong>Only share recordings you are allowed to share,</strong> such as your own recordings or ones that are already public.</li>
          <li>An admin may correct spellings or details before publishing. If a song can’t be published, you’ll see the reason here and can edit and send it again.</li>
        </ul>
      </aside>
    </div>
  </main>
""",
    ["contribute.js"],
)


# ---------------------------------------------------------------- admin
page(
    "admin/login.html",
    "Admin Login | Telugu Folk Songs",
    "Admin login for the Telugu Folk Songs archive.",
    "../", "admin",
    """
  <main id="main" class="page-content admin-wrap">
    <section class="card admin-card">
      <p class="eyebrow">Admin</p>
      <h1 style="margin-top: 0.6rem;">Sign in</h1>
      <p class="muted" style="margin-top: 0.4rem;">Only project admins can add or edit songs.</p>
      <form id="admin-login-form" class="admin-form">
        <label>
          Email
          <input id="admin-email" type="email" placeholder="you@example.com" autocomplete="username" required />
        </label>
        <label>
          Password
          <input id="admin-password" type="password" placeholder="••••••••" autocomplete="current-password" required />
        </label>
        <button class="btn" type="submit">Sign in</button>
      </form>
      <p id="admin-login-message" class="muted" aria-live="polite"></p>
    </section>
  </main>
""",
    ["admin-login.js"],
)

admin_src = open(f"{P}/admin/index.html", encoding="utf-8").read()
main_inner = re.search(r"<main[^>]*>(.*)</main>", admin_src, re.S).group(1)
if 'class="container admin-sections"' in main_inner:
    # Already generated once: take just the cards inside the admin-sections wrapper.
    main_inner = re.search(r'<div class="container admin-sections">(.*)</div>\s*$', main_inner, re.S).group(1)
cards = main_inner[main_inner.index('<section class="card">'):].strip()
cards = "\n".join(line[2:] if line.startswith("  ") else line for line in cards.split("\n"))
cards = "\n".join("  " + line if line.strip() else line for line in cards.rstrip().split("\n"))
# The review queue is generated here (not read back from admin/index.html), so it uses its own
# class names and sits before the first plain <section class="card"> that the lines above look for.
review_sections = f"""<section class="card review-card" id="review-section" aria-labelledby="review-heading">
        <div class="section-head">
          <h2 id="review-heading">Submissions</h2>
        </div>
        <p class="muted">Songs sent in by contributors. Nothing here is public until you approve it.</p>
        <div class="segmented review-tabs" id="review-tabs" role="group" aria-label="Show submissions by status">
          <button type="button" data-status="pending" aria-pressed="true">Pending <span class="count" data-count="pending"></span></button>
          <button type="button" data-status="approved" aria-pressed="false">Approved <span class="count" data-count="approved"></span></button>
          <button type="button" data-status="rejected" aria-pressed="false">Rejected <span class="count" data-count="rejected"></span></button>
        </div>
        <div id="review-list" class="submission-list"></div>

        <div id="review-panel" class="review-panel" hidden>
          <div class="section-head">
            <div>
              <h3 id="review-title" lang="te"></h3>
              <p id="review-meta" class="muted"></p>
            </div>
            <button id="review-back" class="btn-secondary" type="button">← Back to list</button>
          </div>
          <div id="review-duplicates" class="notice notice--warn" hidden></div>
          <div id="review-contributor-note" class="review-note" hidden></div>
          <form id="review-form" class="admin-form-grid" novalidate>{song_fields("rev", extra_notes=False, admin=True)}
            <label class="full-row">
              <span class="label-row">Note to the contributor <span class="hint-inline">(needed to reject; shown to them)</span></span>
              <textarea id="rev-review-note" rows="3" maxlength="2000" placeholder="e.g. This song is already on the site, or: please add the Telugu lyrics line by line."></textarea>
            </label>
            <div class="admin-actions full-row" id="review-actions">
              <button class="btn" type="button" id="review-approve">Approve and publish</button>
              <button class="btn-secondary" type="button" id="review-save">Save changes</button>
              <button class="btn-secondary btn-danger" type="button" id="review-reject">Reject</button>
            </div>
          </form>
          <p id="review-message" class="form-message" role="status" aria-live="polite"></p>
        </div>
      </section>

      <section class="card review-card" id="contributors-section">
        <h2>Contributors</h2>
        <p class="muted">People who have registered to send songs. Blocking someone stops them signing in or sending songs.</p>
        <div id="contributor-list" class="contributor-list"></div>
      </section>

      """
cards = "      " + review_sections + cards.lstrip()
page(
    "admin/index.html",
    "Admin Dashboard | Telugu Folk Songs",
    "Admin dashboard for the Telugu Folk Songs archive.",
    "../", "admin",
    f"""
  <main id="main" class="page-content">
    <section class="page-hero">
      <div class="container admin-head">
        <div>
          <p class="eyebrow">Admin</p>
          <h1>Dashboard</h1>
          <p class="page-hero__lead">Review songs sent in by contributors, and add, edit and delete songs and categories. Every public page updates from this data.</p>
        </div>
        <div class="admin-head-actions">
          <button id="admin-logout-btn" class="btn-secondary" type="button">Log out</button>
        </div>
      </div>
    </section>

    <div class="container admin-sections">
      {cards}
    </div>
  </main>
""",
    ["admin.js", "admin-review.js"],
)

# ---------------------------------------------------------------- home
import sys as _sys
_sys.path.insert(0, str(HERE))
from language import Renderer  # noqa: E402

from women import WomenRenderer  # noqa: E402

_language = Renderer(prefix="")
_home = (HERE / "home.html").read_text(encoding="utf-8").replace("{{women-kinds}}", WomenRenderer(prefix="").kinds_html())
page(
    "index.html",
    "Telugu Folk Songs — Folk Music of Andhra Pradesh & Telangana",
    "A digital archive of folk songs from Andhra Pradesh and Telangana with Telugu lyrics, transliteration, English translation, and notes on language, music and culture.",
    "", "home",
    _language.fill(_home),
    ["home.js"],
)
# ---------------------------------------------------------------- women's songs
_women = WomenRenderer(prefix="../")
page(
    "women/index.html",
    "Women’s Folk Songs | Telugu Folk Songs",
    "Telugu women’s folk songs from Andhra Pradesh and Telangana: work songs, wedding songs, lullabies, festival, goddess, love, protest and swing songs, with lyrics, meaning and the scholarship behind them.",
    "../", "women",
    _women.fill((HERE / "women.html").read_text(encoding="utf-8")),
    [],
)
print("women-songs.json lists", _women.write_song_map(), "songs")
_women_notes = WomenRenderer(prefix="../")

# A list of every word and the songs it was linked to, for checking the matches by hand.
(HERE / "language-report.txt").write_text(
    "\n".join("{}\t{}".format(label, " ".join(keys) or "(none)") for label, keys in _language.report) + "\n", encoding="utf-8")


# ---------------------------------------------------------------- instruments
import html as _html

INSTRUMENTS_FILE = HERE / "instruments.json"
CATEGORIES = [
    ("drum", "Drums", "అవనద్ధ వాద్యాలు"),
    ("wind", "Wind instruments", "సుషిర వాద్యాలు"),
    ("string", "String instruments", "తంత్రీ వాద్యాలు"),
    ("idiophone", "Bells, cymbals & clappers", "ఘన వాద్యాలు"),
]
CATEGORY_TITLE = {key: title for key, title, _ in CATEGORIES}
CATEGORY_SINGULAR = {"drum": "Drum", "wind": "Wind instrument", "string": "String instrument", "idiophone": "Bells, cymbals & clappers"}
REGION_LABEL = {"Andhra": "Andhra Pradesh", "Telangana": "Telangana"}
SECTION_TITLES = [
    ("about", "About"),
    ("construction", "How it is made"),
    ("playing", "How it is played"),
    ("cultural", "Beliefs & practices"),
    ("usage", "Where you will hear it"),
]


def esc(value):
    return _html.escape(str(value or ""), quote=True)


def cited(text):
    """Escape a paragraph and turn [1][3] markers into links to the sources list."""
    def repl(match):
        numbers = re.findall(r"\d+", match.group(0))
        links = ",".join('<a href="#src-{0}">{0}</a>'.format(n) for n in numbers)
        return "<sup>" + links + "</sup>"
    return re.sub(r"\s*((?:\[\d+\])+)", repl, esc(text))


def ext_link(url, text):
    return '<a href="{}" target="_blank" rel="noopener noreferrer">{}</a>'.format(esc(url), text)


def region_tags(regions):
    return "".join('<span class="region-tag" data-region="{}">{}</span>'.format(esc(r), esc(REGION_LABEL.get(r, r))) for r in regions)


def fit_style(image):
    """Tall pictures (book plates, portraits) are shown whole instead of cropped to the frame."""
    return ' style="object-fit: contain"' if image.get("fit") == "contain" else ""


def media_tile(inst):
    images = inst.get("images") or []
    if images:
        return '<img src="{}" alt="{}" loading="lazy" width="400" height="300"{} />'.format(esc(images[0]["imageUrl"]), esc(images[0]["shows"]), fit_style(images[0]))
    return '<div class="media-placeholder" aria-hidden="true"><span lang="te">{}</span></div>'.format(esc(inst["nameTe"]))


def youtube_id(url):
    match = re.search(r"(?:youtube\.com/watch\?v=|youtu\.be/)([A-Za-z0-9_-]{11})", url)
    return match.group(1) if match else None


def media_credit(label, source_url, author, license_=None, note=None):
    """A short credit line for a photo, video or audio clip, plus any note on how confidently it matches
    this instrument (e.g. a name or shape that doesn't quite line up with the written sources).

    With no source_url — a photo from the project's own collection — it is just the caption: better to
    say nothing about authorship than to imply a credit or licence that hasn't been established."""
    if not source_url:
        credit = '<p class="media-credit">{}</p>'.format(esc(label))
    else:
        by = ' by <a href="{}" target="_blank" rel="noopener noreferrer">{}</a>'.format(esc(source_url), esc(author)) if author else ""
        licence = ", {}".format(esc(license_)) if license_ else ""
        credit = '<p class="media-credit">{}{}{} — <a href="{}" target="_blank" rel="noopener noreferrer">source</a></p>'.format(
            esc(label), by, licence, esc(source_url))
    if note:
        credit += '<p class="media-note"><strong>Note:</strong> {}</p>'.format(esc(note))
    return credit


def hero_media_html(inst):
    images, videos, audio = inst.get("images") or [], inst.get("videos") or [], inst.get("audio") or []
    if not images and not videos and not audio:
        return ""
    parts = ['<section class="card inst-media-card">']
    for image in images:
        parts.append('<img class="inst-hero__img" src="{}" alt="{}" loading="lazy"{} />'.format(esc(image["imageUrl"]), esc(image["shows"]), fit_style(image)))
        kind = "Drawing: " if image.get("drawing") else "Photo: "
        parts.append(media_credit(kind + image["shows"], image.get("filePage"), image.get("author"),
                                  image.get("license"), image.get("note")))
    for video in videos:
        vid = youtube_id(video["url"])
        if vid:
            parts.append(
                '<div class="video-embed"><iframe src="https://www.youtube-nocookie.com/embed/{}" title="{}" '
                'loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>'.format(
                    esc(vid), esc(video["title"])))
        else:
            parts.append('<div class="video-embed"><video controls preload="none" src="{}"></video></div>'.format(esc(video["url"])))
        parts.append(media_credit("Video: " + video["what"], video.get("filePage") or video["url"], video["channel"], video.get("license"), video.get("note")))
    for clip in audio:
        parts.append('<audio controls preload="none" src="{}" style="width: 100%;"></audio>'.format(esc(clip["url"])))
        parts.append(media_credit("Audio", clip["filePage"], clip["author"], clip["license"], clip.get("note")))
    parts.append("</section>")
    return "\n          ".join(parts)


def instrument_card(inst, prefix):
    return """          <a class="inst-card" href="{id}.html" data-category="{cat}">
            <div class="inst-card__media">{media}</div>
            <span class="type-tag">{type}</span>
            <div class="inst-card__body">
              <h3 class="inst-card__en">{en}</h3>
              <p class="inst-card__summary">{summary}</p>
              <div class="inst-card__foot">{regions}</div>
            </div>
          </a>""".format(
        id=esc(inst["id"]), cat=esc(inst["category"]), media=media_tile(inst),
        type=esc(CATEGORY_SINGULAR[inst["category"]]), en=esc(inst["nameEn"]),
        summary=esc(inst["summary"]), regions=region_tags(inst.get("regions", [])),
    )


def source_item(number, source):
    publisher = " — " + esc(source["publisher"]) if source.get("publisher") else ""
    return '<li id="src-{}">{}{}</li>'.format(number, ext_link(source.get("url"), esc(source.get("title"))), publisher)


def instrument_detail(inst, instruments, prefix):
    sections = inst.get("sections", {})
    toc, body = [], []
    for key, title in SECTION_TITLES:
        paragraphs = [p for p in sections.get(key, []) if str(p).strip()]
        if not paragraphs:
            continue
        extra = ""
        if key == "usage" and inst.get("traditions"):
            extra = '<div class="tradition-list" style="margin-top: 1rem;">' + "".join("<span>{}</span>".format(esc(t)) for t in inst["traditions"]) + "</div>"
        toc.append('<a href="#{}">{}</a>'.format(key, esc(title)))
        body.append('        <section class="card inst-section" id="{}">\n          <h2>{}</h2>\n          {}{}\n        </section>'.format(
            key, esc(title), "".join("<p>{}</p>".format(cited(p)) for p in paragraphs), extra))

    toc.append('<a href="#sources">Sources</a>')
    # The "uncertain" notes stay in research-json/ as working research, but aren't shown on the page.
    body.append('        <section class="card inst-section sources" id="sources">\n          <h2>Sources</h2>\n          <ol>{}</ol>\n          <p class="research-note">This page was compiled from the sources above. The numbers in the text point to the source for each statement.</p>\n        </section>'.format(
        "".join(source_item(n, s) for n, s in enumerate(inst.get("sources", []), start=1))))

    facts = list(inst.get("facts", []))
    if inst.get("communities") and not any(f.get("label", "").lower().startswith("communit") for f in facts):
        facts.append({"label": "Communities", "value": ", ".join(inst["communities"])})
    facts_html = "".join("<div><strong>{}</strong><span>{}</span></div>".format(esc(f["label"]), esc(f["value"])) for f in facts)
    other_names = []
    for other in inst.get("otherNames", []):
        name = esc(other.get("en", ""))
        if other.get("te"):
            name += ' (<span lang="te">{}</span>)'.format(esc(other["te"]))
        other_names.append(name)

    related = [i for i in instruments if i["category"] == inst["category"] and i["id"] != inst["id"]][:5]
    related_html = "".join(
        '<a href="{}.html"><span><span class="te" lang="te">{}</span> <small>{}</small></span><span aria-hidden="true">→</span></a>'.format(esc(r["id"]), esc(r["nameTe"]), esc(r["nameEn"]))
        for r in related
    )
    aside = []
    if facts_html:
        aside.append('<section class="card"><h2 class="card-title">Quick facts</h2><div class="details-list">{}</div></section>'.format(facts_html))
    if related_html:
        aside.append('<section class="card"><h2 class="card-title">More {}</h2><div class="related-inst">{}</div></section>'.format(esc(CATEGORY_TITLE[inst["category"]].lower()), related_html))
    women_note = _women_notes.instrument_note(inst["id"])
    if women_note:
        aside.append('<section class="card inst-women"><h2 class="card-title">In women’s songs</h2><p>{}</p><a class="text-link" href="../women/index.html#music">How women’s songs are sung →</a></section>'.format(women_note))
    aside.append('<section class="card"><h2 class="card-title">Explore</h2><div class="related-inst"><a href="index.html"><span>All instruments</span><span aria-hidden="true">→</span></a><a href="../songs/andhra.html"><span>Andhra Pradesh songs</span><span aria-hidden="true">→</span></a><a href="../songs/telangana.html"><span>Telangana songs</span><span aria-hidden="true">→</span></a><a href="../women/index.html"><span>Women’s songs</span><span aria-hidden="true">→</span></a></div></section>')

    aka = '<p class="inst-aka">Also known as {}</p>'.format(", ".join(other_names)) if other_names else ""
    return """
  <main id="main" class="page-content" data-category="{cat}">
    <div class="container">
      <header class="inst-hero">
        <a class="breadcrumb" href="index.html">← All instruments</a>
        <div class="inst-hero__body">
          <div class="song-hero__tags"><span class="type-tag">{type}</span>{regions}</div>
          <h1 class="inst-title-te" lang="te">{te}</h1>
          <p class="inst-title-en">{en}</p>
          {aka}
          <p class="inst-summary">{summary}</p>
          <nav class="inst-toc" aria-label="On this page">{toc}</nav>
        </div>
      </header>

      <div class="inst-layout">
        <article class="inst-main">
          {media}
{body}
        </article>
        <aside class="inst-aside">
          {aside}
        </aside>
      </div>
    </div>
  </main>
""".format(
        cat=esc(inst["category"]), type=esc(CATEGORY_SINGULAR[inst["category"]]), regions=region_tags(inst.get("regions", [])),
        te=esc(inst["nameTe"]), en=esc(inst["nameEn"]), aka=aka, summary=esc(inst["summary"]), toc="".join(toc),
        media=hero_media_html(inst), body="\n".join(body), aside="\n          ".join(aside),
    )


def build_instruments():
    if not INSTRUMENTS_FILE.exists():
        return
    instruments = json.loads(INSTRUMENTS_FILE.read_text(encoding="utf-8"))
    order = [c[0] for c in CATEGORIES]
    instruments.sort(key=lambda i: (order.index(i["category"]), i["nameEn"].lower()))
    prefix = "../"

    groups, buttons = [], []
    for key, title, title_te in CATEGORIES:
        members = [i for i in instruments if i["category"] == key]
        if not members:
            continue
        buttons.append('          <button type="button" data-filter="{}" aria-pressed="false">{}</button>'.format(key, esc(title)))
        groups.append('          <h2 class="inst-group-title" data-group="{}">{} <small lang="te">{}</small></h2>\n{}'.format(
            key, esc(title), esc(title_te), "\n".join(instrument_card(i, prefix) for i in members)))

    page(
        "instruments/index.html",
        "Instruments of Telugu Folk Music | Telugu Folk Songs",
        "The drums, strings, wind instruments, bells and clappers of Telugu folk music: how each is made, the beliefs around it and the traditions it accompanies.",
        prefix, "instruments",
        """
  <main id="main" class="page-content">
    <section class="page-hero">
      <div class="dot-field" aria-hidden="true"></div>
      <div class="container">
        <p class="eyebrow">Vadyalu</p>
        <h1>Instruments of Telugu Folk Music</h1>
        <p class="page-hero__te" lang="te">తెలుగు జానపద వాద్యాలు</p>
        <p class="page-hero__lead">The drums, strings, wind instruments, bells and clappers heard in the folk songs of Andhra Pradesh and Telangana. Each page describes how the instrument is made and played, the beliefs and practices around it, and the traditions it accompanies.</p>
      </div>
    </section>

    <div class="container">
      <div class="inst-toolbar">
        <div id="instrument-filter" class="segmented" role="group" aria-label="Filter instruments by type">
          <button type="button" data-filter="all" aria-pressed="true">All</button>
{buttons}
        </div>
        <p id="instrument-count" class="muted" aria-live="polite">{count} instruments</p>
      </div>
      <div class="inst-grid" id="instrument-grid">
{groups}
      </div>
    </div>
  </main>
""".format(buttons="\n".join(buttons), count=len(instruments), groups="\n".join(groups)),
        ["instruments.js"],
    )

    for inst in instruments:
        page(
            "instruments/{}.html".format(inst["id"]),
            "{} ({}) | Instruments | Telugu Folk Songs".format(inst["nameEn"], inst["nameTe"]),
            esc(inst["summary"]),
            prefix, "instruments",
            instrument_detail(inst, instruments, prefix),
            ["instruments.js"],
        )


build_instruments()
