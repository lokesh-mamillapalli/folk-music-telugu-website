#!/usr/bin/env node
/**
 * Merge the Andhra, Telangana and women's-song categories into one shared set.
 *
 *   node scripts/merge-categories.js           preview only, writes nothing
 *   node scripts/merge-categories.js --apply   update the database and both songs.csv files
 *
 * --apply first saves every song's old category to scripts/category-backup-<time>.json.
 */
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
require("dotenv").config({ path: path.join(ROOT, ".env") });
const mongoose = require("mongoose");
const { Song, Category, slugify } = require("../models");

// Shared category: the Andhra, Telangana and women's-song labels it takes in.
const MERGED = {
  "Love & Romance": ["Love Songs", "Love songs", "Romance", "Heartbreak", "Tribal Romance"],
  "Family & Women's Life": ["Family", "Domestic", "Domestic Tragedy", "Songs of a woman’s life"],
  "Wedding & Ceremony": ["Marriage Songs", "Wedding and ritual songs"],
  "Lullabies & Children's Songs": ["Lullabies", "Children’s play songs"],
  "Devotional & Mythology": ["Devotional & Ritual Songs", "Devotional", "Village goddess songs", "Mythological story songs"],
  "Festival & Swing Songs": ["Festival", "Festival songs", "Swing songs"],
  "Work & Farming": ["Work Songs", "Work songs", "Agrarian"],
  "Comedy & Satire": ["Comedy & Satire Songs", "Satire", "Lifestyle", "Travel", "Humorous and satirical songs"],
  "Laments & Elegies": ["Tragedy Songs", "Elegy"],
  "Protest & Social Issues": [
    "Protest", "Movement", "Revolutionary", "Labor Rights", "Tribal Protest", "Tribal Rights",
    "Social songs", "Social Justice", "Social Tragedy", "Migration",
    "Songs of complaint and resistance", "Revolutionary and protest songs"
  ],
  "Village & Daily Life": ["Nature", "Nostalgia", "Tribute", "Songs of daily life"]
};

// Songs whose content does not fit the group their old label points to: [region, number, new category].
// "Tribal" names a community rather than a theme, so those songs are placed one by one.
const EXCEPTIONS = [
  ["Telangana", "074", "Festival & Swing Songs"], // Rela Re: Andhra's copy is also Festival
  ["Telangana", "100", "Protest & Social Issues"], // Rela Rela Re: Adivasi rights song
  ["Telangana", "081", "Love & Romance"], // Poru Bandaru: courtship, was "Protest"
  ["Telangana", "079", "Laments & Elegies"], // Yeniyallo: lament, was "Festival"
  ["Telangana", "093", "Protest & Social Issues"], // Chalo Vijayageeti: march, was "Elegy"
  ["Telangana", "098", "Laments & Elegies"], // Aadivaasula: elegy, was "Tribal Rights"
  ["Telangana", "096", "Work & Farming"], // Sinuku Sinuku: farm crisis, was "Nature"
  ["Telangana", "082", "Devotional & Mythology"], // Andariki Amma: salute to a mother figure, was "Family"
  ["Andhra", "062", "Lullabies & Children's Songs"], // Andala Paapayi: blessing over a baby
  ["Andhra", "094", "Lullabies & Children's Songs"], // Gali: kite song
  ["Andhra", "095", "Lullabies & Children's Songs"], // Gorinka: myna question-and-answer
  ["Andhra", "025", "Village & Daily Life"], // Kobbaraku Needalo: praise of Konaseema
  ["Andhra", "056", "Village & Daily Life"], // Yeru Paadindhi: praise of language and land
  ["Andhra", "053", "Village & Daily Life"], // Bandira Poga Bandira: marvels at the steam train
  ["Andhra", "069", "Comedy & Satire"] // Uravuthala Oka Mata: pokes fun at village romances
];

const FOLDERS = { Andhra: "andhra-songs", Telangana: "telangana-songs" };
const OLD_TO_NEW = new Map(Object.entries(MERGED).flatMap(([to, from]) => [to, ...from].map((f) => [f, to])));

