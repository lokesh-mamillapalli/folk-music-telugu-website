# folk-music-telugu-website

Telugu folk songs website with:
- Public pages for songs, lyrics, and artists
- Admin dashboard for adding/editing/deleting song metadata
- Node.js backend API
- MongoDB shared database
- Google Drive playable links for audio

## Architecture

- **Frontend**: static HTML/CSS/JS under root folders
- **Backend**: `server.js` (Express + JWT auth + MongoDB)
- **Database**: MongoDB (`Song`, `Category`, `AdminUser`)
- **Audio files**: Admin-managed playable URLs (Google Drive links supported)

## Admin flow

1. Login via `admin/login.html`
2. Open `admin/index.html`
3. Add song metadata + lyrics
4. Paste playable audio URL (Google Drive link is supported)
5. Save song to MongoDB

Public pages read data from backend APIs, so all users/devices see the same content.

## Required environment setup

Create `.env` in project root (use `.env.example` as template):

```env
PORT=8080
MONGODB_URI=mongodb+srv://project:mammillapally5@lokesh.nlars.mongodb.net/<dbName>?retryWrites=true&w=majority
JWT_SECRET=replace-with-long-random-secret
ADMIN_EMAIL=btp@gmail.com
ADMIN_PASSWORD=replace-with-strong-password
# Leave unset (off) unless song pages should play audio; see "Audio playback" below.
AUDIO_PLAYBACK=off
```

## Install and run

```bash
npm install
npm run check
npm start
```

Open:
- Public home: `http://localhost:8080/`
- Songs: `http://localhost:8080/songs/`
- Admin login: `http://localhost:8080/admin/login.html`

## API summary

- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/categories`
- `POST /api/categories` (admin)
- `DELETE /api/categories/:name` (admin)
- `GET /api/songs`
- `GET /api/songs/:id`
- `POST /api/songs` (admin, JSON body with `audioUrl`)
- `PUT /api/songs/:id` (admin)
- `DELETE /api/songs/:id` (admin)

## Audio playback

Song pages do not play recordings by default. The Listen box links to where each recording is
published (JioSaavn, YouTube, the Internet Archive, Apple Music), because the recordings belong
to their artists and labels. The Drive audio links are still stored with every song, so playback
can be switched back on without re-entering anything. To turn it on, change both switches:

1. `AUDIO_PLAYBACK: true` in `assets/js/data.js`. The song page then shows the audio player
   again, with the source links in the side panel.
2. `AUDIO_PLAYBACK=on` in the server's environment (`.env` locally, or the Render dashboard).
   This turns the `/api/audio` stream back on; while it is off, that route returns 404.

A song with no source link shows "We don't have a link to a published recording of this song
yet" while playback is off, so add a source link when publishing new songs.

## Important security notes

- Do not commit `.env`.
- Validate that added audio links are publicly playable before saving songs.

## Home page language sections

The quote, region cards, sound patterns and vocabulary on the home page are built from
`scripts/site/home.html` and `scripts/site/language.json`. Each example and word lists the regular
expressions that find it in the lyrics, and the build links it to every song it appears in:

```bash
npm run build:pages   # rewrites index.html; scripts/site/language-report.txt lists word -> songs
```

After editing song notes in `andhra-songs/` or `telangana-songs/`, re-run the import
(`node scripts/import-songs.js <folder> --apply`) so the live database matches.

## Song contributions

Anyone can create an account on **Contribute** (`contribute/index.html`) and send in a song. Submissions
are stored separately from published songs and stay private until an admin approves them.

- **Contributors** see their songs as *Waiting for review*, *Published* (with a link) or *Needs changes*
  (with the admin's note). They can edit or withdraw a song until it is published; editing a rejected
  song sends it back for review.
- **Admins** review the queue in the **Submissions** section of the dashboard. They can correct any
  field, see likely duplicates of songs already on the site, then **Approve and publish** (an audio link
  is required) or **Reject** with a note. The **Contributors** list can block spam accounts.

Safeguards: login tokens now carry a role, so a contributor token can never use admin routes. There are
rate limits on sign-up, sign-in and submissions, at most 10 pending songs per contributor, length limits
on every field, http(s)-only links, and a hidden bot-trap field. Email verification and password reset
are not included because the server has no email service yet.

**Deploying this change:** set `JWT_SECRET` to a long random value on the server if it isn't already, and
sign in to the admin dashboard again (older admin logins have no role and are refused).

**Testing:** run the server against a local or test database, then

```bash
BASE_URL=http://localhost:8080 ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:submissions
```

The script creates test accounts and publishes, then deletes, a test song, so never point it at the
live site.

## Women's songs

**Women's Songs** (`women/index.html`) presents the study *Women's Voices in Telugu Folk Music* by
Y. Suneetha Reddy, guided by Prof. T. K. Saroja: fourteen kinds of women's song, each with the songs the
study analyses (Telugu lyrics, transliteration, meaning, how it is sung and why it matters), the songs
in this archive that belong to it, the musical features, the scholarship, the study's findings and a
linked source list.

The page is generated from two files:

- `scripts/site/women.json`: all the content. Text may use `{{cite:key}}` (a key in `sources`),
  `{{song:T013}}` (a song in the archive) and `{{prefix}}` (path to the site root). Each category's
  `related` list names archive songs by key. Examples with an empty `te` list show their `lyricsNote`
  instead of lyrics; this is used for songs whose copyright could not be confirmed.
- `scripts/site/women.html`: the page layout.

`python3 scripts/site/build_pages.py` also adds the home page section, the instrument-page notes
(`instruments` in women.json) and writes `assets/data/women-songs.json`, which song pages read to show
which kind of women's song they are listed under.
