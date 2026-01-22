import { neon } from "@neondatabase/serverless"

const sql = neon(process.env.DATABASE_URL!)

export type SavedActivity = {
  id: string
  strava_athlete_id: number
  strava_activity_id: number
  name: string | null
  sport_type: string | null
  start_date: string
  elapsed_time: number | null
  moving_time: number | null
  distance_total: number | null
  category: string
  labels: string[]
  streams: { heartrate?: number[]; time?: number[] } | null
  laps: unknown[] | null
  description: string | null
  private_note: string | null
  created_at: string
  updated_at: string
}

/**
 * Get saved activities with full data (including streams and laps)
 */
export async function getSavedActivities(athleteId: number): Promise<SavedActivity[]> {
  const result = await sql`
    SELECT * FROM saved_activities
    WHERE strava_athlete_id = ${athleteId}
    ORDER BY start_date DESC
  `
  return result as SavedActivity[]
}

/**
 * Get lightweight saved activities (without heavy JSONB fields)
 * Use this for list views to improve performance
 * Limits to 100 most recent activities to prevent slow queries
 */
export async function getSavedActivitiesLightweight(athleteId: number, limit = 100): Promise<Omit<SavedActivity, 'streams' | 'laps'>[]> {
  const result = await sql`
    SELECT 
      id, strava_athlete_id, strava_activity_id, name, sport_type, start_date,
      elapsed_time, moving_time, distance_total, category, labels,
      description, private_note, created_at, updated_at
    FROM saved_activities
    WHERE strava_athlete_id = ${athleteId}
    ORDER BY start_date DESC
    LIMIT ${limit}
  `
  return result as Omit<SavedActivity, 'streams' | 'laps'>[]
}

export async function getSavedActivityById(id: string): Promise<SavedActivity | null> {
  const result = await sql`
    SELECT * FROM saved_activities WHERE id = ${id}
  `
  return (result[0] as SavedActivity) || null
}

export async function saveActivity(data: {
  strava_athlete_id: number
  strava_activity_id: number
  name: string | null
  sport_type: string | null
  start_date: string
  elapsed_time: number | null
  moving_time: number | null
  distance_total: number | null
  category: string
  labels: string[]
  streams: { heartrate?: number[]; time?: number[] } | null
  laps: unknown[] | null
  description: string | null
  private_note: string | null
}): Promise<SavedActivity> {
  // Convert labels array to PostgreSQL array format
  const labelsArray = data.labels && data.labels.length > 0 
    ? data.labels 
    : []
  
  const result = await sql`
    INSERT INTO saved_activities (
      strava_athlete_id, strava_activity_id, name, sport_type, start_date,
      elapsed_time, moving_time, distance_total, category, labels, streams, laps,
      description, private_note
    ) VALUES (
      ${data.strava_athlete_id}, ${data.strava_activity_id}, ${data.name},
      ${data.sport_type}, ${data.start_date}, ${data.elapsed_time},
      ${data.moving_time}, ${data.distance_total}, ${data.category},
      ${labelsArray}, ${JSON.stringify(data.streams)}, ${JSON.stringify(data.laps)},
      ${data.description}, ${data.private_note}
    )
    ON CONFLICT (strava_athlete_id, strava_activity_id)
    DO UPDATE SET
      category = ${data.category},
      labels = ${labelsArray},
      streams = ${JSON.stringify(data.streams)},
      laps = ${JSON.stringify(data.laps)},
      description = ${data.description},
      private_note = ${data.private_note},
      updated_at = NOW()
    RETURNING *
  `
  return result[0] as SavedActivity
}

export async function deleteSavedActivity(id: string, athleteId: number): Promise<boolean> {
  const result = await sql`
    DELETE FROM saved_activities
    WHERE id = ${id} AND strava_athlete_id = ${athleteId}
    RETURNING id
  `
  return result.length > 0
}

export async function getCategories(athleteId: number): Promise<string[]> {
  const result = await sql`
    SELECT DISTINCT category FROM saved_activities
    WHERE strava_athlete_id = ${athleteId}
    ORDER BY category
  `
  return result.map((r) => r.category as string)
}

export async function getLabels(athleteId: number): Promise<string[]> {
  const result = await sql`
    SELECT DISTINCT unnest(labels) as label FROM saved_activities
    WHERE strava_athlete_id = ${athleteId}
    ORDER BY label
  `
  return result.map((r) => r.label as string)
}

/**
 * Get only metadata (categories and labels) without activities
 * Useful for fast initial loads
 */
export async function getMetadataOnly(athleteId: number): Promise<{ categories: string[]; labels: string[] }> {
  const [categories, labels] = await Promise.all([
    getCategories(athleteId),
    getLabels(athleteId),
  ])
  return { categories, labels }
}
