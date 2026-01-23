-- Add additional indexes for faster lookups

-- Index for sorting by date (most common query pattern)
CREATE INDEX IF NOT EXISTS idx_saved_activities_start_date 
ON saved_activities(strava_athlete_id, start_date DESC);

-- Index for strava_activity_id lookups (checking if activity already saved)
CREATE INDEX IF NOT EXISTS idx_saved_activities_strava_id 
ON saved_activities(strava_activity_id);

-- GIN index for labels array searching
CREATE INDEX IF NOT EXISTS idx_saved_activities_labels 
ON saved_activities USING GIN(labels);

-- Index for updated_at (useful for sync operations)
CREATE INDEX IF NOT EXISTS idx_saved_activities_updated 
ON saved_activities(strava_athlete_id, updated_at DESC);

-- Index on strava_tokens expires_at for token refresh queries
CREATE INDEX IF NOT EXISTS idx_strava_tokens_expires 
ON strava_tokens(expires_at);
