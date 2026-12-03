"""Render the home page's language sections from language.json.

Every example and vocabulary word is linked to the songs whose lyrics contain it. Songs are read from
andhra-songs/ and telangana-songs/ (songs.csv + lyrics/NNN.txt) and given the same slugs that
scripts/import-songs.js gives them in the database, so the links open the right song page.

Placeholders filled in home.html:
  {{patterns}}        the "Language that bends to rhythm" cards
  {{vocab-toggle}}    the region buttons with word counts
  {{vocab}}           the vocabulary panels
  {{sources}}         the numbered source list
  {{cite:key}}        a numbered citation pointing to the source list
  {{song:T004}}       a link to a song, with its English title
  {{word:Andhra:మంచె}}  a link to a vocabulary card
"""
import csv
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = Path(__file__).resolve().parent / "language.json"
REGION_LABEL = {"Andhra": "Andhra Pradesh", "Telangana": "Telangana"}
FOLDERS = (("Andhra", "andhra-songs"), ("Telangana", "telangana-songs"))
TOKEN = re.compile(r"[ఀ-౿‌‍]+")
SHOW_SONGS = 3      # song links shown before "+N more"
SHOW_EXAMPLES = 5   # examples shown on a pattern card before "Show all"


def esc(value):
    return html.escape(str(value or ""), quote=True)


def slugify(value):
    return re.sub(r"(^-|-$)", "", re.sub(r"[^a-z0-9]+", "-", str(value or "").strip().lower()))


def word_id(region, te):
    return "w-{}-{}".format(region[0].lower(), "-".join(TOKEN.findall(te)))


def load_songs():
    """Songs keyed "A001"/"T001", with the slug the importer gives them."""
    songs, andhra_slugs = {}, set()
    for region, folder in FOLDERS:
        base = ROOT / folder
        skip = set()
        if (base / "skip.txt").exists():
            skip = set(re.findall(r"^\s*(\d{3})\b", (base / "skip.txt").read_text(encoding="utf-8"), re.M))
        with open(base / "songs.csv", encoding="utf-8-sig") as handle:
            rows = list(csv.DictReader(handle))
        for row in rows:
            no = row["no"]
            if no in skip:
                continue
            slug = slugify(row["titleEn"])
            # import-songs.js gives the second region's copy of a shared title its own slug.
            if region == "Andhra":
                andhra_slugs.add(slug)
            elif slug in andhra_slugs:
                slug += "-telangana"
            lyrics = (base / "lyrics" / "{}.txt".format(no)).read_text(encoding="utf-8")
            songs[region[0] + no] = {
                "key": region[0] + no, "region": region, "no": no, "slug": slug,
                "titleEn": row["titleEn"], "titleTe": row["titleTe"],
                "tokens": set(TOKEN.findall(lyrics)),
            }
    return songs


