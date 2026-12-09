# Telangana poets: Gaddar and Goreti Venkanna

Songs written by Gaddar (001–010) and Goreti Venkanna (011–020). They appear on the Telangana Songs page.

These songs are still under copyright, so each page shows only the opening lines (at most four), with
transliteration and translation. The full song is reached through the recording links, and through the
lyrics link where a full text exists. There is no audio file of our own, so there is no `drive-files.csv`.

| File | Contents |
| --- | --- |
| `songs.csv` | One row per song. `artist` is who sings the linked recordings; `writer` is the poet. |
| `lyrics/NNN.txt` | The opening lines in Telugu |
| `transliteration/NNN.txt` | The same lines in English letters |
| `content/NNN.json` | Line-by-line translation, summaries, a note on the lyrics, and links |

Links whose label starts with `Lyrics:` appear under "Source"; the others appear under "Listen".

For several Gaddar songs no complete written text was found: their opening lines are quoted from essays
on Kolimi, Maidaanam and Tricontinental, as the note on each song says.

To preview, then write to the database (the one in `.env`):

```bash
node scripts/import-songs.js telangana-poets
node scripts/import-songs.js telangana-poets --apply
```

Re-running the importer overwrites edits made to these songs in the admin panel.
