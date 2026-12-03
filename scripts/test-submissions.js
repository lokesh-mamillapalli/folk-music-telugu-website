#!/usr/bin/env node
// End-to-end checks for contributor accounts and the submission review queue.
//
// Run it against a LOCAL or TEST server only: it creates contributor accounts and publishes
// (then deletes) a test song.
//
//   BASE_URL=http://localhost:8080 ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/test-submissions.js
const BASE = process.env.BASE_URL || "http://localhost:8080";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD for the test server's admin account.");
  process.exit(1);
}

let failures = 0;
function check(name, condition, detail = "") {
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${!condition && detail ? `  — ${detail}` : ""}`);
  if (!condition) {
    failures += 1;
  }
}

async function api(path, { method = "GET", token = "", body } = {}) {
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

const SONG = {
  titleTe: "పరీక్ష పాట",
  titleEn: "Pareeksha Paata Test Song",
  region: "Telangana",
  category: "Test Category",
  artist: "Test Singer",
  lyrics: "మొదటి లైను\nరెండవ లైను",
  lyricsTransliteration: "Modati lainu\nRendava lainu",
  lyricsTranslation: "First line\nSecond line",
  summaryEn: "A song used by the automated checks.",
  audioUrl: "https://drive.google.com/file/d/abc123/view",
  links: [{ label: "Recording", url: "https://example.com/recording" }],
  noteToAdmin: "Recorded in my village."
};

async function main() {
  const stamp = Date.now();
  const email = `tester${stamp}@example.com`;
  let publishedSlug = "";

  // ---- accounts
  let r = await api("/api/contributors/register", { method: "POST", body: { name: "T", email, password: "password1" } });
  check("register rejects a one-letter name", r.status === 400, JSON.stringify(r.data));
  r = await api("/api/contributors/register", { method: "POST", body: { name: "Tester", email, password: "short" } });
  check("register rejects a short password", r.status === 400);
  r = await api("/api/contributors/register", { method: "POST", body: { name: "Tester", email, password: "password1", website: "http://spam" } });
  check("register refuses when the hidden bot field is filled", r.status === 400);
  r = await api("/api/contributors/register", { method: "POST", body: { name: "Tester", email, password: "password1" } });
  check("register creates an account", r.status === 201 && r.data.token, JSON.stringify(r.data));
  const userToken = r.data && r.data.token;
  r = await api("/api/contributors/register", { method: "POST", body: { name: "Tester", email, password: "password1" } });
  check("register refuses a duplicate email", r.status === 409);
  r = await api("/api/contributors/login", { method: "POST", body: { email, password: "wrong-password" } });
  check("login refuses a wrong password", r.status === 401);
  r = await api("/api/contributors/login", { method: "POST", body: { email: email.toUpperCase(), password: "password1" } });
  check("login works (email is case-insensitive)", r.status === 200 && r.data.token);
  r = await api("/api/contributors/me", { token: userToken });
  check("me returns the contributor", r.status === 200 && r.data.email === email);

  // ---- a contributor token must not reach admin routes
  r = await api("/api/auth/me", { token: userToken });
  check("contributor token cannot pass the admin check", r.status === 401);
  r = await api("/api/songs", { method: "POST", token: userToken, body: { ...SONG } });
  check("contributor token cannot publish a song directly", r.status === 401);
  r = await api("/api/admin/submissions", { token: userToken });
  check("contributor token cannot open the review queue", r.status === 401);

  // ---- submitting
  r = await api("/api/submissions", { method: "POST", token: userToken, body: { ...SONG, lyrics: "" } });
  check("submission needs lyrics", r.status === 400);
  r = await api("/api/submissions", { method: "POST", token: userToken, body: { ...SONG, region: "Kerala" } });
  check("submission needs a known region", r.status === 400);
  r = await api("/api/submissions", { method: "POST", token: userToken, body: { ...SONG, links: [{ label: "x", url: "javascript:alert(1)" }] } });
  check("submission refuses javascript: links", r.status === 400);
  r = await api("/api/submissions", { method: "POST", token: userToken, body: { ...SONG, lyrics: "x".repeat(20001) } });
  check("submission refuses over-long lyrics", r.status === 400);
  r = await api("/api/submissions", { method: "POST", body: { ...SONG } });
  check("submission needs a signed-in contributor", r.status === 401);
  r = await api("/api/submissions", { method: "POST", token: userToken, body: { ...SONG } });
  check("submission is created as pending", r.status === 201 && r.data.status === "pending", JSON.stringify(r.data));
  const first = r.data;
  check("Drive audio link is converted to a playable link", first.audioUrl.includes("export=download&id=abc123"));

  r = await api(`/api/songs?search=${encodeURIComponent(SONG.titleEn)}`);
  check("pending song is not on the public site", r.status === 200 && r.data.length === 0);

  r = await api(`/api/submissions/${first.id}`, { method: "PUT", token: userToken, body: { artist: "Test Singer & Chorus" } });
  check("contributor can edit a pending submission", r.status === 200 && r.data.artist === "Test Singer & Chorus");

  const other = await api("/api/contributors/register", { method: "POST", body: { name: "Other", email: `other${stamp}@example.com`, password: "password1" } });
  r = await api(`/api/submissions/${first.id}`, { method: "PUT", token: other.data.token, body: { artist: "Hijack" } });
  check("another contributor cannot edit it", r.status === 404);
  r = await api("/api/submissions/mine", { token: other.data.token });
  check("another contributor does not see it", r.status === 200 && r.data.length === 0);

  r = await api("/api/submissions", { method: "POST", token: userToken, body: { ...SONG, titleEn: "Second Test Song" } });
  const second = r.data;
  r = await api("/api/submissions", { method: "POST", token: userToken, body: { ...SONG, titleEn: "Third Test Song" } });
  const third = r.data;
  r = await api(`/api/submissions/${third.id}`, { method: "DELETE", token: userToken });
  check("contributor can withdraw a pending submission", r.status === 200);

  // ---- admin review
  r = await api("/api/auth/login", { method: "POST", body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  check("admin can sign in", r.status === 200 && r.data.token, JSON.stringify(r.data));
  const adminToken = r.data && r.data.token;
  r = await api("/api/admin/submissions?status=pending", { token: adminToken });
  check("admin sees the pending queue", r.status === 200 && r.data.submissions.some((s) => s.id === first.id));
  check("queue shows who sent it", r.data.submissions.find((s) => s.id === first.id)?.contributor?.email === email);
  const noAudio = await api("/api/submissions", { method: "POST", token: userToken, body: { ...SONG, titleEn: "No Audio Test Song", audioUrl: "" } });
  r = await api(`/api/admin/submissions/${noAudio.data.id}/approve`, { method: "POST", token: adminToken, body: {} });
  check("a song without audio cannot be approved", r.status === 400);
  await api(`/api/submissions/${noAudio.data.id}`, { method: "DELETE", token: userToken });
  r = await api(`/api/admin/submissions/${first.id}`, { method: "PUT", token: adminToken, body: { category: "Test Category Fixed" } });
  check("admin can correct a field before approving", r.status === 200 && r.data.category === "Test Category Fixed");
  r = await api(`/api/admin/submissions/${first.id}/approve`, { method: "POST", token: adminToken, body: {} });
  check("admin can approve", r.status === 200 && r.data.status === "approved" && r.data.songId, JSON.stringify(r.data));
  publishedSlug = r.data.songId;
  r = await api(`/api/admin/submissions/${first.id}/approve`, { method: "POST", token: adminToken, body: {} });
  check("approving twice does not publish twice", r.status === 409);
  r = await api(`/api/songs/${publishedSlug}`);
  check("approved song is on the public site", r.status === 200 && r.data.titleTe === SONG.titleTe && r.data.audioVersions.length === 1);
  check("published song keeps the admin's correction", r.data && r.data.category === "Test Category Fixed");

  r = await api(`/api/admin/submissions/${second.id}`, { token: adminToken });
  check("a song with the same title is flagged as a possible duplicate",
    r.status === 200 && r.data.possibleDuplicates.some((song) => song.id === publishedSlug), JSON.stringify(r.data && r.data.possibleDuplicates));
  r = await api(`/api/admin/submissions/${second.id}/reject`, { method: "POST", token: adminToken, body: { note: "" } });
  check("reject needs a note", r.status === 400);
  r = await api(`/api/admin/submissions/${second.id}/reject`, { method: "POST", token: adminToken, body: { note: "This is already on the site." } });
  check("admin can reject with a note", r.status === 200 && r.data.status === "rejected");

  r = await api("/api/submissions/mine", { token: userToken });
  const mine = r.data || [];
  check("contributor sees the approved song with its link", mine.find((s) => s.id === first.id)?.songId === publishedSlug);
  check("contributor sees the rejection note", mine.find((s) => s.id === second.id)?.reviewNote === "This is already on the site.");
  check("contributor does not see the reviewer's email", mine.every((s) => s.reviewedBy === undefined));
  r = await api(`/api/submissions/${first.id}`, { method: "PUT", token: userToken, body: { artist: "Changed" } });
  check("contributor cannot edit a published song", r.status === 409);
  r = await api(`/api/submissions/${second.id}`, { method: "PUT", token: userToken, body: { titleEn: "Second Test Song Revised" } });
  check("editing a rejected submission sends it back for review", r.status === 200 && r.data.status === "pending" && !r.data.reviewNote);

  // ---- blocking
  r = await api("/api/admin/contributors", { token: adminToken });
  const me = (r.data || []).find((p) => p.email === email);
  check("admin sees contributors with counts", me && me.submissions.approved === 1 && me.submissions.pending === 1, JSON.stringify(me));
  r = await api(`/api/admin/contributors/${me.id}`, { method: "PUT", token: adminToken, body: { blocked: true } });
  check("admin can block a contributor", r.status === 200 && r.data.blocked === true);
  r = await api("/api/submissions", { method: "POST", token: userToken, body: { ...SONG } });
  check("a blocked contributor cannot submit", r.status === 403);
  r = await api("/api/contributors/login", { method: "POST", body: { email, password: "password1" } });
  check("a blocked contributor cannot sign in", r.status === 403);
  await api(`/api/admin/contributors/${me.id}`, { method: "PUT", token: adminToken, body: { blocked: false } });

  // ---- pending limit
  const limitUser = await api("/api/contributors/register", { method: "POST", body: { name: "Limit", email: `limit${stamp}@example.com`, password: "password1" } });
  let lastStatus = 0;
  for (let i = 0; i < 11; i += 1) {
    lastStatus = (await api("/api/submissions", { method: "POST", token: limitUser.data.token, body: { ...SONG, titleEn: `Limit ${i}` } })).status;
  }
  check("an 11th pending submission is refused", lastStatus === 429);

  // ---- clean up the published test song
  if (publishedSlug) {
    await api(`/api/songs/${publishedSlug}`, { method: "DELETE", token: adminToken });
  }

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
