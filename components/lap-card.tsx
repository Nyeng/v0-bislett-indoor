"use client"

import { Heart, Flame, Pause, Wind } from "lucide-react"
import type { AnalyzedLap } from "@/lib/bislett-laps-analyzer"

type LapCardProps = {
  lap: AnalyzedLap
  lapNumber?: number
  minHR: number
  maxHR: number
  formatTime: (seconds: number) => string
  formatDistance: (meters: number) => string
  formatPace: (secondsPerKm: number) => string
  heartrateData?: number[]
  /** If true, show raw GPS data instead of Bislett-converted data */
  useRawData?: boolean
}

function HeartRateEKG({ data, minHR, maxHR }: { data: number[]; minHR: number; maxHR: number }) {
  if (!data || data.length === 0) return null

  const width = 100
  const height = 16
  const range = maxHR - minHR || 1
  const padding = 1

  // Downsample to max 50 points for smooth rendering
  const maxPoints = 50
  const step = Math.max(1, Math.floor(data.length / maxPoints))
  const sampledData = data.filter((_, i) => i % step === 0)

  // Create SVG path with padding
  const points = sampledData.map((hr, i) => {
    const x = (i / (sampledData.length - 1)) * width
    const normalizedY = Math.max(0, Math.min(1, (hr - minHR) / range))
    const y = padding + (height - 2 * padding) * (1 - normalizedY)
    return { x, y }
  })

  let path = `M ${points[0]?.x ?? 0} ${points[0]?.y ?? height / 2}`
  for (let i = 1; i < points.length; i++) {
    path += ` L ${points[i].x} ${points[i].y}`
  }

  const avgHR = Math.round(data.reduce((a, b) => a + b, 0) / data.length)
  const peakHR = Math.max(...data)

  return (
    <div className="mt-1 flex items-center gap-2">
      <div className="flex-1 h-4 rounded bg-red-500/5 overflow-hidden">
        <svg 
          viewBox={`0 0 ${width} ${height}`} 
          className="w-full h-full block" 
          preserveAspectRatio="none"
          style={{ display: 'block' }}
        >
          <path
            d={path}
            fill="none"
            stroke="#ef4444"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.6"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <Heart className="h-3 w-3 text-red-400" />
        <span className="text-xs text-muted-foreground font-mono tabular-nums">{avgHR}</span>
        {peakHR > avgHR + 5 && <span className="text-xs text-red-400/70 font-mono tabular-nums">/{peakHR}</span>}
      </div>
    </div>
  )
}

