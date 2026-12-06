#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const backendRequire = createRequire("/app/apps/backend/package.json");
const { PrismaClient } = backendRequire("@prisma/client");
const { PrismaPg } = backendRequire("@prisma/adapter-pg");
const { Pool } = backendRequire("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
const mediaDir = process.env.EXERCISE_MEDIA_DIR || "/app/apps/backend/uploads/exercises";

function valid(buffer, mime) {
  if (mime === "image/webp") return buffer.length >= 12 && buffer.toString("ascii",0,4)==="RIFF" && buffer.toString("ascii",8,12)==="WEBP";
  if (mime === "image/jpeg") return buffer.length >= 3 && buffer[0]===0xff && buffer[1]===0xd8 && buffer[2]===0xff;
  if (mime === "image/png") return buffer.length >= 8 && buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (mime === "image/gif") return buffer.length >= 6 && ["GIF87a","GIF89a"].includes(buffer.toString("ascii",0,6));
  if (mime === "video/mp4") return buffer.length >= 12 && buffer.toString("ascii",4,8)==="ftyp";
  if (mime === "video/webm") return buffer.length >= 4 && buffer.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  return false;
}

async function main() {
  const rows = await prisma.exerciseMedia.findMany({
    include: { exercise: { select: { id: true, name: true, isActive: true } } }
  });
  const missing = [];
  const invalid = [];
  const sizeMismatch = [];
  const videoCounts = new Map();
  const bySource = {};
  for (const row of rows) {
    if (row.type === "VIDEO") videoCounts.set(row.exerciseId, (videoCounts.get(row.exerciseId) || 0) + 1);
    bySource[row.sourceName || "(no source)"] = (bySource[row.sourceName || "(no source)"] || 0) + 1;
    const file = path.join(mediaDir, row.storageKey || "");
    if (!row.storageKey || !fs.existsSync(file)) { missing.push(row.id + ":" + row.originalName); continue; }
    const buffer = fs.readFileSync(file);
    if (!valid(buffer, row.mimeType)) invalid.push(row.id + ":" + row.originalName + ":" + row.mimeType);
    if (row.fileSize != null && buffer.length !== row.fileSize) sizeMismatch.push(row.id + ":" + row.originalName);
  }
  const overLimit = Array.from(videoCounts.entries()).filter(function (entry) { return entry[1] > 2; });
  const fileCount = fs.readdirSync(mediaDir, { withFileTypes: true }).filter(function (entry) { return entry.isFile(); }).length;
  const result = {
    exerciseMediaRows: rows.length,
    filesInStorage: fileCount,
    missing: missing.length,
    invalidSignature: invalid.length,
    sizeMismatch: sizeMismatch.length,
    exercisesOverTwoVideos: overLimit.length,
    videoMediaRows: rows.filter(function (row) { return row.type === "VIDEO"; }).length,
    declaredVideoRows: rows.filter(function (row) { return row.type === "VIDEO" && row.rightsStatus === "DECLARED"; }).length,
    bySource: bySource,
    examples: { missing: missing.slice(0,5), invalid: invalid.slice(0,5), sizeMismatch: sizeMismatch.slice(0,5), overLimit: overLimit.slice(0,5) }
  };
  console.log(JSON.stringify(result, null, 2));
  if (missing.length || invalid.length || sizeMismatch.length || overLimit.length) process.exitCode = 2;
}
main().catch(function (error) { console.error(error); process.exitCode = 1; }).finally(async function () { await prisma.$disconnect(); });
