// Contributor accounts and the song-submission review queue.
//
// Anyone can register as a contributor and submit songs. Submissions are kept in their own
// collection and never appear on the public site until an admin approves them, which copies
// the submission into a new Song.
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { Song, Category, AdminUser, Contributor, Submission, slugify, escapeRegex, normalizeAudioUrl } = require("./models");

const REGIONS = ["Andhra", "Telangana"];
const MAX_PENDING_PER_CONTRIBUTOR = 10;
const MAX_LINKS = 5;

// Longest accepted value for each text field, in characters.
const LIMITS = {
  titleTe: 200,
  titleEn: 200,
  category: 80,
  artist: 300,
  album: 200,
  lyrics: 20000,
  lyricsTransliteration: 20000,
  lyricsTranslation: 20000,
  summaryEn: 5000,
  summaryTe: 5000,
  noteToAdmin: 2000,
  reviewNote: 2000
};
const REQUIRED = ["titleTe", "titleEn", "region", "category", "lyrics"];
const EDITABLE = ["titleTe", "titleEn", "region", "category", "artist", "album", "lyrics", "lyricsTransliteration",
  "lyricsTranslation", "summaryEn", "summaryTe", "noteToAdmin"];

class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// ------------------------------------------------------------------ rate limiting
// A small in-memory limiter: enough to slow down scripted sign-ups and guessing on one server.
const hits = new Map();

function rateLimit(name, max, windowMs) {
  return (req, res, next) => {
    const now = Date.now();
    const key = `${name}:${req.ip}`;
    const recent = (hits.get(key) || []).filter((time) => now - time < windowMs);
    if (recent.length >= max) {
      res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)));
      res.status(429).json({ error: "Too many attempts. Please wait a while and try again." });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) {
      for (const [k, times] of hits) {
        if (!times.some((time) => now - time < windowMs)) {
          hits.delete(k);
        }
      }
    }
    next();
  };
}

// ------------------------------------------------------------------ validation
function text(value) {
  return String(value === undefined || value === null ? "" : value).replace(/\r\n?/g, "\n").trim();
}

function checkLength(field, value) {
  if (LIMITS[field] && value.length > LIMITS[field]) {
    throw new InputError(`${field} is too long (at most ${LIMITS[field]} characters).`);
  }
  return value;
}

function isHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function readLinks(value) {
  let list = value;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) {
    return [];
  }
  const links = list
    .filter((item) => item && text(item.url))
    .map((item) => ({ label: text(item.label).slice(0, 120) || "Source", url: text(item.url) }));
  if (links.length > MAX_LINKS) {
    throw new InputError(`Add at most ${MAX_LINKS} links.`);
  }
  links.forEach((link) => {
    if (link.url.length > 500 || !isHttpUrl(link.url)) {
      throw new InputError("Links must be full web addresses starting with http:// or https://.");
    }
  });
  return links;
}

function readAudioUrl(value) {
  const raw = text(value);
  if (!raw) {
    return "";
  }
  if (raw.length > 500 || !isHttpUrl(raw)) {
    throw new InputError("The audio link must be a full web address starting with https://.");
  }
  return normalizeAudioUrl(raw);
}

// Reads the song fields from a request body. With `partial`, fields that are missing keep
// their current value; otherwise every required field must be present.
function readSongFields(body, { partial = false } = {}) {
  const fields = {};
  EDITABLE.forEach((field) => {
    if (partial && body[field] === undefined) {
      return;
    }
    fields[field] = checkLength(field, text(body[field]));
  });
  REQUIRED.forEach((field) => {
    if (fields[field] !== undefined && !fields[field]) {
      throw new InputError("Please fill in the Telugu title, English title, region, category and lyrics.");
    }
    if (!partial && fields[field] === undefined) {
      throw new InputError("Please fill in the Telugu title, English title, region, category and lyrics.");
    }
  });
  if (fields.region !== undefined && !REGIONS.includes(fields.region)) {
    throw new InputError("Region must be Andhra or Telangana.");
  }
  if (!partial || body.audioUrl !== undefined) {
    fields.audioUrl = readAudioUrl(body.audioUrl);
  }
  if (!partial || body.links !== undefined) {
    fields.links = readLinks(body.links);
  }
  return fields;
}

function readObjectId(value) {
  if (!mongoose.isValidObjectId(value)) {
    throw new InputError("Submission not found", 404);
  }
  return value;
}

