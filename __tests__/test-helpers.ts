/**
 * Test helpers for loading and converting Strava test data
 * Makes it easy to use real Strava workouts in unit tests
 */

import { readFileSync } from "fs"
import { join } from "path"
import type { StravaLap } from "@/lib/bislett-laps-analyzer"
import type { HeartRateStream } from "@/lib/strava-types"

/**
 * Raw Strava API lap format (from JSON files)
 */
export type RawStravaLap = {
  id: number
  name: string
  elapsed_time: number
  moving_time: number
  distance: number
  average_speed: number
  lap_index: number
  start_index: number
  end_index: number
  average_heartrate?: number
  max_heartrate?: number
  original_distance?: number
}

/**
 * Converts raw Strava API lap format to StravaLap type
 */
export function convertRawLapToStravaLap(rawLap: RawStravaLap): StravaLap {
  return {
    id: rawLap.id,
    name: rawLap.name,
    elapsed_time: rawLap.elapsed_time,
    moving_time: rawLap.moving_time,
    distance: rawLap.distance,
    average_speed: rawLap.average_speed,
    lap_index: rawLap.lap_index,
    start_index: rawLap.start_index,
    end_index: rawLap.end_index,
    average_heartrate: rawLap.average_heartrate,
    max_heartrate: rawLap.max_heartrate,
    original_distance: rawLap.original_distance || rawLap.distance,
  }
}

/**
 * Loads laps from a JSON test data file
 */
export function loadLapsFromTestData(relativePath: string): StravaLap[] {
  const testDataDir = join(__dirname, "testdata")
  const filePath = join(testDataDir, relativePath)
  const fileContent = readFileSync(filePath, "utf-8")
  const rawLaps: RawStravaLap[] = JSON.parse(fileContent)
  return rawLaps.map(convertRawLapToStravaLap)
}

/**
 * Loads heartrate stream from a JSON test data file
 */
export function loadStreamsFromTestData(relativePath: string): HeartRateStream {
  const testDataDir = join(__dirname, "testdata")
  const filePath = join(testDataDir, relativePath)
  const fileContent = readFileSync(filePath, "utf-8")
  const streamData = JSON.parse(fileContent)
  return {
    heartrate: streamData.heartrate || null,
    time: streamData.time || null,
  }
}

/**
 * Loads saved-activities API response from a JSON test data file.
 * Normalizes strava_athlete_id to number. Returns { activities, categories, labels }.
 */
export function loadSavedActivitiesFromTestData(relativePath: string): {
  activities: Array<Record<string, unknown> & { strava_athlete_id?: number | string }>
  categories: string[]
  labels: string[]
} {
  const testDataDir = join(__dirname, "testdata")
  const filePath = join(testDataDir, relativePath)
  const fileContent = readFileSync(filePath, "utf-8")
  const data = JSON.parse(fileContent)
  const activities = (data.activities || []).map((a: Record<string, unknown> & { strava_athlete_id?: number | string }) => ({
    ...a,
    strava_athlete_id: typeof a.strava_athlete_id === "string" ? Number(a.strava_athlete_id) : a.strava_athlete_id,
  }))
  return {
    activities,
    categories: data.categories || [],
    labels: data.labels || [],
  }
}

/**
 * Helper to format time in mm:ss
 */
export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}
