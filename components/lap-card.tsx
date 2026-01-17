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
}

function HeartRateBar({
  avgHR,
  maxHR,
  minHR,
  globalMaxHR,
}: {
  avgHR?: number
  maxHR?: number
  minHR: number
  globalMaxHR: number
}) {
  if (!avgHR) return null

  const range = globalMaxHR - minHR
  const avgPosition = range > 0 ? ((avgHR - minHR) / range) * 100 : 50
  const maxPosition = maxHR && range > 0 ? ((maxHR - minHR) / range) * 100 : avgPosition

  const getColor = (position: number) => {
    if (position < 30) return "bg-green-400"
    if (position < 50) return "bg-yellow-400"
    if (position < 70) return "bg-orange-400"
    if (position < 85) return "bg-red-400"
    return "bg-red-600"
  }

  return (
    <div className="mt-2 w-full">
      <div className="flex items-center gap-2 mb-1">
        <Heart className="h-3 w-3 text-red-400" />
        <span className="text-xs text-muted-foreground">
          {avgHR} {maxHR && maxHR !== avgHR && <span className="text-red-400">(maks {maxHR})</span>}
        </span>
      </div>
      <div className="relative h-1.5 w-full rounded-full bg-muted/50 overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 rounded-full opacity-30"
          style={{
            width: `${maxPosition}%`,
            background: "linear-gradient(to right, #4ade80, #facc15, #f97316, #ef4444, #dc2626)",
          }}
        />
        <div
          className={`absolute inset-y-0 rounded-full ${getColor(avgPosition)}`}
          style={{
            left: "0%",
            width: `${avgPosition}%`,
          }}
        />
        {maxHR && maxHR !== avgHR && (
          <div
            className="absolute inset-y-0 w-0.5 bg-red-500"
            style={{
              left: `${maxPosition}%`,
            }}
          />
        )}
      </div>
    </div>
  )
}

export function LapCard({ lap, lapNumber, minHR, maxHR, formatTime, formatDistance, formatPace }: LapCardProps) {
  const isWorkLap = !lap.isWarmup && !lap.isPause && !lap.isCooldown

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
                {lap.isWarmup || lap.isCooldown ? (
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
            <div className="font-mono text-sm font-semibold text-foreground">{formatPace(lap.pacePerKm)} /km</div>
            <div className="text-xs text-muted-foreground">{lap.speedKmh.toFixed(1)} km/t</div>
          </div>
        )}
      </div>
      {/* Heart rate bar */}
      {lap.avgHeartRate && !lap.isPause && (
        <HeartRateBar avgHR={lap.avgHeartRate} maxHR={lap.maxHeartRate} minHR={minHR} globalMaxHR={maxHR} />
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
  avgHeartRate,
  maxHeartRate,
  hasEstimates,
  minHR,
  maxHR,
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
      {/* Heart rate bar for group */}
      {avgHeartRate && <HeartRateBar avgHR={avgHeartRate} maxHR={maxHeartRate} minHR={minHR} globalMaxHR={maxHR} />}
    </div>
  )
}
