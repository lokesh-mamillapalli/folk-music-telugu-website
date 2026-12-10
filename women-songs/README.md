# Women's Songs

Source files for the songs on the Women's Songs page (`songs/women.html`).
A song is listed only if it has lyrics or a link to a recording.

| File | Contents |
| --- | --- |
| `songs.csv` | One row per song. `studyNo` is its number in the women's songs study. |
| `lyrics/NNN.txt` | Telugu lyrics, one line per line |
| `transliteration/NNN.txt` | Same lines in English letters |
| `content/NNN.json` | English translation (one entry per lyric line), summaries, note and links |

Links whose label starts with `Lyrics:` appear under "Source"; all others appear under "Listen".

Songs listed in `skip.txt` were taken off the site; their source files are kept, and the importer leaves them out.

## Adding or completing lyrics

1. Put the Telugu lines in `lyrics/NNN.txt` and the transliteration in `transliteration/NNN.txt`.
2. In `content/NNN.json`, fill `translation` with the same number of lines, and edit or empty `lyricsNote`.
3. Preview, then write to the database:

```bash
node scripts/import-songs.js women-songs
node scripts/import-songs.js women-songs --apply
```

The importer uses the database in `.env`, and it overwrites edits made to these songs in the admin panel.
