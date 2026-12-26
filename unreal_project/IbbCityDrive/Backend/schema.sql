-- IBB CITY DRIVE - Production PostgreSQL Backend Schema
-- Passwords MUST be stored using Argon2id or bcrypt hashes (never plaintext).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(40) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE,
  password_hash TEXT, -- NULL allowed strictly for guest accounts
  is_guest BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_language VARCHAR(5) NOT NULL DEFAULT 'ar',
  cash INTEGER NOT NULL DEFAULT 4500 CHECK (cash >= 0),
  total_distance_km NUMERIC(12, 3) NOT NULL DEFAULT 0,
  missions_completed INTEGER NOT NULL DEFAULT 0,
  selected_vehicle_id VARCHAR(40) NOT NULL DEFAULT 'land_cruiser_2006',
  transmission_mode VARCHAR(12) NOT NULL DEFAULT 'auto',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE player_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  vehicle_id VARCHAR(40) NOT NULL,
  paint_hex VARCHAR(7) NOT NULL DEFAULT '#f2f0ea',
  upgrade_engine_lvl SMALLINT NOT NULL DEFAULT 1,
  upgrade_tires_lvl SMALLINT NOT NULL DEFAULT 1,
  fuel_percent NUMERIC(5, 2) NOT NULL DEFAULT 100.0,
  damage_percent NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, vehicle_id)
);

CREATE TABLE friendships (
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, friend_id),
  CHECK (player_id <> friend_id)
);

CREATE TABLE custom_race_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  title_ar VARCHAR(120) NOT NULL,
  title_en VARCHAR(120),
  checkpoints_json JSONB NOT NULL,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE multiplayer_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(12) UNIQUE NOT NULL,
  host_player_id UUID REFERENCES players(id) ON DELETE SET NULL,
  mode_id VARCHAR(32) NOT NULL,
  is_private BOOLEAN NOT NULL DEFAULT FALSE,
  max_players SMALLINT NOT NULL DEFAULT 12,
  server_endpoint VARCHAR(255),
  status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'racing', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE race_leaderboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id VARCHAR(64) NOT NULL,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  vehicle_id VARCHAR(40) NOT NULL,
  duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
  position SMALLINT,
  server_verified BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_leaderboard_route_time ON race_leaderboards (route_id, duration_ms ASC);
CREATE INDEX idx_sessions_status ON multiplayer_sessions (status);
