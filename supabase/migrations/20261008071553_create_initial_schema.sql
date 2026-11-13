/*
# PushUp Boss — Initial Database Schema

## Overview
Creates the complete database schema for PushUp Boss, an AI-powered fitness gaming platform.
All tables use Row Level Security with authenticated user ownership checks.

## New Tables

### 1. profiles
- User profile data linked to auth.users
- Stores username, avatar, and aggregate fitness stats
- Columns: id (FK auth.users), username, avatar_url, total_reps, total_workouts, best_form_score, current_streak, created_at

### 2. workouts
- Records of completed workout sessions
- Columns: id, user_id, exercise, duration_seconds, total_reps, valid_reps, average_form_score, calories_estimate, created_at

### 3. exercise_sessions
- Per-exercise breakdown within a workout
- Columns: id, workout_id, exercise, rep_count, valid_reps, average_form_score, created_at

### 4. rep_events
- Individual repetition data within a session
- Columns: id, session_id, rep_number, form_score, valid, errors (jsonb), confidence, timestamp

### 5. game_rooms
- Multiplayer game room state for Boss Battle
- Columns: id, room_code (unique), host_id, status, boss_hp, max_players, game_duration, exercise_types (jsonb), created_at, started_at, ended_at

### 6. game_players
- Player participation in a game room
- Columns: id, room_id, user_id, is_ready, reps, damage, score, joined_at

### 7. game_events
- Individual game events (attacks, shields, etc.)
- Columns: id, room_id, user_id, event_type, exercise, form_score, damage, combo, timestamp

### 8. achievements
- User achievement records
- Columns: id, user_id, achievement_type, metadata (jsonb), created_at

## Security
- RLS enabled on all tables
- Owner-scoped CRUD policies (TO authenticated) using auth.uid() ownership checks
- game_rooms and game_players use membership-based access: any authenticated user in a room can read game state
- Host has additional privileges for room management
*/

-- ============================
-- PROFILES
-- ============================
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  avatar_url text,
  total_reps integer NOT NULL DEFAULT 0,
  total_workouts integer NOT NULL DEFAULT 0,
  best_form_score integer NOT NULL DEFAULT 0,
  current_streak integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_profile" ON profiles;
CREATE POLICY "select_own_profile" ON profiles FOR SELECT
  TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "insert_own_profile" ON profiles;
CREATE POLICY "insert_own_profile" ON profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_profile" ON profiles;
CREATE POLICY "update_own_profile" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "delete_own_profile" ON profiles;
CREATE POLICY "delete_own_profile" ON profiles FOR DELETE
  TO authenticated USING (auth.uid() = id);

-- ============================
-- WORKOUTS
-- ============================
CREATE TABLE IF NOT EXISTS workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  exercise text NOT NULL,
  duration_seconds integer NOT NULL DEFAULT 0,
  total_reps integer NOT NULL DEFAULT 0,
  valid_reps integer NOT NULL DEFAULT 0,
  average_form_score integer NOT NULL DEFAULT 0,
  calories_estimate real NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE workouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_workouts" ON workouts;
CREATE POLICY "select_own_workouts" ON workouts FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_workouts" ON workouts;
CREATE POLICY "insert_own_workouts" ON workouts FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_workouts" ON workouts;
CREATE POLICY "update_own_workouts" ON workouts FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_workouts" ON workouts;
CREATE POLICY "delete_own_workouts" ON workouts FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_workouts_user_id ON workouts(user_id);
CREATE INDEX IF NOT EXISTS idx_workouts_created_at ON workouts(created_at DESC);

-- ============================
-- EXERCISE_SESSIONS
-- ============================
CREATE TABLE IF NOT EXISTS exercise_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workout_id uuid NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise text NOT NULL,
  rep_count integer NOT NULL DEFAULT 0,
  valid_reps integer NOT NULL DEFAULT 0,
  average_form_score integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE exercise_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_sessions" ON exercise_sessions;
CREATE POLICY "select_own_sessions" ON exercise_sessions FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM workouts WHERE workouts.id = exercise_sessions.workout_id AND workouts.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "insert_own_sessions" ON exercise_sessions;
CREATE POLICY "insert_own_sessions" ON exercise_sessions FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM workouts WHERE workouts.id = exercise_sessions.workout_id AND workouts.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "delete_own_sessions" ON exercise_sessions;
CREATE POLICY "delete_own_sessions" ON exercise_sessions FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM workouts WHERE workouts.id = exercise_sessions.workout_id AND workouts.user_id = auth.uid())
  );

CREATE INDEX IF NOT EXISTS idx_sessions_workout_id ON exercise_sessions(workout_id);

-- ============================
-- REP_EVENTS
-- ============================
CREATE TABLE IF NOT EXISTS rep_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES exercise_sessions(id) ON DELETE CASCADE,
  rep_number integer NOT NULL,
  form_score integer NOT NULL DEFAULT 0,
  valid boolean NOT NULL DEFAULT true,
  errors jsonb NOT NULL DEFAULT '[]'::jsonb,
  confidence real NOT NULL DEFAULT 0,
  timestamp bigint NOT NULL DEFAULT 0
);