// ------------------------------------------------------------------ shaping responses
function mapSubmission(doc, { forAdmin = false } = {}) {
  const result = {
    id: doc._id.toString(),
    status: doc.status,
    titleTe: doc.titleTe,
    titleEn: doc.titleEn,
    region: doc.region,
    category: doc.category,
    artist: doc.artist || "",
    album: doc.album || "",
    lyrics: doc.lyrics,
    lyricsTransliteration: doc.lyricsTransliteration || "",
    lyricsTranslation: doc.lyricsTranslation || "",
    summaryEn: doc.summaryEn || "",
    summaryTe: doc.summaryTe || "",
    audioUrl: doc.audioUrl || "",
    links: (doc.links || []).map((link) => ({ label: link.label, url: link.url })),
    noteToAdmin: doc.noteToAdmin || "",
    reviewNote: doc.reviewNote || "",
    reviewedAt: doc.reviewedAt ? doc.reviewedAt.toISOString() : "",
    songId: doc.songSlug || "",
    createdAt: doc.createdAt ? doc.createdAt.toISOString() : "",
    updatedAt: doc.updatedAt ? doc.updatedAt.toISOString() : ""
  };
  if (forAdmin) {
    result.reviewedBy = doc.reviewedBy || "";
    const who = doc.contributor;
    result.contributor = who && who.email
      ? { id: who._id.toString(), name: who.name, email: who.email, blocked: Boolean(who.blocked) }
      : null;
  }
  return result;
}

function mapContributor(doc) {
  return { id: doc._id.toString(), name: doc.name, email: doc.email };
}

async function uniqueSlug(base) {
  let slug = slugify(base) || `song-${Date.now()}`;
  if (await Song.exists({ slug })) {
    slug = `${slug}-${Date.now()}`;
  }
  return slug;
}

// Songs already on the site that look like the same song: same English slug or same Telugu title.
async function findDuplicates(submission) {
  const slug = slugify(submission.titleEn);
  const or = [{ titleTe: { $regex: `^\\s*${escapeRegex(submission.titleTe)}\\s*$`, $options: "i" } }];
  if (slug) {
    or.push({ slug }, { slug: { $regex: `^${escapeRegex(slug)}-` } });
  }
  const songs = await Song.find({ $or: or }).limit(10);
  return songs.map((song) => ({ id: song.slug, titleTe: song.titleTe, titleEn: song.titleEn, region: song.region, artist: song.artist || "" }));
}

