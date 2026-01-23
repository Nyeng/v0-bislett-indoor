"use client"

import { useState, useEffect } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Timer, Route, Gauge, Plus, Trash2, Zap, Target, Link2, Flame, ArrowLeft } from "lucide-react"
import { StravaConnect } from "./strava-connect"
import Link from "next/link"

const LAP_DISTANCE_METERS = 546.5

type Drag = {
  id: number
  laps: number
  totalSeconds: number
  distanceKm: number
  paceMinKm: string
  speedKmh: string
  pacePerLap: string
  fromStrava?: boolean
  activityName?: string
  isEstimated?: boolean
  lapNumber?: number // For individual Strava laps
}

type Warmup = {
  time: number
  distance: number
}

export function BislettCalculator() {
  const [laps, setLaps] = useState("")
  const [minutes, setMinutes] = useState("")
  const [seconds, setSeconds] = useState("")
  const [drags, setDrags] = useState<Drag[]>([])
  const [nextId, setNextId] = useState(1)
  const [showStrava, setShowStrava] = useState(false)
  const [warmup, setWarmup] = useState<Warmup | null>(null)
  const [warmupActivityName, setWarmupActivityName] = useState<string | null>(null)

  const calculateDrag = (): Drag | null => {
    const lapCount = Number.parseFloat(laps)
    const mins = Number.parseFloat(minutes) || 0
    const secs = Number.parseFloat(seconds) || 0

    if (lapCount <= 0 || (mins === 0 && secs === 0)) {
      return null
    }

    const totalSeconds = mins * 60 + secs
    const totalDistanceMeters = lapCount * LAP_DISTANCE_METERS
    const totalDistanceKm = totalDistanceMeters / 1000

    const paceSecondsPerKm = totalSeconds / totalDistanceKm
    const paceMinutes = Math.floor(paceSecondsPerKm / 60)
    const paceSeconds = Math.round(paceSecondsPerKm % 60)

    const hours = totalSeconds / 3600
    const speedKmh = totalDistanceKm / hours

    const secondsPerLap = totalSeconds / lapCount
    const lapMinutes = Math.floor(secondsPerLap / 60)
    const lapSeconds = Math.round(secondsPerLap % 60)

    return {
      id: nextId,
      laps: lapCount,
      totalSeconds,
      distanceKm: totalDistanceKm,
      paceMinKm: `${paceMinutes}:${paceSeconds.toString().padStart(2, "0")}`,
      speedKmh: speedKmh.toFixed(2),
      pacePerLap: `${lapMinutes}:${lapSeconds.toString().padStart(2, "0")}`,
    }
  }

  const importLapsFromStrava = (data: {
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
    }>
  }) => {
    // Handle warmup
    if (data.warmup) {
      setWarmup(data.warmup)
      setWarmupActivityName(data.activityName)
    }

    // Create drags from each lap
    const newDrags: Drag[] = data.laps.map((lap, index) => {
      const totalDistanceKm = lap.distance / 1000
      const paceMinutes = Math.floor(lap.pacePerKm / 60)
      const paceSeconds = Math.round(lap.pacePerKm % 60)

      const secondsPerLap = lap.time / lap.estimatedRounds
      const lapMinutes = Math.floor(secondsPerLap / 60)
      const lapSeconds = Math.round(secondsPerLap % 60)

      return {
        id: nextId + index,
        laps: lap.estimatedRounds,
        totalSeconds: lap.time,
        distanceKm: totalDistanceKm,
        paceMinKm: `${paceMinutes}:${paceSeconds.toString().padStart(2, "0")}`,
        speedKmh: lap.speedKmh.toFixed(2),
        pacePerLap: `${lapMinutes}:${lapSeconds.toString().padStart(2, "0")}`,
        fromStrava: true,
        activityName: data.activityName,
        isEstimated: lap.isEstimated,
        lapNumber: index + 1,
      }
    })

    setDrags([...drags, ...newDrags])
    setNextId(nextId + data.laps.length)
  }

  const addDrag = () => {
    const drag = calculateDrag()
    if (drag) {
      setDrags([...drags, drag])
      setNextId(nextId + 1)
      setLaps("")
      setMinutes("")
      setSeconds("")
    }
  }

  const removeDrag = (id: number) => {
    setDrags(drags.filter((d) => d.id !== id))
  }

  const reset = () => {
    setLaps("")
    setMinutes("")
    setSeconds("")
    setDrags([])
    setWarmup(null)
    setWarmupActivityName(null)
  }

  const getSummary = () => {
    if (drags.length === 0) return null

    const totalDistance = drags.reduce((sum, d) => sum + d.distanceKm, 0)
    const totalSeconds = drags.reduce((sum, d) => sum + d.totalSeconds, 0)
    const totalLaps = drags.reduce((sum, d) => sum + d.laps, 0)

    const paceSecondsPerKm = totalSeconds / totalDistance
    const paceMinutes = Math.floor(paceSecondsPerKm / 60)
    const paceSeconds = Math.round(paceSecondsPerKm % 60)

    const hours = totalSeconds / 3600
    const speedKmh = totalDistance / hours

    const secondsPerLap = totalSeconds / totalLaps
    const lapMinutes = Math.floor(secondsPerLap / 60)
    const lapSeconds = Math.round(secondsPerLap % 60)

    return {
      totalDistance: totalDistance.toFixed(2),
      totalTime: `${Math.floor(totalSeconds / 60)}:${Math.round(totalSeconds % 60)
        .toString()
        .padStart(2, "0")}`,
      totalLaps,
      paceMinKm: `${paceMinutes}:${paceSeconds.toString().padStart(2, "0")}`,
      speedKmh: speedKmh.toFixed(2),
      pacePerLap: `${lapMinutes}:${lapSeconds.toString().padStart(2, "0")}`,
      dragCount: drags.length,
    }
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.round(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const summary = getSummary()

  const loadMockData = () => {
    setShowStrava(true)
    // Trigger the mock data loader exposed on window
    setTimeout(() => {
      const win = window as unknown as { __loadBislettMockData?: () => void }
      if (win.__loadBislettMockData) {
        win.__loadBislettMockData()
      }
    }, 100)
  }

  useEffect(() => {
    const savedTab = localStorage.getItem("bislett_active_tab")
    if (savedTab === "strava") {
      setShowStrava(true)
    }
  }, [])

  useEffect(() => {
    localStorage.setItem("bislett_active_tab", showStrava ? "strava" : "manual")
  }, [showStrava])

  return (
    <div className="min-h-screen bg-background p-4 pt-6 md:p-8 md:pt-8">
      <div className="mx-auto max-w-lg lg:max-w-2xl xl:max-w-3xl">
        {/* Back link */}
        <Link href="/" className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
          Back to workouts
        </Link>

        {/* Header */}
        <div className="mb-8 text-center">
          <div className="mb-4 inline-flex items-center justify-center rounded-full bg-primary/10 p-3">
            <Target className="h-8 w-8 text-primary" />
          </div>
          <h1 className="mb-2 text-3xl font-bold tracking-tight text-foreground md:text-4xl">Bislett Calculator</h1>
          <p className="text-muted-foreground">Calculate pace and speed for indoor running</p>
          <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />1 round = 546.5 meters
          </div>
        </div>

        <div className="mb-6 flex gap-2">
          <Button
            variant={!showStrava ? "default" : "secondary"}
            onClick={() => setShowStrava(false)}
            className="flex-1"
          >
            <Plus className="mr-2 h-4 w-4" />
            Manual
          </Button>
          <Button variant={showStrava ? "default" : "secondary"} onClick={() => setShowStrava(true)} className="flex-1">
            <Link2 className="mr-2 h-4 w-4" />
            Strava
          </Button>
        </div>

        {!showStrava ? (
          /* Input Section */
          <div className="mb-6 rounded-2xl border border-border bg-card p-6">
            <div className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="laps" className="text-sm font-medium text-foreground">
                  Number of rounds
                </Label>
                <Input
                  id="laps"
                  type="number"
                  placeholder="e.g. 10"
                  value={laps}
                  onChange={(e) => setLaps(e.target.value)}
                  min="0"
                  step="0.5"
                  className="h-12 bg-input text-foreground placeholder:text-muted-foreground"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Total time</Label>
                <div className="flex gap-3">
                  <div className="flex-1 space-y-1">
                    <Input
                      type="number"
                      placeholder="0"
                      value={minutes}
                      onChange={(e) => setMinutes(e.target.value)}
                      min="0"
                      className="h-12 bg-input text-center text-lg font-medium text-foreground"
                    />
                    <span className="block text-center text-xs text-muted-foreground">min</span>
                  </div>
                  <div className="flex items-start pt-3 text-2xl font-light text-muted-foreground">:</div>
                  <div className="flex-1 space-y-1">
                    <Input
                      type="number"
                      placeholder="0"
                      value={seconds}
                      onChange={(e) => setSeconds(e.target.value)}
                      min="0"
                      max="59"
                      className="h-12 bg-input text-center text-lg font-medium text-foreground"
                    />
                    <span className="block text-center text-xs text-muted-foreground">sec</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex gap-3">
              <Button onClick={addDrag} className="h-12 flex-1 text-base font-semibold">
                <Plus className="mr-2 h-5 w-5" />
                Add drag
              </Button>
              <Button onClick={reset} variant="secondary" className="h-12 px-5">
                Reset
              </Button>
            </div>
          </div>
        ) : (
          /* Strava Connect Section - Updated prop name */
          <StravaConnect onImportLaps={importLapsFromStrava} />
        )}

        {warmup && (
          <div className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/20">
                <Flame className="h-5 w-5 text-amber-500" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">Oppvarming</span>
                  {warmupActivityName && (
                    <span className="rounded bg-[#fc4c02]/20 px-1.5 py-0.5 text-[10px] font-medium text-[#fc4c02]">
                      {warmupActivityName}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-3 text-sm text-muted-foreground">
                  <span>{formatTime(warmup.time)}</span>
                  <span>·</span>
                  <span>{(warmup.distance / 1000).toFixed(2)} km</span>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                onClick={() => {
                  setWarmup(null)
                  setWarmupActivityName(null)
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Drags List */}
        {drags.length > 0 && (
          <div className="mb-6 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Drag</h2>
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                {drags.length}
              </span>
            </div>
            <div className="space-y-2">
              {drags.map((drag, index) => (
                <div
                  key={drag.id}
                  className="group flex items-center justify-between rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30"
                >
                  <div className="flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-xs font-medium text-primary">#{index + 1}</span>
                      {drag.fromStrava && drag.lapNumber ? (
                        <>
                          <span className="font-semibold text-foreground">
                            {drag.laps} {drag.laps === 1 ? "round" : "rounds"}
                          </span>
                          {drag.isEstimated && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
                              estimated
                            </span>
                          )}
                        </>
                      ) : drag.fromStrava && drag.activityName ? (
                        <span className="font-semibold text-foreground">{drag.activityName}</span>
                      ) : (
                        <span className="font-semibold text-foreground">
                          {drag.laps} {drag.laps === 1 ? "round" : "rounds"}
                        </span>
                      )}
                      <span className="text-muted-foreground">·</span>
                      <span className="text-muted-foreground">{formatTime(drag.totalSeconds)}</span>
                      {drag.fromStrava && (
                        <span className="rounded bg-[#fc4c02]/20 px-1.5 py-0.5 text-[10px] font-medium text-[#fc4c02]">
                          Strava
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5 text-primary" />
                        {drag.paceMinKm} min/km
                      </span>
                      <span>·</span>
                      <span>{drag.speedKmh} km/h</span>
                      {drag.laps > 1 && (
                        <>
                          <span>·</span>
                          <span>
                            {drag.pacePerLap}/round {drag.isEstimated ? "(est.)" : ""}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                    onClick={() => removeDrag(drag.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Summary */}
        {summary && (
          <div className="rounded-2xl border border-primary/20 bg-gradient-to-b from-primary/5 to-transparent p-6">
            <h2 className="mb-4 text-center text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Total for {summary.dragCount} {summary.dragCount === 1 ? "drag" : "drags"}
            </h2>

            <div className="grid gap-3">
              {/* Primary stat - Pace */}
              <div className="rounded-xl bg-primary/10 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20">
                    <Zap className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Average pace</p>
                    <p className="text-2xl font-bold text-foreground">
                      {summary.paceMinKm}
                      <span className="ml-1 text-sm font-normal text-muted-foreground">min/km</span>
                      {summary.dragCount > 1 && <span className="ml-2 text-xs font-normal text-primary">(avg)</span>}
                    </p>
                  </div>
                </div>
              </div>

              {/* Secondary stats */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Route className="h-4 w-4" />
                    <span className="text-xs font-medium uppercase tracking-wider">Distance</span>
                  </div>
                  <p className="mt-1 text-lg font-bold text-foreground">{summary.totalDistance} km</p>
                  <p className="text-xs text-muted-foreground">{Math.round(summary.totalLaps * 10) / 10} rounds</p>
                </div>

                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Timer className="h-4 w-4" />
                    <span className="text-xs font-medium uppercase tracking-wider">Time</span>
                  </div>
                  <p className="mt-1 text-lg font-bold text-foreground">{summary.totalTime}</p>
                  <p className="text-xs text-muted-foreground">min:sek</p>
                </div>

                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Gauge className="h-4 w-4" />
                    <span className="text-xs font-medium uppercase tracking-wider">Speed</span>
                  </div>
                  <p className="mt-1 text-lg font-bold text-foreground">
                    {summary.speedKmh}
                    {summary.dragCount > 1 && <span className="ml-1 text-xs font-normal text-primary">(avg)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">km/h</p>
                </div>

                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Timer className="h-4 w-4" />
                    <span className="text-xs font-medium uppercase tracking-wider">Per round</span>
                  </div>
                  <p className="mt-1 text-lg font-bold text-foreground">
                    {summary.pacePerLap}
                    {summary.totalLaps > 1 && <span className="ml-1 text-xs font-normal text-primary">(est.)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">min:sek</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <p
          className="mt-8 text-center text-xs text-muted-foreground cursor-default select-none"
          onClick={(e) => {
            if (e.detail === 3) {
              loadMockData()
            }
          }}
        >
          Bislett indoor track · Measured 546.5 m
        </p>
      </div>
    </div>
  )
}
