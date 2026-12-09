"""Render the Women's Songs page (women/index.html) from women.json.

The page follows the study "Women's Voices in Telugu Folk Music" (Y. Suneetha Reddy, guided by
Prof. T. K. Saroja). Songs already in the archive are linked by key ("A007", "T013"), using the same
slugs as the rest of the site (see language.load_songs).

Each kind of song names its "shared" category, one of the categories the archive's songs are filed
under (scripts/merge-categories.js). The page shows the kinds grouped under those names.

Text fields in women.json may contain:
  {{cite:key}}   a numbered citation pointing to the source list at the foot of the page
  {{song:T018}}  a link to a song in the archive
  {{prefix}}     the path back to the site root, for links to other pages

Also writes assets/data/women-songs.json, which song pages read to show which kind of women's song
they are.
"""
import itertools
import json
import re
from pathlib import Path
from urllib.parse import quote

from language import REGION_LABEL, esc, load_songs

HERE = Path(__file__).resolve().parent
DATA = HERE / "women.json"
SONG_MAP = HERE.parents[1] / "assets" / "data" / "women-songs.json"


class WomenRenderer:
    def __init__(self, prefix="../"):
        self.data = json.loads(DATA.read_text(encoding="utf-8"))
        self.songs = load_songs()
        self.prefix = prefix
        self.cited = []

    # ------------------------------------------------------------ inline markup
    def cite(self, key):
        if key not in self.data["sources"]:
            raise SystemExit("women.json: unknown source " + key)
        if key not in self.cited:
            self.cited.append(key)
        n = self.cited.index(key) + 1
        return '<sup class="cite"><a href="#src-{0}" aria-label="Source {0}">{0}</a></sup>'.format(n)

    def song_link(self, key):
        if key not in self.songs:
            raise SystemExit("women.json: unknown song " + key)
        song = self.songs[key]
        return '<a class="song-ref" data-region="{}" href="{}songs/song.html?id={}" title="{} · {}">{}</a>'.format(
            song["region"], self.prefix, esc(song["slug"]), esc(song["titleTe"]), esc(REGION_LABEL[song["region"]]), esc(song["titleEn"]))

    def rich(self, text):
        """Text from women.json is trusted HTML; fill in its placeholders."""
        def repl(match):
            name = match.group(1)
            if name == "prefix":
                return self.prefix
            if name.startswith("cite:"):
                return "".join(self.cite(k) for k in name[5:].split(","))
            if name.startswith("song:"):
                return self.song_link(name[5:])
            raise SystemExit("women.json: unknown placeholder {{%s}}" % name)
        return re.sub(r"\{\{([^}]+)\}\}", repl, text or "")

    # ------------------------------------------------------------ sections
    def groups(self):
        """(shared category, [(number, kind)]) in page order. A group sits where its first kind did."""
        grouped = {}
        for cat in self.data["categories"]:
            grouped.setdefault(cat["shared"], []).append(cat)
        number = itertools.count(1)
        return [(name, [(next(number), cat) for cat in cats]) for name, cats in grouped.items()]

    def toc(self):
        groups = []
        for name, kinds in self.groups():
            links = "".join('<a href="#cat-{}"><span class="w-toc__num">{:02d}</span>{}</a>'.format(c["id"], n, esc(c["en"]))
                            for n, c in kinds)
            groups.append('<div class="w-toc__group"><span class="w-toc__label">{}</span>{}</div>'.format(esc(name), links))
        return "\n            ".join(groups)

    def example(self, ex):
        region = ex.get("region", "")
        region_key = {"Andhra Pradesh": "Andhra", "Telangana": "Telangana"}.get(region, "")
        tag = '<span class="region-tag" data-region="{}">{}</span>'.format(region_key, esc(region)) if region else ""
        credit = '<p class="w-example__credit">{}</p>'.format(self.rich(ex["credit"])) if ex.get("credit") else ""
        if ex["te"]:
            if len(ex["te"]) != len(ex["roman"]):
                raise SystemExit("women.json: Telugu and transliteration line counts differ in " + ex["title"])
            lines = "".join(
                '<p><span class="w-line__te" lang="te">{}</span><span class="w-line__roman">{}</span></p>'.format(esc(te), esc(ro))
                for te, ro in zip(ex["te"], ex["roman"]))
            lyrics = '<div class="w-lines" aria-label="Lyrics in Telugu with transliteration">{}</div>'.format(lines)
        else:
            lyrics = '<p class="w-example__nolyrics">{}</p>'.format(self.rich(ex.get("lyricsNote", "")))
        return """
            <article class="w-example">
              <div class="w-example__tags">{tag}<span class="w-example__kind">{kind}</span></div>
              <h4>{title}</h4>{credit}
              {lyrics}
              <dl class="w-notes">
                <div><dt>Meaning &amp; context</dt><dd>{meaning}</dd></div>
                <div><dt>How it is sung</dt><dd>{style}</dd></div>
                <div><dt>Why it matters</dt><dd>{significance}</dd></div>
              </dl>
            </article>""".format(tag=tag, kind=esc(ex["kind"]), title=esc(ex["title"]), credit=credit, lyrics=lyrics,
                                 meaning=self.rich(ex["meaning"]), style=self.rich(ex["style"]), significance=self.rich(ex["significance"]))

    def category(self, n, cat):
        points = "".join('<li><strong>{}</strong> {}</li>'.format(self.rich(p["h"]), self.rich(p["text"])) for p in cat["points"])
        examples = ""
        if cat["examples"]:
            count = len(cat["examples"])
            examples = """
          <h3 class="w-sub">From the study <span class="count">{n} song{s}</span></h3>
          <div class="w-examples">{items}
          </div>""".format(n=count, s="" if count == 1 else "s", items="".join(self.example(e) for e in cat["examples"]))
        related = ""
        if cat["related"]:
            related = """
          <div class="w-related">
            <h3 class="w-sub">In the archive <span class="count">{n}</span></h3>
            <p>{note}</p>
            <div class="song-refs">{links}</div>
          </div>""".format(n=len(cat["related"]), note=self.rich(cat["relatedNote"]), links="".join(self.song_link(k) for k in cat["related"]))
        return """
        <section class="w-cat" id="cat-{id}" aria-labelledby="cat-{id}-title">
          <header class="w-cat__head">
            <span class="w-cat__num" aria-hidden="true">{n:02d}</span>
            <div>
              <p class="w-cat__te" lang="te">{te}</p>
              <h2 id="cat-{id}-title">{en}</h2>
              <p class="w-cat__roman">{roman}</p>
            </div>
          </header>
          <p class="w-cat__lead">{lead}</p>
          <ul class="w-points">{points}</ul>{examples}{related}
        </section>""".format(id=cat["id"], n=n, te=esc(cat["te"]), en=esc(cat["en"]), roman=esc(cat["roman"]),
                              lead=self.rich(cat["lead"]), points=points, examples=examples, related=related)

    def categories(self):
        return "".join("""
        <div class="w-group">
          <div class="w-group__head">
            <p class="w-group__name">{name}</p>
            <a class="text-link" href="{prefix}songs/index.html?category={query}">Browse these songs →</a>
          </div>{kinds}
        </div>""".format(name=esc(name), prefix=self.prefix, query=quote(name, safe=""),
                          kinds="".join(self.category(n, c) for n, c in kinds))
            for name, kinds in self.groups())

    def music(self):
        return "".join("""
          <article class="feature">
            <h3>{}</h3>
            <p>{}</p>
          </article>""".format(esc(m["title"]), self.rich(m["text"])) for m in self.data["music"])

    def scholars(self):
        return "".join("""
          <li>
            <span class="w-timeline__year">{year}</span>
            <div>
              <h3>{name}{cite}</h3>
              <p class="w-timeline__work">{work}</p>
              <p>{text}</p>
            </div>
          </li>""".format(year=esc(s["year"]), name=esc(s["name"]), cite=self.cite(s["cite"]), work=esc(s["work"]), text=self.rich(s["text"]))
            for s in self.data["scholars"])

    def lenses(self):
        return "".join('<li><strong>{}</strong><span>{}</span></li>'.format(esc(l["name"]), self.rich(l["text"])) for l in self.data["lenses"])

    def findings(self):
        return "".join("""
          <li>
            <h3>{}</h3>
            <p>{}</p>
          </li>""".format(esc(f["title"]), self.rich(f["text"])) for f in self.data["findings"])

    def sources_html(self):
        items = []
        for n, key in enumerate(self.cited, start=1):
            source = self.data["sources"][key]
            if source["url"]:
                link = ' <a href="{}" target="_blank" rel="noopener noreferrer">Link ↗</a>'.format(esc(source["url"]))
            else:
                link = ""  # the entry's text says why there is no link
            items.append('            <li id="src-{}">{}{}</li>'.format(n, source["text"], link))
        return "\n".join(items)

    def stats(self):
        cats = self.data["categories"]
        examples = sum(len(c["examples"]) for c in cats)
        archive = len({k for c in cats for k in c["related"]})
        return len(cats), examples, archive

    # ------------------------------------------------------------ page
    def fill(self, template):
        """Fill women.html. Citations are numbered in reading order, so sections render in page order."""
        n_cats, n_examples, n_archive = self.stats()
        values = {"cat-count": str(n_cats), "example-count": str(n_examples), "archive-count": str(n_archive)}
        out = []
        for part in re.split(r"(\{\{[^}]+\}\})", template):
            m = re.fullmatch(r"\{\{([^}]+)\}\}", part)
            if not m:
                out.append(part)
                continue
            name = m.group(1)
            if name == "intro":
                out.append("\n".join("<p>{}</p>".format(self.rich(p)) for p in self.data["intro"]))
            elif name == "toc":
                out.append(self.toc())
            elif name == "categories":
                out.append(self.categories())
            elif name == "music":
                out.append(self.music())
            elif name == "lenses":
                out.append(self.lenses())
            elif name == "scholars":
                out.append(self.scholars())
            elif name == "findings":
                out.append(self.findings())
            elif name == "future":
                out.append("".join("<li>{}</li>".format(esc(f)) for f in self.data["future"]))
            elif name == "other-sources":
                out.append(self.rich(self.data["otherSources"]))
            elif name == "sources":
                out.append("{{sources}}")
            elif name in values:
                out.append(values[name])
            else:
                out.append(self.rich(part))
        return "".join(out).replace("{{sources}}", self.sources_html())

    def write_song_map(self):
        """slug -> the kinds of women's song it is listed under, for the song pages."""
        songs = {}
        for cat in self.data["categories"]:
            for key in cat["related"]:
                slug = self.songs[key]["slug"]
                songs.setdefault(slug, []).append({"id": cat["id"], "en": cat["en"], "te": cat["te"]})
        SONG_MAP.parent.mkdir(parents=True, exist_ok=True)
        SONG_MAP.write_text(json.dumps({"page": "women/index.html", "songs": songs}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        return len(songs)

    def kinds_html(self):
        """Links to each kind of women's song, for the home page."""
        return "\n            ".join(
            '<a href="{}women/index.html#cat-{}"><span lang="te">{}</span><span>{}</span></a>'.format(self.prefix, c["id"], esc(c["te"]), esc(c["en"]))
            for c in self.data["categories"])

    def instrument_note(self, inst_id):
        note = self.data.get("instruments", {}).get(inst_id)
        return self.rich(note) if note else ""