export function LapCard({
  lap,
  lapNumber,
  minHR,
  maxHR,
  formatTime,
  formatDistance,
  formatPace,
  heartrateData,
  useRawData = false,
}: LapCardProps) {
  const isWorkLap = !lap.isWarmup && !lap.isPause && !lap.isCooldown
  
  // Calculate pace from raw data
  const rawDistance = lap.original?.original_distance || lap.original?.distance || 0
  const rawTime = lap.original?.moving_time || 0
  const rawPacePerKm = rawDistance > 0 ? rawTime / (rawDistance / 1000) : 0
  const rawSpeedKmh = rawTime > 0 ? (rawDistance / 1000) / (rawTime / 3600) : 0
  
  // Check for override pace (user-corrected value); support camelCase and snake_case from API/DB
  const lapWithOverride = lap as AnalyzedLap & { overridePacePerKm?: number; override_pace_per_km?: number }
  const overridePaceRaw = lapWithOverride.overridePacePerKm ?? lapWithOverride.override_pace_per_km
  const overridePace =
    overridePaceRaw !== undefined && overridePaceRaw !== null
      ? Number(overridePaceRaw)
      : undefined
  const hasOverride = overridePace !== undefined && !Number.isNaN(overridePace) && overridePace > 0

  // Use override > raw > Bislett data based on availability (override always wins when present)
  const displayDistance = useRawData && !hasOverride ? rawDistance : (lap.bislett_distance || rawDistance)
  const displayPace = hasOverride ? overridePace : (useRawData ? rawPacePerKm : lap.pacePerKm)
  const displaySpeed = hasOverride
    ? 3600 / overridePace // pace sec/km -> speed km/h
    : (useRawData ? rawSpeedKmh : lap.speedKmh)

  const bgClass = lap.isWarmup
    ? "bg-amber-500/10 border border-amber-500/20"
    : lap.isPause
      ? "bg-sky-500/10 border border-sky-500/20"
      : lap.isCooldown
        ? "bg-amber-500/10 border border-amber-500/20"
        : "bg-green-500/10 border border-green-500/20"

  const iconBgClass = lap.isWarmup
    ? "bg-amber-500/20 text-amber-500"
    : lap.isPause
      ? "bg-sky-500/20 text-sky-500"
      : lap.isCooldown
        ? "bg-amber-500/20 text-amber-500"
        : "bg-green-500/20 text-green-500"

  const noteClass = lap.isWarmup
    ? "text-amber-500"
    : lap.isPause
      ? "text-sky-500"
      : lap.isCooldown
        ? "text-amber-500"
        : "text-muted-foreground"

  // Compact view for pauses
  if (lap.isPause) {
    return (
      <div className={`rounded-md px-3 py-1.5 ${bgClass} opacity-70`}>
        <div className="flex items-center gap-2">
          <Pause className="h-3 w-3 text-sky-500" />
          <span className="text-xs text-sky-500">{formatTime(lap.original.moving_time)} pause</span>
        </div>
      </div>
    )
  }

  return (
    <div className={`rounded-lg p-3 ${bgClass}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${iconBgClass}`}>
            {lap.isWarmup ? (
              <Flame className="h-4 w-4" />
            ) : lap.isCooldown ? (
              <Wind className="h-4 w-4" />
            ) : (
              lapNumber
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-foreground">{formatTime(lap.original.moving_time)}</span>
              {lap.note && <span className={`text-xs ${noteClass}`}>{lap.note}</span>}
            </div>
            <div className="text-xs text-muted-foreground">
              {formatDistance(useRawData ? rawDistance : (lap.bislett_distance || lap.original.original_distance || lap.original.distance))} km
              {!useRawData && isWorkLap && lap.estimatedRounds > 0 && (
                <span className="ml-1 text-primary/70">
                  ({lap.estimatedRounds} {lap.estimatedRounds === 1 ? "round" : "rounds"})
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-1">
            <span className="font-mono text-sm font-semibold text-foreground">{formatPace(displayPace)} /km</span>
            {hasOverride && <span className="text-xs text-blue-500" title="Manuelt justert">*</span>}
          </div>
          <div className="text-xs text-muted-foreground">{displaySpeed.toFixed(1)} km/h</div>
        </div>
      </div>
      {heartrateData && heartrateData.length > 0 && (
        <HeartRateEKG data={heartrateData} minHR={minHR} maxHR={maxHR} />
      )}
    </div>
  )
}

type GroupSummaryCardProps = {
  totalTime: number
  totalDistance: number
  lapCount: number
  avgPacePerKm: number
  avgSpeedKmh: number
  formatTime: (seconds: number) => string
  formatDistance: (meters: number) => string
  formatPace: (secondsPerKm: number) => string
}

export function GroupSummaryCard({
  totalTime,
  totalDistance,
  lapCount,
  avgPacePerKm,
  avgSpeedKmh,
  formatTime,
  formatDistance,
  formatPace,
}: GroupSummaryCardProps) {
  return (
    <div className="rounded-lg bg-green-500/5 border border-green-500/20 p-3 ml-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500/30 text-sm font-bold text-green-500">
            Σ
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-green-500">Average for {lapCount} intervals</span>
            </div>
            <div className="text-xs text-muted-foreground">
              {formatTime(totalTime)} total · {formatDistance(totalDistance)} km
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono text-sm font-semibold text-green-500">{formatPace(avgPacePerKm)} /km</div>
          <div className="text-xs text-muted-foreground">{avgSpeedKmh.toFixed(1)} km/h</div>
        </div>
      </div>
    </div>
  )
}
