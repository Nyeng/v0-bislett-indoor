import type { AnalyzedLap } from "./bislett-laps-analyzer"

/** Strava activity from API */
export type StravaActivity = {
  id: number
  name: string
  type: string
  sport_type: string
  distance: number
  moving_time: number
  elapsed_time: number
  start_date_local: string
  location_city?: string
  average_speed: number
  description?: string
  private_note?: string
}

export type LapGroup = {
  laps: AnalyzedLap[]
  totalTime: number
  totalDistance: number
  totalRounds: number
  avgPacePerKm: number
  avgSpeedKmh: number
  avgHeartRate?: number
  maxHeartRate?: number
}

export type HeartRateStream = {
  heartrate: (number | null)[] | null
  time: number[] | null
}

export type ImportedLapsData = {
  activityName: string
  warmup?: { time: number; distance: number }
  laps: Array<{
    name: string
    time: number
    distance: number
    estimatedRounds: number
    pacePerKm: number
    speedKmh: number
    isEstimated: boolean
    avgHeartRate?: number
    maxHeartRate?: number
  }>
}

export function isLapGroup(item: AnalyzedLap | LapGroup): item is LapGroup {
  return "laps" in item && Array.isArray(item.laps)
}
