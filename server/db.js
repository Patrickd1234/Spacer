// Tiny JSON-file-backed data store.
// Everything lives in one object that is written to data/data.json on every change.
// This keeps the app dependency-free (no database to install) while still persisting
// across restarts. For a real deployment you'd swap this layer for SQLite/Postgres.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSeed } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'data.json');

let data = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function load() {
  ensureDir();
  if (fs.existsSync(DATA_FILE)) {
    try {
      data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return data;
    } catch (err) {
      console.error('data.json was corrupt, reseeding:', err.message);
    }
  }
  data = buildSeed();
  save();
  return data;
}

export function save() {
  ensureDir();
  // Write to a temp file first, then rename over the real one. Rename is atomic
  // on the same filesystem, so a crash mid-write can never corrupt data.json —
  // readers always see either the old complete file or the new complete file.
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

export function reset() {
  data = buildSeed();
  save();
  return data;
}

// Accessor used everywhere. Lazily loads on first call.
export function db() {
  if (!data) load();
  return data;
}

export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
