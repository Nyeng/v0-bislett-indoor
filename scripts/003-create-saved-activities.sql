-- Create saved_activities table for storing reference workouts
-- Uses strava_athlete_id as user identifier (no foreign key to allow flexibility)

CREATE TABLE IF NOT EXISTS saved_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strava_athlete_id BIGINT NOT NULL,
  strava_activity_id BIGINT NOT NULL,
  
  -- Activity metadata from Strava
  name TEXT,
  sport_type TEXT,
  start_date TIMESTAMPTZ,
  elapsed_time INTEGER,
  moving_time INTEGER,
  distance_total REAL,
  
  -- Category and labels for comparison
  category TEXT NOT NULL,
  labels TEXT[] DEFAULT '{}',
  
  -- Streams data as JSONB (time[], heartrate[], etc.)
  streams JSONB,
  
  -- Laps data as JSONB
  laps JSONB,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Ensure same user cannot save same Strava activity twice
  CONSTRAINT unique_athlete_activity UNIQUE (strava_athlete_id, strava_activity_id)
);

-- Index for faster lookups by athlete
CREATE INDEX IF NOT EXISTS idx_saved_activities_athlete ON saved_activities(strava_athlete_id);

-- Index for category filtering
CREATE INDEX IF NOT EXISTS idx_saved_activities_category ON saved_activities(strava_athlete_id, category);
