BEGIN;

CREATE SCHEMA IF NOT EXISTS lyrics_typing;
REVOKE ALL ON SCHEMA lyrics_typing FROM PUBLIC;

CREATE TABLE IF NOT EXISTS lyrics_typing.tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  artist text NOT NULL,
  tag text NOT NULL,
  youtube_id text NOT NULL DEFAULT '',
  lines jsonb NOT NULL CHECK (jsonb_typeof(lines) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lyrics_typing.scores (
  id uuid PRIMARY KEY,
  player_name text NOT NULL,
  track_title text NOT NULL,
  wpm integer NOT NULL CHECK (wpm BETWEEN 0 AND 1000),
  accuracy integer NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
  score integer NOT NULL CHECK (score >= 0),
  max_combo integer NOT NULL CHECK (max_combo >= 0),
  mode text NOT NULL CHECK (mode IN ('solo', 'friend')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tracks_created_idx ON lyrics_typing.tracks (created_at DESC, id);
CREATE INDEX IF NOT EXISTS scores_leaderboard_idx ON lyrics_typing.scores (wpm DESC, accuracy DESC, created_at, id);

ALTER TABLE lyrics_typing.tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE lyrics_typing.scores ENABLE ROW LEVEL SECURITY;

COMMIT;
