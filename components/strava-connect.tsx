"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import {
  RefreshCw,
  Check,
  Calendar,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Flame,
  Pause,
  Wind,
  Hash,
} from "lucide-react"
import { analyzeLaps, type StravaLap, type AnalyzedLap } from "@/lib/bislett-laps-analyzer"
import { MOCK_STRAVA_LAPS, MOCK_STRAVA_ACTIVITY } from "@/lib/mock-strava-data"

const ACTIVITIES_CACHE_KEY = "bislett_strava_activities"
const ACTIVITIES_CACHE_TIMESTAMP_KEY = "bislett_strava_activities_timestamp"
const CACHE_DURATION_MS = 5 * 60 * 1000 // 5 minutes

type StravaActivity = {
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
}

type LapGroup = {
  laps: AnalyzedLap[]
  totalTime: number
  totalDistance: number
  totalRounds: number
  avgPacePerKm: number
  avgSpeedKmh: number
}

function groupConsecutiveWorkLaps(laps: AnalyzedLap[]): (AnalyzedLap | LapGroup)[] {
  const result: (AnalyzedLap | LapGroup)[] = []
  let currentGroup: AnalyzedLap[] = []

  for (const lap of laps) {
    const isWorkLap = !lap.isWarmup && !lap.isPause && !lap.isCooldown

    if (isWorkLap) {
      currentGroup.push(lap)
    } else {
      // Flush current group if it has laps
      if (currentGroup.length > 0) {
        if (currentGroup.length > 1) {
          // Create a group summary
          const totalTime = currentGroup.reduce((sum, l) => sum + l.original.moving_time, 0)
          const totalDistance = currentGroup.reduce((sum, l) => sum + l.bislett_distance, 0)
          const totalRounds = currentGroup.reduce((sum, l) => sum + l.estimatedRounds, 0)
          const avgPacePerKm = totalTime / (totalDistance / 1000)
          const avgSpeedKmh = totalDistance / 1000 / (totalTime / 3600)

          result.push({
            laps: currentGroup,
            totalTime,
            totalDistance,
            totalRounds,
            avgPacePerKm,
            avgSpeedKmh,
          })
        } else {
          // Single lap, just add it
          result.push(currentGroup[0])
        }
        currentGroup = []
      }
      // Add the non-work lap
      result.push(lap)
    }
  }

  // Flush remaining group
  if (currentGroup.length > 0) {
    if (currentGroup.length > 1) {
      const totalTime = currentGroup.reduce((sum, l) => sum + l.original.moving_time, 0)
      const totalDistance = currentGroup.reduce((sum, l) => sum + l.bislett_distance, 0)
      const totalRounds = currentGroup.reduce((sum, l) => sum + l.estimatedRounds, 0)
      const avgPacePerKm = totalTime / (totalDistance / 1000)
      const avgSpeedKmh = totalDistance / 1000 / (totalTime / 3600)

      result.push({
        laps: currentGroup,
        totalTime,
        totalDistance,
        totalRounds,
        avgPacePerKm,
        avgSpeedKmh,
      })
    } else {
      result.push(currentGroup[0])
    }
  }

  return result
}

function isLapGroup(item: AnalyzedLap | LapGroup): item is LapGroup {
  return "laps" in item && Array.isArray(item.laps)
}

type Props = {
  onImportLaps: (laps: {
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
  }) => void
  onLoadMockData?: () => void
}

