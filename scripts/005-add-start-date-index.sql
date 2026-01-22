-- Add index on start_date for faster sorting in saved_activities queries
CREATE INDEX IF NOT EXISTS idx_saved_activities_start_date ON saved_activities(strava_athlete_id, start_date DESC);
