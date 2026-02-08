/**
 * Compare workouts: metric registry and comparison series builder.
 * Used to plot pace (and later heart rate etc.) per lap across multiple saved activities.
 */

import type { AnalyzedLap } from "./bislett-laps-analyzer"

/** Minimal saved activity shape for comparison (laps are work + warmup/pause/cooldown). */
export type SavedActivityForCompare = {
  id: string
  name: string | null
  start_date: string
  laps: AnalyzedLap[] | null
}

export type ComparisonMetric = {
  id: string
  label: string
  unit: string
  getValue: (lap: AnalyzedLap) => number | null
}

/** Sane running pace range (sec/km): 2:00/km – 10:00/km */
const MIN_PACE_SEC_KM = 120
const MAX_PACE_SEC_KM = 600

/** Pace per km in seconds. Uses override; else GPS-based pace when lap has valid distance (fixes time-based intervals where Bislett round estimate is wrong); else analyzer pace. */
function getPaceValue(lap: AnalyzedLap): number | null {
  if (lap.overridePacePerKm != null && lap.overridePacePerKm > 0) {
    return lap.overridePacePerKm
  }
  const dist = lap.original?.distance ?? 0
  const time = lap.original?.moving_time ?? 0
  if (dist > 0 && time > 0) {
    const gpsPace = time / (dist / 1000)
    if (gpsPace >= MIN_PACE_SEC_KM && gpsPace <= MAX_PACE_SEC_KM) {
      return gpsPace
    }
  }
  const v = lap.pacePerKm
  return v != null && v > 0 ? v : null
}

/** Avg heart rate per lap (for future use). */
function getHeartRateValue(lap: AnalyzedLap): number | null {
  const v = lap.avgHeartRate
  return v != null && v > 0 ? v : null
}

export const COMPARISON_METRICS: ComparisonMetric[] = [
  { id: "pace", label: "Pace per lap", unit: "sec/km", getValue: getPaceValue },
  { id: "heartrate", label: "Avg heart rate (bpm)", unit: "bpm", getValue: getHeartRateValue },
]

export function getWorkLaps(laps: AnalyzedLap[]): AnalyzedLap[] {
  return laps.filter((lap) => !lap.isWarmup && !lap.isPause && !lap.isCooldown)
}

export type ComparisonSeriesItem = {
  activityId: string
  name: string
  data: (number | null)[]
}

export type BuildComparisonResult = {
  series: ComparisonSeriesItem[]
  lapLabels: string[]
}

/**
 * Build comparison data for a given metric. Aligns by minimum work-lap count
 * so all series have the same length.
 */
export function buildComparisonSeries(
  activities: SavedActivityForCompare[],
  metricId: string,
): BuildComparisonResult {
  const metric = COMPARISON_METRICS.find((m) => m.id === metricId)
  if (!metric) {
    return { series: [], lapLabels: [] }
  }

  const workLapValuesPerActivity = activities.map((a) => {
    const laps = a.laps && Array.isArray(a.laps) ? (a.laps as AnalyzedLap[]) : []
    return getWorkLaps(laps).map((lap) => metric.getValue(lap))
  })

  const minLen =
    workLapValuesPerActivity.length > 0
      ? Math.min(...workLapValuesPerActivity.map((arr) => arr.length))
      : 0
  const lapLabels = Array.from({ length: minLen }, (_, i) => `Lap ${i + 1}`)

  const series: ComparisonSeriesItem[] = activities.map((activity, idx) => {
    const values = workLapValuesPerActivity[idx] ?? []
    const data = values.slice(0, minLen).map((v) => (v == null ? null : v))
    const shortDate = activity.start_date
      ? new Date(activity.start_date).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "2-digit",
        })
      : ""
    const name = [activity.name || "Workout", shortDate].filter(Boolean).join(" · ")
    return { activityId: activity.id, name, data }
  })

  return { series, lapLabels }
}
