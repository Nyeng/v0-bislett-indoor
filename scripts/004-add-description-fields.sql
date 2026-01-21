-- Add description and private_note fields to saved_activities

ALTER TABLE saved_activities 
ADD COLUMN IF NOT EXISTS description TEXT,
ADD COLUMN IF NOT EXISTS private_note TEXT;
