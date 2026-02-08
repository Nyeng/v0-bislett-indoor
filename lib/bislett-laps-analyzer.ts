/**
 * Bislett Indoor Track Lap Analyzer
 * 
 * Analyzes Strava laps and calculates pace based on Bislett track distance (546.5m per round).
 * 
 * Features:
 * - Automatic warmup detection (first lap > 6 min)
 * - Pause detection (speed < 1.67 m/s = slower than 6:00 min/km)
 * - Cooldown detection (last lap with moderate speed)
 * - Smart round estimation using time-based analysis with GPS validation
 * - Handles "forgotten laps" where multiple rounds are recorded as one lap
 */

// Configuration constants
export const CONFIG = {
  /** Meters per round at Bislett indoor track */
  ROUND_DISTANCE: 546.5,
  /** Seconds - laps longer than this are considered warmup */
  WARMUP_THRESHOLD: 360,
  /** m/s - below this is considered a pause (>6:00 min/km) */
  PAUSE_SPEED_THRESHOLD: 1.67,
  /** m/s - below this is considered cooldown/slow (~6:40 min/km) */
  SLOW_PACE_THRESHOLD: 2.5,
  /** Fallback baseline round time if no work laps found */
  DEFAULT_BASELINE_TIME: 120,
  /** Confidence thresholds for round estimation */
  CONFIDENCE: {
    HIGH_DEVIATION: 0.15,
    MEDIUM_DEVIATION: 0.3,
  },
} as const

// Backwards compatibility exports
export const ROUND_DISTANCE = CONFIG.ROUND_DISTANCE
export const WARMUP_THRESHOLD = CONFIG.WARMUP_THRESHOLD
export const PAUSE_SPEED_THRESHOLD = CONFIG.PAUSE_SPEED_THRESHOLD
export const SLOW_PACE_THRESHOLD = CONFIG.SLOW_PACE_THRESHOLD

export type StravaLap = {
  id: number
  name: string
  elapsed_time: number
  moving_time: number
  distance: number
  average_speed: number
  lap_index: number
  original_distance?: number
  average_heartrate?: number
  max_heartrate?: number
  start_index: number
  end_index: number
}

export type AnalyzedLap = {
  original: StravaLap
  isWarmup: boolean
  isPause: boolean
  isCooldown: boolean
  estimatedRounds: number
  pacePerKm: number
  speedKmh: number
  bislett_distance: number
  note?: string
  confidence?: "high" | "medium" | "low"
  avgHeartRate?: number
  maxHeartRate?: number
  /** User override: pace in seconds per km (e.g. 205 = 3:25/km) */
  overridePacePerKm?: number
}

/**
 * Apply pace overrides to analyzed laps by work-lap index.
 * Used when saving so overrides are persisted; testable in isolation.
 */
export function applyPaceOverrides(
  laps: AnalyzedLap[],
  overrides: Record<number, number>,
): AnalyzedLap[] {
  let workIdx = 0
  return laps.map((lap) => {
    if (!lap.isWarmup && !lap.isPause && !lap.isCooldown) {
      const override = overrides[workIdx]
      workIdx++
      if (override !== undefined && override > 0) {
        return { ...lap, overridePacePerKm: override }
      }
    }
    return lap
  })
}

/**
 * Detects if a lap is a pause based on context of the entire workout.
 * Uses multiple signals: speed, distance-to-time ratio, and comparison to workout average.
 */
export function isPauseLap(lap: StravaLap, workoutContext?: { avgWorkSpeed: number }): boolean {
  // Very slow speed is always a pause (< 1.67 m/s = slower than 6:00/km)
  if (lap.average_speed < PAUSE_SPEED_THRESHOLD) {
    return true
  }
  
  // If we have workout context, use relative comparison
  if (workoutContext && workoutContext.avgWorkSpeed > 0) {
    // If speed is less than 50% of avg work speed, likely a pause
    if (lap.average_speed < workoutContext.avgWorkSpeed * 0.5) {
      return true
    }
  }
  
  // Check distance-to-time ratio for short laps
  // A real work lap of 15s at 4.5 m/s should cover ~67m
  // A pause of 15s typically covers < 30m
  if (lap.moving_time <= 20) {
    const expectedMinDistance = lap.moving_time * 3.0 // At least 3 m/s for work
    if (lap.distance < expectedMinDistance * 0.5) {
      return true
    }
  }
  
  return false
}

/**
 * Calculates average speed of work laps in the workout for context
 */