// Split one CSV line into raw fields, keeping quotes so untouched fields are written back unchanged.
const rawFields = (line) => `${line},`.match(/("(?:[^"]|"")*"|[^,]*),/g).map((f) => f.slice(0, -1));
const unquote = (f) => f.replace(/^"([\s\S]*)"$/, "$1").replace(/""/g, '"');

function readCsv(region) {
  const file = path.join(ROOT, FOLDERS[region], "songs.csv");
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const header = rawFields(lines[0].replace(/^﻿/, "").replace(/\r$/, ""));
  return { file, lines, header };
}

async function main() {
  const apply = process.argv.includes("--apply");

  // Find each exception's English title so it can be matched to its database song.
  const exceptions = new Map();
  for (const [region, no, to] of EXCEPTIONS) {
    const { lines, header } = readCsv(region);
    const row = lines.map((l) => rawFields(l.replace(/\r$/, ""))).find((f) => f[header.indexOf("no")] === no);
    if (!row) throw new Error(`${region} song ${no} is not in songs.csv`);
    const slug = slugify(unquote(row[header.indexOf("titleEn")]));
    exceptions.set(`${region}:${slug}`, to);
  }

  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  const songs = await Song.find({}, { slug: 1, region: 1, category: 1, titleEn: 1 }).lean();

  const used = new Set();
  const unmapped = [];
  const plan = songs.map((song) => {
    const base = slugify(song.titleEn);
    const key = `${song.region}:${base}`;
    if (exceptions.has(key)) used.add(key);
    const to = exceptions.get(key) || OLD_TO_NEW.get(song.category);
    if (!to) unmapped.push(`${song.slug} (${song.category})`);
    return { ...song, to };
  });
  const missed = [...exceptions.keys()].filter((k) => !used.has(k));
  if (unmapped.length || missed.length) {
    throw new Error(`No mapping for: ${unmapped.join(", ") || "none"}; exceptions not found: ${missed.join(", ") || "none"}`);
  }

  console.log("New category".padEnd(32), "Andhra", "Telangana");
  for (const name of Object.keys(MERGED)) {
    const count = (region) => String(plan.filter((s) => s.to === name && s.region === region).length);
    console.log(name.padEnd(32), count("Andhra").padStart(6), count("Telangana").padStart(9));
  }
  const changed = plan.filter((s) => s.category !== s.to);
  console.log(`\n${plan.length} songs, ${changed.length} would change.`);

  if (!apply) {
    console.log("Preview only — nothing was written.");
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backup = path.join(__dirname, `category-backup-${stamp}.json`);
  const oldCategories = (await Category.find({}).lean()).map((c) => c.name);
  fs.writeFileSync(backup, JSON.stringify({ categories: oldCategories, songs }, null, 2));
  console.log(`Backup: ${backup}`);

  if (changed.length) {
    await Song.bulkWrite(changed.map((s) => ({ updateOne: { filter: { _id: s._id }, update: { $set: { category: s.to } } } })));
  }
  for (const name of Object.keys(MERGED)) {
    await Category.updateOne({ name }, { $setOnInsert: { name } }, { upsert: true });
  }
  // Remove only the old labels; categories added by hand in the admin page stay.
  await Category.deleteMany({ name: { $in: [...OLD_TO_NEW.keys(), "Tribal"].filter((n) => !MERGED[n]) } });

  // Keep songs.csv in step, so a later re-import does not bring the old labels back.
  for (const region of Object.keys(FOLDERS)) {
    const { file, lines, header } = readCsv(region);
    const [noAt, titleAt, catAt] = ["no", "titleEn", "category"].map((k) => header.indexOf(k));
    const out = lines.map((line, i) => {
      if (i === 0 || !line.trim()) return line;
      const end = line.endsWith("\r") ? "\r" : "";
      const f = rawFields(line.slice(0, line.length - end.length));
      const to = exceptions.get(`${region}:${slugify(unquote(f[titleAt]))}`) || OLD_TO_NEW.get(unquote(f[catAt]));
      if (!to) throw new Error(`${region} song ${f[noAt]}: no mapping for ${f[catAt]}`);
      f[catAt] = /[",]/.test(to) ? `"${to}"` : to;
      return f.join(",") + end;
    });
    fs.writeFileSync(file, out.join("\n"));
  }
  console.log("Database and songs.csv files updated.");
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
