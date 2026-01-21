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
  const height = 24
  const range = maxHR - minHR || 1

  // Downsample to max 60 points for smooth rendering
  const maxPoints = 60
  const step = Math.max(1, Math.floor(data.length / maxPoints))
  const sampledData = data.filter((_, i) => i % step === 0)

  // Create SVG path for EKG-style line
  const points = sampledData.map((hr, i) => {
    const x = (i / (sampledData.length - 1)) * width
    const y = height - ((hr - minHR) / range) * height
    return { x, y }
  })

  // Create path with sharp peaks (EKG style)
  let path = `M ${points[0]?.x ?? 0} ${points[0]?.y ?? height / 2}`
  for (let i = 1; i < points.length; i++) {
    path += ` L ${points[i].x} ${points[i].y}`
  }

  // Calculate average for display
  const avgHR = Math.round(data.reduce((a, b) => a + b, 0) / data.length)
  const peakHR = Math.max(...data)

  return (
    <div className="mt-2 w-full">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-1.5">
          <Heart className="h-3 w-3 text-red-400" />
          <span className="text-xs text-muted-foreground font-mono">{avgHR}</span>
          {peakHR !== avgHR && <span className="text-xs text-red-400 font-mono">(↑{peakHR})</span>}
        </div>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-6 md:h-8 lg:h-10" preserveAspectRatio="none">
        {/* Background grid lines */}
        <line
          x1="0"
          y1={height * 0.25}
          x2={width}
          y2={height * 0.25}
          stroke="currentColor"
          strokeOpacity="0.1"
          strokeWidth="0.5"
        />
        <line
          x1="0"
          y1={height * 0.5}
          x2={width}
          y2={height * 0.5}
          stroke="currentColor"
          strokeOpacity="0.1"
          strokeWidth="0.5"
        />
        <line
          x1="0"
          y1={height * 0.75}
          x2={width}
          y2={height * 0.75}
          stroke="currentColor"
          strokeOpacity="0.1"
          strokeWidth="0.5"
        />

        {/* EKG line */}
        <path
          d={path}
          fill="none"
          stroke="#ef4444"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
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
  
  // Check for override pace (user-corrected value)
  const overridePace = (lap as AnalyzedLap & { overridePacePerKm?: number }).overridePacePerKm
  const hasOverride = overridePace !== undefined && overridePace > 0
  
  // Use override > raw > Bislett data based on availability
  const displayDistance = useRawData ? rawDistance : lap.bislett_distance
  const displayPace = hasOverride ? overridePace : (useRawData ? rawPacePerKm : lap.pacePerKm)
  const displaySpeed = hasOverride 
    ? 60 / (overridePace / 60) // Convert pace to speed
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

  return (
    <div className={`rounded-lg p-3 ${bgClass}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${iconBgClass}`}>
            {lap.isWarmup ? (
              <Flame className="h-4 w-4" />
            ) : lap.isPause ? (
              <Pause className="h-4 w-4" />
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
            {!lap.isPause && (
              <div className="text-xs text-muted-foreground">
                {useRawData ? (
                  `${formatDistance(rawDistance)} km`
                ) : lap.isWarmup || lap.isCooldown ? (
                  `${formatDistance(lap.original.original_distance || lap.original.distance)} km (GPS)`
                ) : (
                  <>
                    {formatDistance(lap.bislett_distance)} km · {lap.estimatedRounds} runde
                    {lap.estimatedRounds > 1 ? "r" : ""}
                    {lap.estimatedRounds > 1 && <span className="text-amber-500 ml-1">(antatt)</span>}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
        {!lap.isPause && (
          <div className="text-right">
            <div className="flex items-center justify-end gap-1">
              <span className="font-mono text-sm font-semibold text-foreground">{formatPace(displayPace)} /km</span>
              {hasOverride && <span className="text-xs text-blue-500" title="Manuelt justert">*</span>}
            </div>
            <div className="text-xs text-muted-foreground">{displaySpeed.toFixed(1)} km/t</div>
          </div>
        )}
      </div>
      {heartrateData && heartrateData.length > 0 && !lap.isPause && (
        <HeartRateEKG data={heartrateData} minHR={minHR} maxHR={maxHR} />
      )}
    </div>
  )
}

type GroupSummaryCardProps = {
  totalRounds: number
  totalTime: number
  totalDistance: number
  lapCount: number
  avgPacePerKm: number
  avgSpeedKmh: number
  avgHeartRate?: number
  maxHeartRate?: number
  hasEstimates: boolean
  minHR: number
  maxHR: number
  formatTime: (seconds: number) => string
  formatDistance: (meters: number) => string
  formatPace: (secondsPerKm: number) => string
}

export function GroupSummaryCard({
  totalRounds,
  totalTime,
  totalDistance,
  lapCount,
  avgPacePerKm,
  avgSpeedKmh,
  hasEstimates,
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
              <span className="font-medium text-green-500">Snitt for {totalRounds} runder</span>
              {hasEstimates && <span className="text-xs text-muted-foreground">(inkl. estimat)</span>}
            </div>
            <div className="text-xs text-muted-foreground">
              {formatTime(totalTime)} · {formatDistance(totalDistance)} km · {lapCount} drag
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono text-sm font-semibold text-green-500">{formatPace(avgPacePerKm)} /km</div>
          <div className="text-xs text-muted-foreground">{avgSpeedKmh.toFixed(1)} km/t</div>
        </div>
      </div>
    </div>
  )
}