export function calculateWorkoutContext(laps: StravaLap[]): { avgWorkSpeed: number } {
  // First pass: identify likely work laps using basic criteria
  const likelyWorkLaps = laps.filter((lap, index) => {
    // Skip first lap if it's long (warmup)
    if (index === 0 && lap.moving_time > WARMUP_THRESHOLD) return false
    // Skip very slow laps
    if (lap.average_speed < PAUSE_SPEED_THRESHOLD) return false
    // Skip very short laps with low distance (likely pauses)
    if (lap.moving_time <= 20 && lap.distance < 40) return false
    return true
  })
  
  if (likelyWorkLaps.length === 0) {
    return { avgWorkSpeed: 4.0 } // Default ~4:10/km pace
  }
  
  const avgSpeed = likelyWorkLaps.reduce((sum, lap) => sum + lap.average_speed, 0) / likelyWorkLaps.length
  return { avgWorkSpeed: avgSpeed }
}

export function isCooldownLap(
  lap: StravaLap,
  index: number,
  totalLaps: number,
  allLaps?: StravaLap[],
): boolean {
  // Must be the last lap
  if (index !== totalLaps - 1) return false

  // If we have context about all laps, check if this is an interval session
  if (allLaps && allLaps.length > 3) {
    // Count work intervals (non-warmup, non-pause laps before this one)
    const previousLaps = allLaps.slice(0, index)
    const hasWarmup = previousLaps.length > 0 && previousLaps[0].moving_time > WARMUP_THRESHOLD
    const workLaps = previousLaps.filter((l, i) => {
      if (hasWarmup && i === 0) return false
      if (l.average_speed < PAUSE_SPEED_THRESHOLD) return false
      return true
    })

    // If we have 2+ work intervals, this is an interval session - last lap is cooldown
    if (workLaps.length >= 2) {
      // Last lap is cooldown if it's slower than the average work pace
      const avgWorkSpeed = workLaps.reduce((sum, l) => sum + l.average_speed, 0) / workLaps.length
      // Cooldown should be at least 20% slower than work pace, or below slow threshold
      if (lap.average_speed < avgWorkSpeed * 0.8 || lap.average_speed < SLOW_PACE_THRESHOLD) {
        return true
      }
      // Even if faster, if it's the last lap in an interval session and not a pause, it's cooldown
      if (lap.average_speed >= PAUSE_SPEED_THRESHOLD) {
        return true
      }
    }
  }

  // Fallback: traditional cooldown detection (moderately slow pace)
  return lap.average_speed < SLOW_PACE_THRESHOLD && lap.average_speed >= PAUSE_SPEED_THRESHOLD
}

export function isWarmupLap(lap: StravaLap, index: number): boolean {
  return index === 0 && lap.moving_time > WARMUP_THRESHOLD
}

/**
 * Finds the baseline time for a single round by analyzing work lap times.
 * Uses Q1 (25th percentile) to identify typical single-round times,
 * which helps exclude "forgotten laps" (2+ rounds recorded as one).
 */
export function findBaselineRoundTime(workLaps: StravaLap[]): number {
  if (workLaps.length === 0) return CONFIG.DEFAULT_BASELINE_TIME

  const times = workLaps.map((l) => l.moving_time).sort((a, b) => a - b)

  // Use Q1 (25th percentile) to find typical single-round time
  const q1Index = Math.floor(times.length * 0.25)
  const q1Time = times[q1Index] || times[0]

  // Filter to find laps within 30% of Q1 (likely single rounds)
  const singleRoundCandidates = times.filter((t) => t <= q1Time * 1.3)

  if (singleRoundCandidates.length > 0) {
    // Use median of single-round candidates
    const midIndex = Math.floor(singleRoundCandidates.length / 2)
    return singleRoundCandidates[midIndex]
  }

  return q1Time
}

export type RoundEstimate = {
  rounds: number
  confidence: "high" | "medium" | "low"
}

/**
 * Estimates the number of rounds in a lap based on time and GPS validation.
 * Time-based estimation is primary, GPS is used for secondary validation.
 */
export function estimateRounds(lap: StravaLap, baseRoundTime: number): RoundEstimate {
  const timeRatio = lap.moving_time / baseRoundTime
  const roundedRounds = Math.max(1, Math.round(timeRatio))

  // GPS as secondary validation
  const gpsRounds = Math.round(lap.distance / CONFIG.ROUND_DISTANCE)
  const deviation = Math.abs(timeRatio - roundedRounds)

  // High confidence if time-based and GPS agree AND deviation is small
  if (roundedRounds === gpsRounds && deviation < 0.2) {
    return { rounds: roundedRounds, confidence: "high" }
  }

  // Otherwise base confidence on time deviation alone
  if (deviation < CONFIG.CONFIDENCE.HIGH_DEVIATION) {
    return { rounds: roundedRounds, confidence: "high" }
  }

  if (deviation < CONFIG.CONFIDENCE.MEDIUM_DEVIATION) {
    return { rounds: roundedRounds, confidence: "medium" }
  }

  return { rounds: roundedRounds, confidence: "low" }
}