export function StravaConnect({ onImportLaps, onLoadMockData }: Props) {
  const [isConnected, setIsConnected] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [activities, setActivities] = useState<StravaActivity[]>([])
  const [error, setError] = useState<string | null>(null)
  const [importedIds, setImportedIds] = useState<Set<number>>(new Set())
  const [stravaAuthUrl, setStravaAuthUrl] = useState<string | null>(null)
  const [expandedActivity, setExpandedActivity] = useState<number | null>(null)
  const [activityLaps, setActivityLaps] = useState<Record<number, (AnalyzedLap | LapGroup)[]>>({})
  const [loadingLaps, setLoadingLaps] = useState<number | null>(null)
  const [isTestMode, setIsTestMode] = useState(false)

  const loadFromCache = useCallback((): StravaActivity[] | null => {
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
  }, [])

  const saveToCache = useCallback((activities: StravaActivity[]) => {
    try {
      localStorage.setItem(ACTIVITIES_CACHE_KEY, JSON.stringify(activities))
      localStorage.setItem(ACTIVITIES_CACHE_TIMESTAMP_KEY, Date.now().toString())
    } catch {
      // Ignore cache errors
    }
  }, [])

  const loadMockData = useCallback(() => {
    setIsTestMode(true)
    setIsConnected(true)
    setActivities([MOCK_STRAVA_ACTIVITY])
    const analyzedLaps = analyzeLaps(MOCK_STRAVA_LAPS)
    const groupedLaps = groupConsecutiveWorkLaps(analyzedLaps)
    setActivityLaps({ [MOCK_STRAVA_ACTIVITY.id]: groupedLaps })
    setExpandedActivity(MOCK_STRAVA_ACTIVITY.id)
    onLoadMockData?.()
  }, [onLoadMockData])

  useEffect(() => {
    ;(window as unknown as { __loadBislettMockData?: () => void }).__loadBislettMockData = loadMockData
    return () => {
      delete (window as unknown as { __loadBislettMockData?: () => void }).__loadBislettMockData
    }
  }, [loadMockData])

  const fetchActivities = useCallback(
    async (token: string, forceRefresh = false) => {
      // Check cache first unless force refresh
      if (!forceRefresh) {
        const cachedActivities = loadFromCache()
        if (cachedActivities) {
          setActivities(cachedActivities)
          return
        }
      }

      setIsLoading(true)
      setError(null)
      try {
        const response = await fetch("/api/strava/activities", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        const data = await response.json()

        if (!response.ok) {
          if (response.status === 401) {
            const refreshToken = localStorage.getItem("strava_refresh_token")
            if (refreshToken) {
              await refreshAccessToken(refreshToken)
              return
            }
            disconnect()
            throw new Error("Sesjonen har utløpt, vennligst koble til på nytt")
          }
          throw new Error(data.details || data.error || "Kunne ikke hente aktiviteter")
        }

        const indoorRuns = data.filter(
          (a: StravaActivity) =>
            a.type === "Run" &&
            (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
        )

        setActivities(indoorRuns)
        saveToCache(indoorRuns)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Noe gikk galt")
      } finally {
        setIsLoading(false)
      }
    },
    [loadFromCache, saveToCache],
  )

  const fetchLaps = async (activityId: number) => {
    const token = sessionStorage.getItem("strava_access_token")
    if (!token) return

    setLoadingLaps(activityId)
    try {
      const response = await fetch(`/api/strava/activities/${activityId}/laps`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        throw new Error("Kunne ikke hente laps")
      }

      const laps: StravaLap[] = await response.json()

      const lapsWithOriginal = laps.map((lap) => ({
        ...lap,
        original_distance: lap.distance,
      }))

      const analyzedLaps = analyzeLaps(lapsWithOriginal)
      const groupedLaps = groupConsecutiveWorkLaps(analyzedLaps)

      setActivityLaps((prev) => ({
        ...prev,
        [activityId]: groupedLaps,
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kunne ikke hente laps")
    } finally {
      setLoadingLaps(null)
    }
  }

  const toggleExpanded = async (activityId: number) => {
    if (expandedActivity === activityId) {
      setExpandedActivity(null)
    } else {
      setExpandedActivity(activityId)
      if (!activityLaps[activityId]) {
        await fetchLaps(activityId)
      }
    }
  }

  const selectActivity = async (activityId: number) => {
    setExpandedActivity(activityId)
    if (!activityLaps[activityId]) {
      await fetchLaps(activityId)
    }
  }

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "STRAVA_AUTH_SUCCESS") {
        const { access_token, refresh_token, expires_at } = event.data
        sessionStorage.setItem("strava_access_token", access_token)
        if (refresh_token) {
          localStorage.setItem("strava_refresh_token", refresh_token)
        }
        if (expires_at) {
          localStorage.setItem("strava_expires_at", expires_at.toString())
        }
        setIsConnected(true)
        setIsLoading(false)
        fetchActivities(access_token)
      } else if (event.data?.type === "STRAVA_AUTH_ERROR") {
        setError(event.data.error || "Autentisering feilet")
        setIsLoading(false)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [fetchActivities])

  useEffect(() => {
    const checkAuth = async () => {
      const token = sessionStorage.getItem("strava_access_token")
      const refreshToken = localStorage.getItem("strava_refresh_token")
      const expiresAt = localStorage.getItem("strava_expires_at")

      const isExpired = expiresAt && Date.now() / 1000 > Number.parseInt(expiresAt) - 300

      if (token && !isExpired) {
        setIsConnected(true)
        fetchActivities(token) // Will use cache if available
      } else if (refreshToken) {
        await refreshAccessToken(refreshToken)
      } else {
        generateAuthUrl()
      }
    }
    checkAuth()
  }, [fetchActivities])

  const generateAuthUrl = async () => {
    try {
      const redirectUri = `${window.location.origin}/strava/callback`
      const response = await fetch(`/api/strava?redirect_uri=${encodeURIComponent(redirectUri)}`)
      const data = await response.json()

      if (!data.error) {
        setStravaAuthUrl(data.authUrl)
      }
    } catch {
      // Ignore errors during pre-fetch
    }
  }

  const connectToStrava = async () => {
    if (!stravaAuthUrl) {
      setError("Auth URL ikke klar, prøv igjen")
      return
    }

    setIsLoading(true)
    setError(null)

    const width = 600
    const height = 700
    const left = window.screenX + (window.outerWidth - width) / 2
    const top = window.screenY + (window.outerHeight - height) / 2

    const popup = window.open(
      stravaAuthUrl,
      "strava-auth",
      `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no`,
    )

    if (!popup) {
      setError("Popup ble blokkert. Tillat popups for denne siden.")
      setIsLoading(false)
      return
    }

    const checkClosed = setInterval(() => {
      if (popup.closed) {
        clearInterval(checkClosed)
        setTimeout(() => {
          setIsLoading(false)
        }, 500)
      }
    }, 500)
  }

  const refreshAccessToken = async (refreshToken: string) => {
    try {
      const response = await fetch("/api/strava/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      })

      if (!response.ok) {
        throw new Error("Kunne ikke fornye token")
      }

      const data = await response.json()
      sessionStorage.setItem("strava_access_token", data.access_token)
      if (data.refresh_token) {
        localStorage.setItem("strava_refresh_token", data.refresh_token)
      }
      if (data.expires_at) {
        localStorage.setItem("strava_expires_at", data.expires_at.toString())
      }
      setIsConnected(true)
      fetchActivities(data.access_token)
    } catch {
      disconnect()
    }
  }

  const disconnect = () => {
    sessionStorage.removeItem("strava_access_token")
    localStorage.removeItem("strava_refresh_token")
    localStorage.removeItem("strava_expires_at")
    localStorage.removeItem(ACTIVITIES_CACHE_KEY)
    localStorage.removeItem(ACTIVITIES_CACHE_TIMESTAMP_KEY)
    setIsConnected(false)
    setActivities([])
    setImportedIds(new Set())
    setActivityLaps({})
    setExpandedActivity(null)
    setIsTestMode(false)
  }

  const handleImportLaps = (activity: StravaActivity) => {
    const laps = activityLaps[activity.id]
    if (!laps) return

    const warmupLap = laps.find((l) => l.isWarmup)
    const workLaps = laps.filter((l) => !l.isWarmup)

    onImportLaps({
      activityName: activity.name,
      warmup: warmupLap
        ? {
            time: warmupLap.original.moving_time,
            distance: warmupLap.original.original_distance || warmupLap.original.distance,
          }
        : undefined,
      laps: workLaps.flatMap((lap) => {
        if (isLapGroup(lap)) {
          return lap.laps.flatMap((l) => ({
            name: l.original.name,
            time: l.original.moving_time,
            distance: l.bislett_distance,
            estimatedRounds: l.estimatedRounds,
            pacePerKm: l.pacePerKm,
            speedKmh: l.speedKmh,
            isEstimated: l.confidence !== "high",
          }))
        } else {
          return [
            {
              name: lap.original.name,
              time: lap.original.moving_time,
              distance: lap.bislett_distance,
              estimatedRounds: lap.estimatedRounds,
              pacePerKm: lap.pacePerKm,
              speedKmh: lap.speedKmh,
              isEstimated: lap.confidence !== "high",
            },
          ]
        }
      }),
    })

    setImportedIds(new Set([...importedIds, activity.id]))
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString("nb-NO", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const formatPace = (secondsPerKm: number) => {
    const mins = Math.floor(secondsPerKm / 60)
    const secs = Math.round(secondsPerKm % 60)
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const formatDistance = (meters: number) => {
    return (meters / 1000).toFixed(2)
  }

  if (!isConnected) {
    return (
      <div className="mb-6 rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fc4c02]/10">
            <svg viewBox="0 0 24 24" className="h-8 w-8 fill-[#fc4c02]">
              <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
            </svg>
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Koble til Strava</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Importer aktiviteter direkte fra Strava for å beregne pace fra Bislett-økter
            </p>
          </div>
          <div className="w-full rounded-xl bg-amber-500/10 border border-amber-500/30 p-4">
            <div className="flex items-start gap-3">
              <span className="text-2xl">#</span>
              <div className="text-left">
                <p className="font-semibold text-amber-600 dark:text-amber-400">Viktig: Merk aktiviteten din</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  For at økten skal vises her, må du legge til{" "}
                  <code className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-amber-600 dark:text-amber-400">
                    #bi200
                  </code>{" "}
                  i <strong>aktivitetsnavnet</strong> på Strava (f.eks. &quot;Intervaller #bi200&quot;).
                </p>
              </div>
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button
            onClick={connectToStrava}
            disabled={!stravaAuthUrl || isLoading}
            className="bg-[#fc4c02] text-white hover:bg-[#e34402]"
          >
            {isLoading ? (
              <>
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                Venter på Strava...
              </>
            ) : !stravaAuthUrl ? (
              <>
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                Forbereder...
              </>
            ) : (
              <>
                <ExternalLink className="mr-2 h-4 w-4" />
                Koble til Strava
              </>
            )}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mb-6 space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-[#fc4c02]/30 bg-[#fc4c02]/5 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#fc4c02]/20">
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-[#fc4c02]">
              <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">
              {isTestMode ? "Strava (Test-modus)" : "Strava tilkoblet"}
            </p>
            <p className="text-xs text-muted-foreground">{activities.length} løpeaktiviteter funnet</p>
          </div>
        </div>
        <div className="flex gap-2">
          {!isTestMode && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const token = sessionStorage.getItem("strava_access_token")
                if (token) fetchActivities(token, true)
              }}
              disabled={isLoading}
              title="Hent nye aktiviteter fra Strava"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              disconnect()
              setIsTestMode(false)
            }}
          >
            {isTestMode ? "Avslutt test" : "Koble fra"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : activities.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Calendar className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="font-medium text-foreground">Ingen løpeøkter funnet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Prøv å oppdatere eller sjekk at du har løpeaktiviteter på Strava.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Siste {activities.length} løpeøkter - velg en for å importere
          </p>
          <div className="space-y-2">
            {activities.map((activity) => (
              <div key={activity.id} className="overflow-hidden rounded-xl border border-border bg-card">
                <button
                  onClick={() => selectActivity(activity.id)}
                  className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-muted/30"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">{activity.name}</span>
                      {importedIds.has(activity.id) && (
                        <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                          Importert
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDate(activity.start_date_local)}
                      </span>
                      <span>{formatDistance(activity.distance)} km</span>
                      <span>{formatTime(activity.moving_time)}</span>
                    </div>
                  </div>
                  <div className="ml-3 flex items-center gap-2">
                    {expandedActivity === activity.id ? (
                      <ChevronUp className="h-5 w-5 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                </button>

                {expandedActivity === activity.id && (
                  <div className="border-t border-border bg-muted/20 p-4">
                    {loadingLaps === activity.id ? (
                      <div className="flex items-center justify-center py-4">
                        <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
                      </div>
                    ) : activityLaps[activity.id] ? (
                      <div className="space-y-3">
                        <div className="space-y-2">
                          {(() => {
                            const groupedItems = groupConsecutiveWorkLaps(activityLaps[activity.id])
                            let lapCounter = 0

                            return groupedItems.map((item, groupIndex) => {
                              if (isLapGroup(item)) {
                                // Render gruppe med flere laps
                                const startLapNumber = lapCounter + 1
                                lapCounter += item.laps.length

                                return (
                                  <div key={`group-${groupIndex}`} className="space-y-1">
                                    {/* Individual laps i gruppen */}
                                    {item.laps.map((lap, lapIndex) => (
                                      <div
                                        key={lap.original.id}
                                        className="flex items-center justify-between rounded-lg bg-card border border-border p-3"
                                      >
                                        <div className="flex items-center gap-3">
                                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500/20 text-sm font-bold text-green-500">
                                            {startLapNumber + lapIndex}
                                          </div>
                                          <div>
                                            <div className="flex items-center gap-2">
                                              <span className="font-medium text-foreground">
                                                {formatTime(lap.original.moving_time)}
                                              </span>
                                              {lap.note && (
                                                <span className="text-xs text-muted-foreground">{lap.note}</span>
                                              )}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                              {formatDistance(lap.bislett_distance)} km · {lap.estimatedRounds} runde
                                              {lap.estimatedRounds > 1 ? "r" : ""}
                                              {lap.estimatedRounds > 1 && (
                                                <span className="text-amber-500 ml-1">(antatt)</span>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                        <div className="text-right">
                                          <div className="font-mono text-sm font-semibold text-foreground">
                                            {formatPace(lap.pacePerKm)} /km
                                          </div>
                                          <div className="text-xs text-muted-foreground">
                                            {lap.speedKmh.toFixed(1)} km/t
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                    {/* Snittpace-oppsummering for gruppen */}
                                    <div className="flex items-center justify-between rounded-lg bg-green-500/5 border border-green-500/20 p-3 ml-4">
                                      <div className="flex items-center gap-3">
                                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500/30 text-sm font-bold text-green-500">
                                          Σ
                                        </div>
                                        <div>
                                          <div className="flex items-center gap-2">
                                            <span className="font-medium text-green-500">
                                              Snitt for {item.totalRounds} runder
                                            </span>
                                            {item.laps.some((l) => l.estimatedRounds > 1) && (
                                              <span className="text-xs text-muted-foreground">(inkl. estimat)</span>
                                            )}
                                          </div>
                                          <div className="text-xs text-muted-foreground">
                                            {formatTime(item.totalTime)} · {formatDistance(item.totalDistance)} km ·{" "}
                                            {item.laps.length} drag
                                          </div>
                                        </div>
                                      </div>
                                      <div className="text-right">
                                        <div className="font-mono text-sm font-semibold text-green-500">
                                          {formatPace(item.avgPacePerKm)} /km
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                          {item.avgSpeedKmh.toFixed(1)} km/t
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )
                              } else {
                                // Render enkelt lap (warmup, pause, cooldown, eller single work lap)
                                const lap = item
                                if (!lap.isWarmup && !lap.isPause && !lap.isCooldown) {
                                  lapCounter++
                                }

                                return (
                                  <div
                                    key={lap.original.id}
                                    className={`flex items-center justify-between rounded-lg p-3 ${
                                      lap.isWarmup
                                        ? "bg-amber-500/10 border border-amber-500/20"
                                        : lap.isPause
                                          ? "bg-sky-500/10 border border-sky-500/20"
                                          : lap.isCooldown
                                            ? "bg-amber-500/10 border border-amber-500/20"
                                            : "bg-green-500/10 border border-green-500/20"
                                    }`}
                                  >
                                    <div className="flex items-center gap-3">
                                      <div
                                        className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                                          lap.isWarmup
                                            ? "bg-amber-500/20 text-amber-500"
                                            : lap.isPause
                                              ? "bg-sky-500/20 text-sky-500"
                                              : lap.isCooldown
                                                ? "bg-amber-500/20 text-amber-500"
                                                : "bg-green-500/20 text-green-500"
                                        }`}
                                      >
                                        {lap.isWarmup ? (
                                          <Flame className="h-4 w-4" />
                                        ) : lap.isPause ? (
                                          <Pause className="h-4 w-4" />
                                        ) : lap.isCooldown ? (
                                          <Wind className="h-4 w-4" />
                                        ) : (
                                          lapCounter
                                        )}
                                      </div>
                                      <div>
                                        <div className="flex items-center gap-2">
                                          <span className="font-medium text-foreground">
                                            {formatTime(lap.original.moving_time)}
                                          </span>
                                          {lap.note && (
                                            <span
                                              className={`text-xs ${
                                                lap.isWarmup
                                                  ? "text-amber-500"
                                                  : lap.isPause
                                                    ? "text-sky-500"
                                                    : lap.isCooldown
                                                      ? "text-amber-500"
                                                      : "text-muted-foreground"
                                              }`}
                                            >
                                              {lap.note}
                                            </span>
                                          )}
                                        </div>
                                        {!lap.isPause && (
                                          <div className="text-xs text-muted-foreground">
                                            {lap.isWarmup || lap.isCooldown ? (
                                              `${formatDistance(lap.original.original_distance || lap.original.distance)} km (GPS)`
                                            ) : (
                                              <>
                                                {formatDistance(lap.bislett_distance)} km · {lap.estimatedRounds} runde
                                                {lap.estimatedRounds > 1 ? "r" : ""}
                                                {lap.estimatedRounds > 1 && (
                                                  <span className="text-amber-500 ml-1">(antatt)</span>
                                                )}
                                              </>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    {!lap.isPause && (
                                      <div className="text-right">
                                        <div className="font-mono text-sm font-semibold text-foreground">
                                          {formatPace(lap.pacePerKm)} /km
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                          {lap.speedKmh.toFixed(1)} km/t
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )
                              }
                            })
                          })()}
                        </div>

                        <Button onClick={() => handleImportLaps(activity)} className="w-full" variant="secondary">
                          {importedIds.has(activity.id) ? (
                            <>
                              <Check className="mr-2 h-4 w-4" />
                              Importert
                            </>
                          ) : (
                            "Importer alle laps"
                          )}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Hash className="h-3 w-3" />
            <span>
              Husk å tagge nye Bislett-økter med <span className="font-mono text-amber-500">#bi200</span> i navnet eller
              beskrivelsen
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