// ------------------------------------------------------------------ routes
function registerSubmissionRoutes(app, { jwtSecret, requireAdmin }) {
  const wrap = (handler) => async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error instanceof InputError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      next(error);
    }
  };

  function signContributor(contributor) {
    return jwt.sign({ sub: contributor._id.toString(), role: "contributor" }, jwtSecret, { expiresIn: "30d" });
  }

  async function requireContributor(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    let payload = null;
    try {
      payload = token ? jwt.verify(token, jwtSecret) : null;
    } catch {
      payload = null;
    }
    if (!payload || payload.role !== "contributor" || !mongoose.isValidObjectId(payload.sub)) {
      res.status(401).json({ error: "Please sign in again." });
      return;
    }
    const contributor = await Contributor.findById(payload.sub);
    if (!contributor) {
      res.status(401).json({ error: "Please sign in again." });
      return;
    }
    if (contributor.blocked) {
      res.status(403).json({ error: "This account has been blocked. Contact the site admin if you think this is a mistake." });
      return;
    }
    req.contributor = contributor;
    next();
  }

  // ---------------------------------------------------------------- accounts
  app.post("/api/contributors/register", rateLimit("register", 5, 60 * 60 * 1000), wrap(async (req, res) => {
    // A hidden form field that people never see; bots that fill every field get a quiet failure.
    if (text(req.body.website)) {
      throw new InputError("Could not create the account.");
    }
    const name = text(req.body.name);
    const email = text(req.body.email).toLowerCase();
    const password = String(req.body.password || "");
    if (name.length < 2 || name.length > 80) {
      throw new InputError("Please enter your name (2 to 80 characters).");
    }
    if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new InputError("Please enter a valid email address.");
    }
    if (password.length < 8 || password.length > 200) {
      throw new InputError("Use a password of at least 8 characters.");
    }
    if ((await Contributor.exists({ email })) || (await AdminUser.exists({ email }))) {
      throw new InputError("An account with this email already exists. Try signing in.", 409);
    }
    const contributor = await Contributor.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
    res.status(201).json({ token: signContributor(contributor), contributor: mapContributor(contributor) });
  }));

  app.post("/api/contributors/login", rateLimit("contributor-login", 20, 15 * 60 * 1000), wrap(async (req, res) => {
    const email = text(req.body.email).toLowerCase();
    const password = String(req.body.password || "");
    const contributor = await Contributor.findOne({ email });
    if (!contributor || !(await bcrypt.compare(password, contributor.passwordHash))) {
      throw new InputError("Wrong email or password.", 401);
    }
    if (contributor.blocked) {
      throw new InputError("This account has been blocked. Contact the site admin if you think this is a mistake.", 403);
    }
    res.json({ token: signContributor(contributor), contributor: mapContributor(contributor) });
  }));

  app.get("/api/contributors/me", requireContributor, (req, res) => {
    res.json(mapContributor(req.contributor));
  });

  // ---------------------------------------------------------------- contributor submissions
  app.get("/api/submissions/mine", requireContributor, wrap(async (req, res) => {
    const list = await Submission.find({ contributor: req.contributor._id }).sort({ updatedAt: -1 });
    res.json(list.map((doc) => mapSubmission(doc)));
  }));

  app.post("/api/submissions", requireContributor, rateLimit("submit", 20, 60 * 60 * 1000), wrap(async (req, res) => {
    if (text(req.body.website)) {
      throw new InputError("Could not send the song.");
    }
    const fields = readSongFields(req.body);
    const pending = await Submission.countDocuments({ contributor: req.contributor._id, status: "pending" });
    if (pending >= MAX_PENDING_PER_CONTRIBUTOR) {
      throw new InputError(`You have ${pending} songs waiting for review. Please wait for some to be reviewed before adding more.`, 429);
    }
    const doc = await Submission.create({ ...fields, contributor: req.contributor._id });
    res.status(201).json(mapSubmission(doc));
  }));

  async function ownSubmission(req) {
    const doc = await Submission.findOne({ _id: readObjectId(req.params.id), contributor: req.contributor._id });
    if (!doc) {
      throw new InputError("Submission not found", 404);
    }
    if (doc.status === "approved") {
      throw new InputError("This song has already been published. Contact the admin to change it.", 409);
    }
    return doc;
  }

  // Editing a rejected submission sends it back to the queue.
  app.put("/api/submissions/:id", requireContributor, wrap(async (req, res) => {
    const doc = await ownSubmission(req);
    if (doc.status === "rejected") {
      const pending = await Submission.countDocuments({ contributor: req.contributor._id, status: "pending" });
      if (pending >= MAX_PENDING_PER_CONTRIBUTOR) {
        throw new InputError(`You have ${pending} songs waiting for review. Please wait before sending more.`, 429);
      }
    }
    Object.assign(doc, readSongFields(req.body, { partial: true }));
    if (doc.status === "rejected") {
      doc.status = "pending";
      doc.reviewNote = "";
      doc.reviewedAt = undefined;
      doc.reviewedBy = "";
    }
    await doc.save();
    res.json(mapSubmission(doc));
  }));

  app.delete("/api/submissions/:id", requireContributor, wrap(async (req, res) => {
    const doc = await ownSubmission(req);
    await doc.deleteOne();
    res.json({ ok: true });
  }));

  // ---------------------------------------------------------------- admin review
  app.get("/api/admin/submissions", requireAdmin, wrap(async (req, res) => {
    const status = text(req.query.status) || "pending";
    if (!["pending", "approved", "rejected"].includes(status)) {
      throw new InputError("Unknown status");
    }
    const sort = status === "pending" ? { createdAt: 1 } : { reviewedAt: -1 };
    const [list, counts] = await Promise.all([
      Submission.find({ status }).sort(sort).limit(200).populate("contributor"),
      Submission.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }])
    ]);
    const totals = { pending: 0, approved: 0, rejected: 0 };
    counts.forEach((row) => {
      totals[row._id] = row.n;
    });
    res.json({ counts: totals, submissions: list.map((doc) => mapSubmission(doc, { forAdmin: true })) });
  }));

  async function findForAdmin(id) {
    const doc = await Submission.findById(readObjectId(id)).populate("contributor");
    if (!doc) {
      throw new InputError("Submission not found", 404);
    }
    return doc;
  }

  app.get("/api/admin/submissions/:id", requireAdmin, wrap(async (req, res) => {
    const doc = await findForAdmin(req.params.id);
    res.json({ ...mapSubmission(doc, { forAdmin: true }), possibleDuplicates: await findDuplicates(doc) });
  }));

  // The admin can correct any field before approving.
  app.put("/api/admin/submissions/:id", requireAdmin, wrap(async (req, res) => {
    const doc = await findForAdmin(req.params.id);
    if (doc.status !== "pending") {
      throw new InputError("Only pending submissions can be edited here. Edit published songs in the song editor.", 409);
    }
    Object.assign(doc, readSongFields(req.body, { partial: true }));
    await doc.save();
    res.json({ ...mapSubmission(doc, { forAdmin: true }), possibleDuplicates: await findDuplicates(doc) });
  }));

  app.post("/api/admin/submissions/:id/approve", requireAdmin, wrap(async (req, res) => {
    const id = readObjectId(req.params.id);
    // Every song on the site has a recording; contributors may leave it out, but the admin adds one first.
    const current = await Submission.findById(id);
    if (current && current.status === "pending" && !current.audioUrl) {
      throw new InputError("Add an audio link before publishing this song.");
    }
    // Claim the submission first, so a double click cannot publish the song twice.
    const doc = await Submission.findOneAndUpdate(
      { _id: id, status: "pending" },
      { $set: { status: "approved", reviewedAt: new Date(), reviewedBy: req.auth.email || "", reviewNote: checkLength("reviewNote", text(req.body.note)) } },
      { new: true }
    ).populate("contributor");
    if (!doc) {
      throw new InputError("This submission is no longer pending.", 409);
    }
    let song;
    try {
      song = await Song.create({
        slug: await uniqueSlug(doc.titleEn || doc.titleTe),
        titleTe: doc.titleTe,
        titleEn: doc.titleEn,
        region: doc.region,
        category: doc.category,
        artist: doc.artist,
        album: doc.album,
        lyrics: doc.lyrics,
        lyricsTransliteration: doc.lyricsTransliteration,
        lyricsTranslation: doc.lyricsTranslation,
        summaryEn: doc.summaryEn,
        summaryTe: doc.summaryTe,
        audioVersions: doc.audioUrl ? [{ label: "Primary Audio", url: doc.audioUrl }] : [],
        links: doc.links
      });
    } catch (error) {
      await Submission.updateOne({ _id: id }, { $set: { status: "pending", reviewNote: "", reviewedBy: "" }, $unset: { reviewedAt: 1 } });
      throw error;
    }
    doc.songSlug = song.slug;
    await doc.save();
    await Category.updateOne({ name: doc.category }, { $setOnInsert: { name: doc.category } }, { upsert: true });
    res.json(mapSubmission(doc, { forAdmin: true }));
  }));

  app.post("/api/admin/submissions/:id/reject", requireAdmin, wrap(async (req, res) => {
    const note = checkLength("reviewNote", text(req.body.note));
    if (note.length < 3) {
      throw new InputError("Add a short note so the contributor knows why.");
    }
    const doc = await Submission.findOneAndUpdate(
      { _id: readObjectId(req.params.id), status: "pending" },
      { $set: { status: "rejected", reviewNote: note, reviewedAt: new Date(), reviewedBy: req.auth.email || "" } },
      { new: true }
    ).populate("contributor");
    if (!doc) {
      throw new InputError("This submission is no longer pending.", 409);
    }
    res.json(mapSubmission(doc, { forAdmin: true }));
  }));

  // ---------------------------------------------------------------- admin: contributors
  app.get("/api/admin/contributors", requireAdmin, wrap(async (req, res) => {
    const [people, counts] = await Promise.all([
      Contributor.find({}).sort({ createdAt: -1 }).limit(500),
      Submission.aggregate([{ $group: { _id: { c: "$contributor", s: "$status" }, n: { $sum: 1 } } }])
    ]);
    const byId = new Map();
    counts.forEach((row) => {
      const key = String(row._id.c);
      const entry = byId.get(key) || { pending: 0, approved: 0, rejected: 0 };
      entry[row._id.s] = row.n;
      byId.set(key, entry);
    });
    res.json(people.map((person) => ({
      ...mapContributor(person),
      blocked: Boolean(person.blocked),
      joinedAt: person.createdAt ? person.createdAt.toISOString().slice(0, 10) : "",
      submissions: byId.get(person._id.toString()) || { pending: 0, approved: 0, rejected: 0 }
    })));
  }));

  app.put("/api/admin/contributors/:id", requireAdmin, wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw new InputError("Contributor not found", 404);
    }
    const person = await Contributor.findByIdAndUpdate(req.params.id, { $set: { blocked: Boolean(req.body.blocked) } }, { new: true });
    if (!person) {
      throw new InputError("Contributor not found", 404);
    }
    res.json({ ...mapContributor(person), blocked: person.blocked });
  }));
}

module.exports = { registerSubmissionRoutes, rateLimit, _forTests: { readSongFields, readLinks, readAudioUrl } };