export function getWorkLapsForBaseline(laps: StravaLap[], workoutContext?: { avgWorkSpeed: number }): StravaLap[] {
  const firstLap = laps[0]
  const hasWarmup = laps.length >= 3 && firstLap && firstLap.moving_time > WARMUP_THRESHOLD
  const ctx = workoutContext || calculateWorkoutContext(laps)

  return laps
    .map((lap, i) => ({ lap, index: i }))
    .filter(({ lap, index }) => {
      if (hasWarmup && index === 0) return false // Skip warmup
      if (isPauseLap(lap, ctx)) return false // Skip pauses
      if (isCooldownLap(lap, index, laps.length, laps)) return false // Skip cooldown
      return true
    })
    .map(({ lap }) => lap)
}

/** Helper to calculate pace and speed from GPS distance */
function calculateGpsPaceAndSpeed(lap: StravaLap): { pacePerKm: number; speedKmh: number } {
  const gpsDistance = lap.original_distance || lap.distance
  const pacePerKm = lap.moving_time / (gpsDistance / 1000)
  const speedKmh = (gpsDistance / lap.moving_time) * 3.6
  return { pacePerKm, speedKmh }
}

/** Helper to calculate pace and speed from Bislett distance */
function calculateBislettPaceAndSpeed(
  movingTime: number,
  bislettDistance: number,
): { pacePerKm: number; speedKmh: number } {
  const pacePerKm = movingTime / (bislettDistance / 1000)
  const speedKmh = bislettDistance / 1000 / (movingTime / 3600)
  return { pacePerKm, speedKmh }
}

/** Creates an analyzed lap with common fields */
function createAnalyzedLap(
  lap: StravaLap,
  overrides: Partial<AnalyzedLap>,
): AnalyzedLap {
  return {
    original: lap,
    isWarmup: false,
    isPause: false,
    isCooldown: false,
    estimatedRounds: 0,
    pacePerKm: 0,
    speedKmh: 0,
    bislett_distance: 0,
    avgHeartRate: lap.average_heartrate,
    maxHeartRate: lap.max_heartrate,
    ...overrides,
  }
}

/**
 * Main analysis function - takes raw Strava laps and returns analyzed laps
 * with warmup/pause/cooldown detection and round estimation.
 */
export function analyzeLaps(laps: StravaLap[]): AnalyzedLap[] {
  if (laps.length === 0) return []

  // Calculate workout context for smarter pause detection
  const workoutContext = calculateWorkoutContext(laps)
  const workLapsForBaseline = getWorkLapsForBaseline(laps, workoutContext)
  const baseRoundTime = findBaselineRoundTime(workLapsForBaseline)

  const canHaveWarmupOrCooldown = laps.length >= 3

  return laps.map((lap, index) => {
    // Check for warmup (first lap > 6 min) — only when we have at least 3 laps
    if (canHaveWarmupOrCooldown && isWarmupLap(lap, index)) {
      const { pacePerKm, speedKmh } = calculateGpsPaceAndSpeed(lap)
      return createAnalyzedLap(lap, {
        isWarmup: true,
        pacePerKm,
        speedKmh,
        note: "Oppvarming",
      })
    }

    // Check for pause using workout context
    if (isPauseLap(lap, workoutContext)) {
      return createAnalyzedLap(lap, {
        isPause: true,
        note: "Pause",
      })
    }

    // Check for cooldown (last lap, moderately slow, or last lap in interval session) — only when we have at least 3 laps
    if (canHaveWarmupOrCooldown && isCooldownLap(lap, index, laps.length, laps)) {
      const { pacePerKm, speedKmh } = calculateGpsPaceAndSpeed(lap)
      return createAnalyzedLap(lap, {
        isCooldown: true,
        pacePerKm,
        speedKmh,
        note: "Nedjogg",
      })
    }

    // Work lap - estimate rounds and calculate pace
    const { rounds: estimatedRounds, confidence } = estimateRounds(lap, baseRoundTime)
    const bislettDistance = estimatedRounds * CONFIG.ROUND_DISTANCE
    const { pacePerKm, speedKmh } = calculateBislettPaceAndSpeed(lap.moving_time, bislettDistance)

    let note: string | undefined
    if (estimatedRounds > 1) {
      note =
        confidence === "low"
          ? `~${estimatedRounds} laps (uncertain)`
          : confidence === "medium"
            ? `~${estimatedRounds} laps (estimated)`
            : `${estimatedRounds} laps`
    }

    return createAnalyzedLap(lap, {
      estimatedRounds,
      pacePerKm,
      speedKmh,
      bislett_distance: bislettDistance,
      note,
      confidence,
    })
  })
}
