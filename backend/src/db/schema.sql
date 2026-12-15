-- NagarSeva PostgreSQL Schema
-- Automatically applied when DATABASE_URL is configured

CREATE TABLE IF NOT EXISTS wards (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  zone VARCHAR(60) NOT NULL,
  population INTEGER NOT NULL,
  svi_index DOUBLE PRECISION NOT NULL,
  reporting_propensity DOUBLE PRECISION NOT NULL,
  center_lat DOUBLE PRECISION NOT NULL,
  center_lng DOUBLE PRECISION NOT NULL,
  map_x DOUBLE PRECISION NOT NULL,
  map_y DOUBLE PRECISION NOT NULL,
  sla_target_hours INTEGER NOT NULL DEFAULT 48
);

CREATE TABLE IF NOT EXISTS sensitive_pois (
  id SERIAL PRIMARY KEY,
  ward_id INTEGER REFERENCES wards(id) ON DELETE CASCADE,
  name VARCHAR(140) NOT NULL,
  poi_type VARCHAR(40) NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  criticality_weight DOUBLE PRECISION NOT NULL DEFAULT 1.0
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'citizen',
  ward_id INTEGER REFERENCES wards(id) ON DELETE SET NULL,
  department VARCHAR(80),
  civic_points INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS complaints (
  id SERIAL PRIMARY KEY,
  ticket_code VARCHAR(32) UNIQUE NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ward_id INTEGER NOT NULL REFERENCES wards(id),
  title VARCHAR(180) NOT NULL,
  category VARCHAR(60) NOT NULL,
  description TEXT NOT NULL,
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  photo_url TEXT,
  image_dhash VARCHAR(64),
  severity_reported VARCHAR(20) NOT NULL DEFAULT 'medium',
  status VARCHAR(32) NOT NULL DEFAULT 'Pending',
  assigned_department VARCHAR(80) NOT NULL,
  assigned_officer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  sla_deadline TIMESTAMPTZ NOT NULL,
  corroboration_count INTEGER NOT NULL DEFAULT 1,
  priority_score DOUBLE PRECISION NOT NULL DEFAULT 50,
  priority_breakdown TEXT NOT NULL DEFAULT '{}',
  resolution_notes TEXT,
  resolution_photo_url TEXT,
  resolved_at TIMESTAMPTZ,
  citizen_rating INTEGER,
  citizen_feedback TEXT,
  citizen_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS corroborations (
  id SERIAL PRIMARY KEY,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(complaint_id, user_id)
);

CREATE TABLE IF NOT EXISTS civic_ledger (
  id SERIAL PRIMARY KEY,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  event_type VARCHAR(40) NOT NULL,
  from_status VARCHAR(32),
  to_status VARCHAR(32),
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_name VARCHAR(120) NOT NULL,
  actor_role VARCHAR(20) NOT NULL,
  details TEXT NOT NULL,
  prev_hash VARCHAR(64) NOT NULL,
  entry_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