class Renderer:
    def __init__(self, prefix=""):
        self.data = json.loads(DATA.read_text(encoding="utf-8"))
        self.songs = load_songs()
        self.prefix = prefix
        self.cited = []          # source keys in order of first citation
        self.report = []         # (label, [song keys]) for checking matches by hand
        self.words = {}          # (region, te) -> anchor id

    # ------------------------------------------------------------ songs
    def find_songs(self, item, region):
        if item.get("songs"):
            keys = list(item["songs"])
        else:
            patterns = [re.compile(p) for p in item.get("match", []) if p]
            keys = [k for k, s in self.songs.items() if any(p.fullmatch(t) for p in patterns for t in s["tokens"])]
        missing = [k for k in keys if k not in self.songs]
        if missing:
            raise SystemExit("language.json: unknown song(s) {} for {}".format(missing, item.get("te") or item.get("folk")))
        # The word's own region first, then by song number.
        keys.sort(key=lambda k: (self.songs[k]["region"] != region, k))
        self.report.append((item.get("te") or item.get("folk"), keys))
        return keys

    def song_link(self, key, with_region=False):
        song = self.songs[key]
        tag = ' data-region="{}"'.format(song["region"]) if with_region else ""
        return '<a class="song-ref"{} href="{}songs/song.html?id={}" title="{} · {}">{}</a>'.format(
            tag, self.prefix, esc(song["slug"]), esc(song["titleTe"]), esc(REGION_LABEL[song["region"]]), esc(song["titleEn"]))

    def song_list(self, keys):
        if not keys:
            return ""
        links = [self.song_link(k, with_region=True) for k in keys]
        shown, rest = links[:SHOW_SONGS], links[SHOW_SONGS:]
        more = ""
        if rest:
            more = '<details class="song-refs__more"><summary>+{} more</summary>{}</details>'.format(len(rest), "".join(rest))
        return '<span class="song-refs">{}{}</span>'.format("".join(shown), more)

    # ------------------------------------------------------------ citations
    def cite(self, key):
        if key not in self.data["sources"]:
            raise SystemExit("language.json: unknown source {}".format(key))
        if key not in self.cited:
            self.cited.append(key)
        n = self.cited.index(key) + 1
        return '<sup class="cite"><a href="#src-{0}" aria-label="Source {0}">{0}</a></sup>'.format(n)

    def sources_html(self):
        items = []
        for n, key in enumerate(self.cited, start=1):
            source = self.data["sources"][key]
            link = ' <a href="{}" target="_blank" rel="noopener noreferrer">{}</a>'.format(esc(source["url"]), "Link ↗") if source["url"] else ""
            items.append('<li id="src-{}">{}{}</li>'.format(n, source["text"], link))
        return "\n".join("            " + item for item in items)

    # ------------------------------------------------------------ patterns
    def example_row(self, example, region):
        songs = [] if example.get("speech") else self.find_songs(example, region)
        if songs:
            where = self.song_list(songs)
        else:
            where = '<span class="song-refs song-refs--none">Everyday speech</span>'
        return """
              <li class="example">
                <span class="example__forms"><b lang="te">{folk}</b><span class="arrow" aria-hidden="true">←</span><s lang="te">{std}</s></span>
                <span class="example__roman">{roman}</span>
                <span class="example__meaning">{meaning}</span>
                {where}
              </li>""".format(folk=esc(example["folk"]), std=esc(example["std"]), roman=esc(example["roman"]),
                              meaning=esc(example["meaning"]), where=where)

    def patterns_html(self):
        cards = []
        for pattern in self.data["patterns"]:
            region = pattern["region"]
            rows = [self.example_row(e, region) for e in pattern["examples"]]
            shown, rest = rows[:SHOW_EXAMPLES], rows[SHOW_EXAMPLES:]
            more = ""
            if rest:
                more = """
            <details class="example-more">
              <summary>Show all {n} examples</summary>
              <ul class="example-list">{rest}
              </ul>
            </details>""".format(n=len(rows), rest="".join(rest))
            cites = "".join(self.cite(c) for c in pattern.get("cite", []))
            cards.append("""
          <article class="feature" data-region="{region}" id="pattern-{id}">
            <span class="region-tag">{label}</span>
            <h3>{name}</h3>
            <p>{summary}{cites}</p>
            <p class="example-head"><span>Folk form ← standard Telugu</span><span>{n} examples</span></p>
            <ul class="example-list">{shown}
            </ul>{more}
          </article>""".format(region=region, id=pattern["id"], label=REGION_LABEL[region], name=esc(pattern["name"]),
                                summary=pattern["summary"], cites=cites, n=len(rows), shown="".join(shown), more=more))
        return "".join(cards)

    # ------------------------------------------------------------ vocabulary
    def vocab_card(self, word, region):
        wid = word_id(region, word["te"])
        self.words[(region, word["te"])] = wid
        songs = self.find_songs(word, region)
        extra = ""
        if word.get("root"):
            extra = '<p class="vocab__extra"><span>Root:</span> <span>{}</span></p>'.format(esc(word["root"]))
        elif word.get("std"):
            extra = '<p class="vocab__extra"><span>Standard Telugu:</span> <span lang="te">{}</span></p>'.format(esc(word["std"]))
        heard = '<p class="vocab__songs"><span>Heard in</span>{}</p>'.format(self.song_list(songs)) if songs else ""
        search = " ".join([word["te"], word["roman"], word["meaning"], word.get("std", ""), word.get("root", "")]).lower()
        return ('<article class="vocab" id="{id}" data-search="{search}"><p class="vocab__word" lang="te">{te}</p>'
                '<p class="vocab__roman">{roman}</p><p class="vocab__meaning">{meaning}</p>{extra}{heard}</article>').format(
            id=wid, search=esc(search), te=esc(word["te"]), roman=esc(word["roman"]), meaning=esc(word["meaning"]), extra=extra, heard=heard)

    def vocab_html(self):
        panels = []
        for region, groups in self.data["vocab"].items():
            parts = []
            for group in groups:
                cards = "\n".join("            " + self.vocab_card(w, region) for w in group["words"])
                gid = ' id="{}"'.format(group["id"]) if group.get("id") else ""
                parts.append("""          <h3 class="vocab-group"{gid}>{name} <span class="count">{n}</span></h3>
          <div class="vocab-grid">
{cards}
          </div>""".format(gid=gid, name=esc(group["group"]), n=len(group["words"]), cards=cards))
            hidden = "" if region == "Andhra" else " hidden"
            panels.append("""        <div class="vocab-panel" data-vocab-panel="{region}" data-region="{region}"{hidden}>
{parts}
        </div>""".format(region=region, hidden=hidden, parts="\n".join(parts)))
        return "\n\n".join(panels)

    def vocab_toggle(self):
        buttons = []
        for i, (region, groups) in enumerate(self.data["vocab"].items()):
            count = sum(len(g["words"]) for g in groups)
            buttons.append('<button type="button" data-vocab="{}" aria-pressed="{}">{} · {}</button>'.format(
                region, "true" if i == 0 else "false", REGION_LABEL[region], count))
        return "\n            ".join(buttons)

    def word_link(self, region, te):
        wid = self.words.get((region, te))
        if not wid:
            raise SystemExit("home.html: no vocabulary card for {} ({})".format(te, region))
        word = next(w for g in self.data["vocab"][region] for w in g["words"] if w["te"] == te)
        return '<a class="word-ref" href="#{}" data-vocab-target="{}"><span lang="te">{}</span> <em>{}</em></a>'.format(
            wid, region, esc(te), esc(word["roman"].split(" / ")[0].lower()))

    # ------------------------------------------------------------ page
    def fill(self, template):
        # Order matters: citations are numbered in reading order, and word links need the cards first.
        vocab = self.vocab_html()
        parts = re.split(r"(\{\{[^}]+\}\})", template)
        out = []
        for part in parts:
            m = re.fullmatch(r"\{\{([^}]+)\}\}", part)
            if not m:
                out.append(part)
                continue
            name = m.group(1)
            if name == "patterns":
                out.append(self.patterns_html())
            elif name == "vocab":
                out.append(vocab)
            elif name == "vocab-toggle":
                out.append(self.vocab_toggle())
            elif name == "sources":
                out.append("{{sources}}")
            elif name.startswith("cite:"):
                out.append("".join(self.cite(k) for k in name[5:].split(",")))
            elif name.startswith("song:"):
                out.append(self.song_link(name[5:]))
            elif name.startswith("word:"):
                _, region, te = name.split(":", 2)
                out.append(self.word_link(region, te))
            else:
                raise SystemExit("home.html: unknown placeholder " + part)
        return "".join(out).replace("{{sources}}", self.sources_html())