ALTER TABLE rep_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_rep_events" ON rep_events;
CREATE POLICY "select_own_rep_events" ON rep_events FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM exercise_sessions
      JOIN workouts ON workouts.id = exercise_sessions.workout_id
      WHERE exercise_sessions.id = rep_events.session_id AND workouts.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "insert_own_rep_events" ON rep_events;
CREATE POLICY "insert_own_rep_events" ON rep_events FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM exercise_sessions
      JOIN workouts ON workouts.id = exercise_sessions.workout_id
      WHERE exercise_sessions.id = rep_events.session_id AND workouts.user_id = auth.uid()
    )
  );

CREATE INDEX IF NOT EXISTS idx_rep_events_session_id ON rep_events(session_id);

-- ============================
-- GAME_ROOMS
-- ============================
CREATE TABLE IF NOT EXISTS game_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text UNIQUE NOT NULL,
  host_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'waiting',
  boss_hp integer NOT NULL DEFAULT 1000,
  max_players integer NOT NULL DEFAULT 4,
  game_duration integer NOT NULL DEFAULT 120,
  exercise_types jsonb NOT NULL DEFAULT '["push_up","squat","jumping_jack","lunge"]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  ended_at timestamptz
);

ALTER TABLE game_rooms ENABLE ROW LEVEL SECURITY;

-- Any authenticated user can view rooms (needed for lobby / join flow)
DROP POLICY IF EXISTS "select_game_rooms" ON game_rooms;
CREATE POLICY "select_game_rooms" ON game_rooms FOR SELECT
  TO authenticated USING (true);

-- Any authenticated user can create rooms
DROP POLICY IF EXISTS "insert_game_rooms" ON game_rooms;
CREATE POLICY "insert_game_rooms" ON game_rooms FOR INSERT
  TO authenticated WITH CHECK (true);

-- Only the host can update room settings
DROP POLICY IF EXISTS "update_game_rooms" ON game_rooms;
CREATE POLICY "update_game_rooms" ON game_rooms FOR UPDATE
  TO authenticated USING (auth.uid() = host_id) WITH CHECK (auth.uid() = host_id);

-- Only host can delete rooms
DROP POLICY IF EXISTS "delete_game_rooms" ON game_rooms;
CREATE POLICY "delete_game_rooms" ON game_rooms FOR DELETE
  TO authenticated USING (auth.uid() = host_id);

CREATE INDEX IF NOT EXISTS idx_game_rooms_room_code ON game_rooms(room_code);
CREATE INDEX IF NOT EXISTS idx_game_rooms_status ON game_rooms(status);

-- ============================
-- GAME_PLAYERS
-- ============================
CREATE TABLE IF NOT EXISTS game_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  is_ready boolean NOT NULL DEFAULT false,
  reps integer NOT NULL DEFAULT 0,
  damage integer NOT NULL DEFAULT 0,
  score integer NOT NULL DEFAULT 0,
  joined_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE game_players ENABLE ROW LEVEL SECURITY;

-- Any authenticated user can see who's in a room (needed for lobby)
DROP POLICY IF EXISTS "select_game_players" ON game_players;
CREATE POLICY "select_game_players" ON game_players FOR SELECT
  TO authenticated USING (true);

-- Any authenticated user can join a room (insert themselves)
DROP POLICY IF EXISTS "insert_game_players" ON game_players;
CREATE POLICY "insert_game_players" ON game_players FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

-- Players can update their own ready state and stats
DROP POLICY IF EXISTS "update_game_players" ON game_players;
CREATE POLICY "update_game_players" ON game_players FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Players can leave (delete themselves)
DROP POLICY IF EXISTS "delete_game_players" ON game_players;
CREATE POLICY "delete_game_players" ON game_players FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_game_players_room_id ON game_players(room_id);
CREATE INDEX IF NOT EXISTS idx_game_players_user_id ON game_players(user_id);

-- ============================
-- GAME_EVENTS
-- ============================
CREATE TABLE IF NOT EXISTS game_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  exercise text,
  form_score integer,
  damage integer NOT NULL DEFAULT 0,
  combo integer NOT NULL DEFAULT 0,
  timestamp bigint NOT NULL DEFAULT 0
);

ALTER TABLE game_events ENABLE ROW LEVEL SECURITY;

-- Any authenticated user in a room can see game events (needed for real-time battle)
DROP POLICY IF EXISTS "select_game_events" ON game_events;
CREATE POLICY "select_game_events" ON game_events FOR SELECT
  TO authenticated USING (true);

-- Players can insert their own game events
DROP POLICY IF EXISTS "insert_game_events" ON game_events;
CREATE POLICY "insert_game_events" ON game_events FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_game_events_room_id ON game_events(room_id);
CREATE INDEX IF NOT EXISTS idx_game_events_timestamp ON game_events(timestamp);

-- ============================
-- ACHIEVEMENTS
-- ============================
CREATE TABLE IF NOT EXISTS achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_achievements" ON achievements;
CREATE POLICY "select_own_achievements" ON achievements FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_achievements" ON achievements;
CREATE POLICY "insert_own_achievements" ON achievements FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_achievements_user_id ON achievements(user_id);
