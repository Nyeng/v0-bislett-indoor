import type { AnalyzedLap } from "./bislett-laps-analyzer"
import type { LapGroup, HeartRateStream } from "./strava-types"
import { isLapGroup } from "./strava-types"

// Cache configuration
export const ACTIVITIES_CACHE_KEY = "bislett_strava_activities"
export const ACTIVITIES_CACHE_TIMESTAMP_KEY = "bislett_strava_activities_timestamp"
export const CACHE_DURATION_MS = 5 * 60 * 1000 // 5 minutes

/** Groups consecutive work laps (non-warmup, non-pause, non-cooldown) */
export function groupConsecutiveWorkLaps(laps: AnalyzedLap[]): (AnalyzedLap | LapGroup)[] {
  const result: (AnalyzedLap | LapGroup)[] = []
  let currentGroup: AnalyzedLap[] = []

  const flushGroup = () => {
    if (currentGroup.length === 0) return
    
    if (currentGroup.length > 1) {
      result.push(createLapGroup(currentGroup))
    } else {
      result.push(currentGroup[0])
    }
    currentGroup = []
  }

  for (const lap of laps) {
    const isWorkLap = !lap.isWarmup && !lap.isPause && !lap.isCooldown

    if (isWorkLap) {
      currentGroup.push(lap)
    } else {
      flushGroup()
      result.push(lap)
    }
  }

  flushGroup()
  return result
}

function createLapGroup(laps: AnalyzedLap[]): LapGroup {
  const totalTime = laps.reduce((sum, l) => sum + l.original.moving_time, 0)
  const totalDistance = laps.reduce((sum, l) => sum + l.bislett_distance, 0)
  const totalRounds = laps.reduce((sum, l) => sum + l.estimatedRounds, 0)
  const avgPacePerKm = totalTime / (totalDistance / 1000)
  const avgSpeedKmh = totalDistance / 1000 / (totalTime / 3600)
  
  const lapsWithHR = laps.filter((l) => l.avgHeartRate)
  const avgHeartRate = lapsWithHR.length > 0
    ? Math.round(lapsWithHR.reduce((sum, l) => sum + (l.avgHeartRate || 0), 0) / lapsWithHR.length)
    : undefined
  const maxHeartRate = lapsWithHR.length > 0 
    ? Math.max(...lapsWithHR.map((l) => l.maxHeartRate || 0)) 
    : undefined

  return {
    laps,
    totalTime,
    totalDistance,
    totalRounds,
    avgPacePerKm,
    avgSpeedKmh,
    avgHeartRate,
    maxHeartRate,
  }
}

/** Extracts HR data for a specific lap using start/end indices */
export function getHRDataForLap(
  lap: AnalyzedLap,
  stream: HeartRateStream | undefined,
): number[] {
  if (!stream?.heartrate) return []
  const startIndex = lap.original?.start_index ?? 0
  const endIndex = lap.original?.end_index ?? 0
  return stream.heartrate.slice(startIndex, endIndex + 1).filter((hr) => hr !== null) as number[]
}

/** Gets min/max HR range from a list of laps or raw heartrate array */
export function getHRRange(
  lapsOrHeartrate: (AnalyzedLap | LapGroup)[] | number[] | null | undefined
): { minHR: number; maxHR: number } {
  let minHR = Number.POSITIVE_INFINITY
  let maxHR = 0

  // Handle raw heartrate array
  if (!lapsOrHeartrate || lapsOrHeartrate.length === 0) {
    return { minHR: 100, maxHR: 200 }
  }

  // Check if it's a raw heartrate array (array of numbers)
  if (typeof lapsOrHeartrate[0] === "number") {
    const hrArray = lapsOrHeartrate as number[]
    minHR = Math.min(...hrArray.filter(hr => hr > 0))
    maxHR = Math.max(...hrArray)
  } else {
    // It's an array of laps
    const laps = lapsOrHeartrate as (AnalyzedLap | LapGroup)[]
    
    const processLap = (lap: AnalyzedLap) => {
      if (lap.avgHeartRate) {
        minHR = Math.min(minHR, lap.avgHeartRate)
        maxHR = Math.max(maxHR, lap.avgHeartRate)
      }
      if (lap.maxHeartRate) {
        maxHR = Math.max(maxHR, lap.maxHeartRate)
      }
    }

    for (const item of laps) {
      if (isLapGroup(item)) {
        item.laps.forEach(processLap)
      } else {
        processLap(item)
      }
    }
  }

  if (minHR === Number.POSITIVE_INFINITY) minHR = 100
  if (maxHR === 0) maxHR = 200
  minHR = Math.max(60, minHR - 10)

  return { minHR, maxHR }
}

// Formatting utilities
export const formatDate = (dateString: string) => {
  const date = new Date(dateString)
  return date.toLocaleDateString("nb-NO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export const formatTime = (seconds: number) => {
  const hours = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  
  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

export const formatPace = (secondsPerKm: number) => {
  const mins = Math.floor(secondsPerKm / 60)
  const secs = Math.round(secondsPerKm % 60)
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

export const formatDistance = (meters: number) => {
  return (meters / 1000).toFixed(2)
}

// Cache utilities
export function loadActivitiesFromCache(): { id: number; name: string }[] | null {
  try {
    const cached = localStorage.getItem(ACTIVITIES_CACHE_KEY)
    const timestamp = localStorage.getItem(ACTIVITIES_CACHE_TIMESTAMP_KEY)

    if (cached && timestamp) {
      const age = Date.now() - Number.parseInt(timestamp)
      if (age < CACHE_DURATION_MS) {
        return JSON.parse(cached)
      }
    }
  } catch {
    // Ignore cache errors
  }
  return null
}

export function saveActivitiesToCache(activities: unknown[]) {
  try {
    localStorage.setItem(ACTIVITIES_CACHE_KEY, JSON.stringify(activities))
    localStorage.setItem(ACTIVITIES_CACHE_TIMESTAMP_KEY, Date.now().toString())
  } catch {
    // Ignore cache errors
  }
}

export function clearActivitiesCache() {
  localStorage.removeItem(ACTIVITIES_CACHE_KEY)
  localStorage.removeItem(ACTIVITIES_CACHE_TIMESTAMP_KEY)
}

/** Extract activity ID from Strava URL or raw ID string */
export function parseActivityId(input: string): number | null {
  const trimmed = input.trim()
  
  // Try to extract from URL
  const urlMatch = trimmed.match(/strava\.com\/activities\/(\d+)/)
  if (urlMatch) {
    return Number.parseInt(urlMatch[1], 10)
  }
  
  // Try as raw number
  const numericId = Number.parseInt(trimmed, 10)
  if (!Number.isNaN(numericId) && numericId > 0) {
    return numericId
  }
  
  return null
}
