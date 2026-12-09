const mongoose = require("mongoose");

const songSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    titleTe: { type: String, required: true },
    titleEn: { type: String, required: true },
    region: { type: String, required: true },
    category: { type: String, required: true },
    artist: { type: String, default: "" },
    // Who wrote the song, when it is a known poet's (e.g. Gaddar); `artist` is who sings it.
    writer: { type: String, default: "" },
    album: { type: String, default: "" },
    year: { type: String, default: "" },
    // "women" for songs in the Women's Songs collection; empty for the regional collections.
    section: { type: String, default: "" },
    // Empty when we only have a link to the lyrics or a recording of the song.
    lyrics: { type: String, default: "" },
    // A short note shown with the lyrics: where the text comes from, or why it is incomplete.
    lyricsNote: { type: String, default: "" },
    // Line-aligned with `lyrics`: line N of each field belongs to lyric line N.
    lyricsTransliteration: { type: String, default: "" },
    lyricsTranslation: { type: String, default: "" },
    summaryEn: { type: String, default: "" },
    summaryTe: { type: String, default: "" },
    audioVersions: [
      {
        label: { type: String, required: true },
        url: { type: String, required: true }
      }
    ],
    links: [
      {
        label: { type: String, required: true },
        url: { type: String, required: true }
      }
    ]
  },
  { timestamps: true }
);

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true }
  },
  { timestamps: true }
);

const adminUserSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true }
  },
  { timestamps: true }
);

// People who register on the Contribute page. They can only submit songs for review.
const contributorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    blocked: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// A song sent in by a contributor. It stays here, out of the public Song list, until an admin
// approves it; approval copies it into a new Song and records that song's slug.
const submissionSchema = new mongoose.Schema(
  {
    contributor: { type: mongoose.Schema.Types.ObjectId, ref: "Contributor", required: true, index: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    titleTe: { type: String, required: true },
    titleEn: { type: String, required: true },
    region: { type: String, required: true },
    category: { type: String, required: true },
    artist: { type: String, default: "" },
    album: { type: String, default: "" },
    year: { type: String, default: "" },
    lyrics: { type: String, required: true },
    lyricsTransliteration: { type: String, default: "" },
    lyricsTranslation: { type: String, default: "" },
    summaryEn: { type: String, default: "" },
    summaryTe: { type: String, default: "" },
    audioUrl: { type: String, default: "" },
    links: [
      {
        label: { type: String, required: true },
        url: { type: String, required: true }
      }
    ],
    // Anything the contributor wants the reviewer to know (where the song is from, permission, etc.).
    noteToAdmin: { type: String, default: "" },
    // Filled in by the admin.
    reviewNote: { type: String, default: "" },
    reviewedAt: { type: Date },
    reviewedBy: { type: String, default: "" },
    songSlug: { type: String, default: "" }
  },
  { timestamps: true }
);

const Song = mongoose.model("Song", songSchema);
const Category = mongoose.model("Category", categorySchema);
const AdminUser = mongoose.model("AdminUser", adminUserSchema);
const Contributor = mongoose.model("Contributor", contributorSchema);
const Submission = mongoose.model("Submission", submissionSchema);

function slugify(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getGoogleDriveFileId(urlValue) {
  const value = String(urlValue || "").trim();
  if (!value) {
    return "";
  }

  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes("drive.google.com") && !host.includes("docs.google.com")) {
      return "";
    }

    const idFromQuery = parsed.searchParams.get("id");
    if (idFromQuery) {
      return idFromQuery;
    }

    const fileMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/i);
    if (fileMatch && fileMatch[1]) {
      return fileMatch[1];
    }
  } catch {
    return "";
  }

  return "";
}

function normalizeAudioUrl(audioUrl) {
  const value = String(audioUrl || "").trim();
  if (!value) {
    return "";
  }

  const driveFileId = getGoogleDriveFileId(value);
  if (!driveFileId) {
    return value;
  }

  return `https://docs.google.com/uc?export=download&id=${encodeURIComponent(driveFileId)}`;
}

module.exports = {
  Song,
  Category,
  AdminUser,
  Contributor,
  Submission,
  slugify,
  escapeRegex,
  getGoogleDriveFileId,
  normalizeAudioUrl
};
