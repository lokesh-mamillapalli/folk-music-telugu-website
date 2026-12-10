#!/usr/bin/env node
/*
 * Copy the `artist` column of each collection's songs.csv into the database, changing nothing else.
 *
 *   node scripts/sync-artists.js           # dry run: lists the changes
 *   node scripts/sync-artists.js --apply   # writes them
 *
 * Use it after correcting singer names in the CSV files. Unlike scripts/import-songs.js it leaves
 * lyrics, summaries, links and any edits made in the admin panel alone.
 */
const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mongoose = require("mongoose");
const { Song, slugify } = require("../models");

// folder -> the list its songs belong to (a region, or the Women's Songs collection)
const FOLDERS = [
  ["andhra-songs", "Andhra"],
  ["telangana-songs", "Telangana"],
  ["telangana-poets", "Telangana"],
  ["women-songs", "women"]
];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((cell) => cell.trim() !== ""));
  return body.map((r) => Object.fromEntries(header.map((key, idx) => [key.trim(), (r[idx] || "").trim()])));
}

async function main() {
  const apply = process.argv.includes("--apply");
  if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI missing from .env");
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  const songs = await Song.find({}, { slug: 1, region: 1, section: 1, artist: 1 });
  const listOf = (s) => (s.section === "women" ? "women" : s.region);
  const bySlug = new Map(songs.map((s) => [s.slug, s]));

  const changes = [];
  const missing = [];
  for (const [folder, list] of FOLDERS) {
    const file = path.join(__dirname, "..", folder, "songs.csv");
    if (!fs.existsSync(file)) continue;
    for (const row of parseCsv(fs.readFileSync(file, "utf8"))) {
      const base = slugify(row.titleEn);
      // The importer gives a song that also exists in another list a "-<list>" suffix.
      const song = [base, `${base}-${list.toLowerCase()}`].map((s) => bySlug.get(s)).find((s) => s && listOf(s) === list);
      if (!song) {
        missing.push(`${folder} ${row.no} ${base}`);
        continue;
      }
      const artist = row.artist || "";
      if ((song.artist || "") !== artist) {
        changes.push({ song, artist, where: `${folder} ${row.no}` });
      }
    }
  }

  changes.forEach(({ song, artist, where }) => console.log(`${where.padEnd(20)} ${song.slug}: "${song.artist}" -> "${artist}"`));
  if (missing.length) console.log(`\nNot in the database (skipped): ${missing.join(", ")}`);
  console.log(`\n${changes.length} song(s) to change.`);

  if (apply) {
    for (const { song, artist } of changes) {
      await Song.updateOne({ _id: song._id }, { $set: { artist } });
    }
    console.log("Written.");
  } else {
    console.log("Dry run only. Re-run with --apply to write.");
  }
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
