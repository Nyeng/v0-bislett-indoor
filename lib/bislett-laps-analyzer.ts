// Bislett indoor track lap analyzer
// Analyzes Strava laps and calculates pace based on Bislett track distance (546.5m per lap)

export const ROUND_DISTANCE = 546.5 // meters per round at Bislett
export const WARMUP_THRESHOLD = 360 // 6 minutes in seconds - laps longer than this are considered warmup
export const PAUSE_SPEED_THRESHOLD = 1.67 // m/s - below this is considered a pause (>6:00 min/km)
export const SLOW_PACE_THRESHOLD = 2.5 // m/s - below this is considered cooldown/slow (~6:40 min/km)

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
}

export function isPauseLap(lap: StravaLap): boolean {
  return lap.average_speed < PAUSE_SPEED_THRESHOLD
}

export function isCooldownLap(lap: StravaLap, index: number, totalLaps: number): boolean {
  if (index !== totalLaps - 1) return false
  return lap.average_speed < SLOW_PACE_THRESHOLD && lap.average_speed >= PAUSE_SPEED_THRESHOLD
}

export function isWarmupLap(lap: StravaLap, index: number): boolean {
  return index === 0 && lap.moving_time > WARMUP_THRESHOLD
}

export function findBaselineRoundTime(workLaps: StravaLap[]): number {
  if (workLaps.length === 0) return 120 // fallback 2 min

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

export function estimateRounds(
  lap: StravaLap,
  baseRoundTime: number,
): { rounds: number; confidence: "high" | "medium" | "low" } {
  const timeRatio = lap.moving_time / baseRoundTime
  const roundedRounds = Math.max(1, Math.round(timeRatio))

  // GPS as secondary validation
  const gpsRounds = Math.round(lap.distance / ROUND_DISTANCE)

  const deviation = Math.abs(timeRatio - roundedRounds)

  // High confidence if time-based and GPS agree AND deviation is small
  if (roundedRounds === gpsRounds && deviation < 0.2) {
    return { rounds: roundedRounds, confidence: "high" }
  }

  // Otherwise base confidence on time deviation alone
  if (deviation < 0.15) {
    return { rounds: roundedRounds, confidence: "high" }
  }

  if (deviation < 0.3) {
    return { rounds: roundedRounds, confidence: "medium" }
  }

  return { rounds: roundedRounds, confidence: "low" }
}

export function getWorkLapsForBaseline(laps: StravaLap[]): StravaLap[] {
  const firstLap = laps[0]
  const hasWarmup = firstLap && firstLap.moving_time > WARMUP_THRESHOLD

  return laps
    .map((lap, i) => ({ lap, index: i }))
    .filter(({ lap, index }) => {
      if (hasWarmup && index === 0) return false // Skip warmup
      if (isPauseLap(lap)) return false // Skip pauses
      if (isCooldownLap(lap, index, laps.length)) return false // Skip cooldown
      return true
    })
    .map(({ lap }) => lap)
}

export function analyzeLaps(laps: StravaLap[]): AnalyzedLap[] {
  const workLapsForBaseline = getWorkLapsForBaseline(laps)
  const baseRoundTime = findBaselineRoundTime(workLapsForBaseline)

  const analyzed: AnalyzedLap[] = []

  for (let i = 0; i < laps.length; i++) {
    const lap = laps[i]

    // Check for warmup (first lap > 6 min)
    if (isWarmupLap(lap, i)) {
      const gpsDistance = lap.original_distance || lap.distance
      const pacePerKm = lap.moving_time / (gpsDistance / 1000)
      const speedKmh = (gpsDistance / lap.moving_time) * 3.6

      analyzed.push({
        original: lap,
        isWarmup: true,
        isPause: false,
        isCooldown: false,
        estimatedRounds: 0,
        pacePerKm,
        speedKmh,
        bislett_distance: 0,
        note: "Oppvarming",
        avgHeartRate: lap.average_heartrate,
        maxHeartRate: lap.max_heartrate,
      })
      continue
    }

    // Check for pause (very slow speed)
    if (isPauseLap(lap)) {
      analyzed.push({
        original: lap,
        isWarmup: false,
        isPause: true,
        isCooldown: false,
        estimatedRounds: 0,
        pacePerKm: 0,
        speedKmh: 0,
        bislett_distance: 0,
        note: "Pause",
        avgHeartRate: lap.average_heartrate,
        maxHeartRate: lap.max_heartrate,
      })
      continue
    }

    // Check for cooldown (last lap, moderately slow)
    if (isCooldownLap(lap, i, laps.length)) {
      const gpsDistance = lap.original_distance || lap.distance
      const pacePerKm = lap.moving_time / (gpsDistance / 1000)
      const speedKmh = (gpsDistance / lap.moving_time) * 3.6

      analyzed.push({
        original: lap,
        isWarmup: false,
        isPause: false,
        isCooldown: true,
        estimatedRounds: 0,
        pacePerKm,
        speedKmh,
        bislett_distance: 0,
        note: "Nedjogg",
        avgHeartRate: lap.average_heartrate,
        maxHeartRate: lap.max_heartrate,
      })
      continue
    }

    // Work lap - estimate rounds and calculate pace
    const { rounds: estimatedRounds, confidence } = estimateRounds(lap, baseRoundTime)

    const bislettDistance = estimatedRounds * ROUND_DISTANCE
    const pacePerKm = lap.moving_time / (bislettDistance / 1000)
    const speedKmh = (bislettDistance / lap.moving_time) * 3.6

    let note: string | undefined
    if (estimatedRounds > 1) {
      if (confidence === "low") {
        note = `~${estimatedRounds} runder (usikkert)`
      } else if (confidence === "medium") {
        note = `~${estimatedRounds} runder (estimert)`
      } else {
        note = `${estimatedRounds} runder`
      }
    }

    analyzed.push({
      original: lap,
      isWarmup: false,
      isPause: false,
      isCooldown: false,
      estimatedRounds,
      pacePerKm,
      speedKmh,
      bislett_distance: bislettDistance,
      note,
      confidence,
      avgHeartRate: lap.average_heartrate,
      maxHeartRate: lap.max_heartrate,
    })
  }

  return analyzed
}
