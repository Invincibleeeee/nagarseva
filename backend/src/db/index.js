import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let dbDialect = "sqlite";
let pgPool = null;
let sqliteDb = null;

const SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS wards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  zone TEXT NOT NULL,
  population INTEGER NOT NULL,
  svi_index REAL NOT NULL,
  reporting_propensity REAL NOT NULL,
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  map_x REAL NOT NULL,
  map_y REAL NOT NULL,
  sla_target_hours INTEGER NOT NULL DEFAULT 48
);

CREATE TABLE IF NOT EXISTS sensitive_pois (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ward_id INTEGER REFERENCES wards(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  poi_type TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  criticality_weight REAL NOT NULL DEFAULT 1.0
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  mobile TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'citizen',
  ward_id INTEGER REFERENCES wards(id) ON DELETE SET NULL,
  department TEXT,
  civic_points INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_code TEXT UNIQUE NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  address TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  photo_url TEXT,
  image_dhash TEXT,
  severity_reported TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'Pending',
  assigned_department TEXT NOT NULL,
  assigned_officer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  sla_deadline TEXT NOT NULL,
  corroboration_count INTEGER NOT NULL DEFAULT 1,
  priority_score REAL NOT NULL DEFAULT 50,
  priority_breakdown TEXT NOT NULL DEFAULT '{}',
  resolution_notes TEXT,
  resolution_photo_url TEXT,
  resolved_at TEXT,
  citizen_rating INTEGER,
  citizen_feedback TEXT,
  citizen_verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS corroborations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT,
  lat REAL,
  lng REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(complaint_id, user_id)
);

CREATE TABLE IF NOT EXISTS civic_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  details TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

function translatePlaceholdersForSqlite(sql, params = []) {
  const expanded = [];
  const translated = sql.replace(/\$(\d+)/g, (_, numStr) => {
    const idx = Number(numStr) - 1;
    expanded.push(params[idx] === undefined ? null : params[idx]);
    return "?";
  });
  return { sql: translated, params: expanded.length ? expanded : params };
}

function normalizeSqliteParams(params) {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    if (p instanceof Date) return p.toISOString();
    return p;
  });
}

export async function initDatabase() {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    try {
      const candidatePool = new Pool({
        connectionString: databaseUrl,
        ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 4000,
      });
      await candidatePool.query("SELECT 1");
      pgPool = candidatePool;
      dbDialect = "postgres";

      const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
      await pgPool.query(schemaSql);
      console.log("[DB] Connected to PostgreSQL and verified schema.");
      return { dialect: dbDialect };
    } catch (err) {
      console.warn(`[DB] PostgreSQL connection failed (${err.message}). Falling back to local SQLite.`);
    }
  }

  const dataDir = path.resolve(__dirname, "../../data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "nagarseva.db");

  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec("PRAGMA journal_mode = WAL;");
  sqliteDb.exec("PRAGMA foreign_keys = ON;");
  sqliteDb.exec(SQLITE_SCHEMA);
  dbDialect = "sqlite";

  console.log(`[DB] Connected to persistent SQLite store (${dbPath}).`);
  return { dialect: dbDialect, path: dbPath };
}

export function getDbInfo() {
  return { dialect: dbDialect };
}

export async function query(sql, params = []) {
  if (dbDialect === "postgres") {
    const res = await pgPool.query(sql, params);
    return res.rows;
  }

  const { sql: sqliteSql, params: sqliteParams } = translatePlaceholdersForSqlite(sql, params);
  const cleanParams = normalizeSqliteParams(sqliteParams);
  const stmt = sqliteDb.prepare(sqliteSql);
  const trimmed = sqliteSql.trim().toUpperCase();
  const returnsRows =
    trimmed.startsWith("SELECT") ||
    trimmed.startsWith("WITH") ||
    trimmed.includes("RETURNING");

  if (returnsRows) {
    return stmt.all(...cleanParams);
  }
  const info = stmt.run(...cleanParams);
  return { changes: info.changes, lastInsertRowid: Number(info.lastInsertRowid) };
}

export async function getOne(sql, params = []) {
  const rows = await query(sql, params);
  return Array.isArray(rows) ? rows[0] || null : null;
}

export async function checkDbHealth() {
  try {
    await query("SELECT 1 AS ok");
    return { healthy: true, dialect: dbDialect };
  } catch (error) {
    return { healthy: false, dialect: dbDialect, error: error.message };
  }
}
