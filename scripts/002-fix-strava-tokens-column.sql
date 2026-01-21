-- Fix column name mismatch: rename athlete_id to strava_athlete_id
ALTER TABLE strava_tokens RENAME COLUMN athlete_id TO strava_athlete_id;

-- Also rename user_id column since we're using id as session id
ALTER TABLE strava_tokens DROP COLUMN IF EXISTS user_id;

-- Add unique constraint on strava_athlete_id if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'strava_tokens_strava_athlete_id_key'
    ) THEN
        ALTER TABLE strava_tokens ADD CONSTRAINT strava_tokens_strava_athlete_id_key UNIQUE (strava_athlete_id);
    END IF;
END $$;
