"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { RefreshCw, Check, Calendar, ExternalLink, ChevronDown, ChevronUp, Hash } from "lucide-react"
import { analyzeLaps, type StravaLap, type AnalyzedLap } from "@/lib/bislett-laps-analyzer"
import { MOCK_STRAVA_LAPS, MOCK_STRAVA_ACTIVITY } from "@/lib/mock-strava-data"
import { LapCard, GroupSummaryCard } from "@/components/lap-card"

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
  avgHeartRate?: number
  maxHeartRate?: number
}

function groupConsecutiveWorkLaps(laps: AnalyzedLap[]): (AnalyzedLap | LapGroup)[] {
  const result: (AnalyzedLap | LapGroup)[] = []
  let currentGroup: AnalyzedLap[] = []

  for (const lap of laps) {
    const isWorkLap = !lap.isWarmup && !lap.isPause && !lap.isCooldown

    if (isWorkLap) {
      currentGroup.push(lap)
    } else {
      if (currentGroup.length > 0) {
        if (currentGroup.length > 1) {
          const totalTime = currentGroup.reduce((sum, l) => sum + l.original.moving_time, 0)
          const totalDistance = currentGroup.reduce((sum, l) => sum + l.bislett_distance, 0)
          const totalRounds = currentGroup.reduce((sum, l) => sum + l.estimatedRounds, 0)
          const avgPacePerKm = totalTime / (totalDistance / 1000)
          const avgSpeedKmh = totalDistance / 1000 / (totalTime / 3600)
          const lapsWithHR = currentGroup.filter((l) => l.avgHeartRate)
          const avgHeartRate =
            lapsWithHR.length > 0
              ? Math.round(lapsWithHR.reduce((sum, l) => sum + (l.avgHeartRate || 0), 0) / lapsWithHR.length)
              : undefined
          const maxHeartRate =
            lapsWithHR.length > 0 ? Math.max(...lapsWithHR.map((l) => l.maxHeartRate || 0)) : undefined

          result.push({
            laps: currentGroup,
            totalTime,
            totalDistance,
            totalRounds,
            avgPacePerKm,
            avgSpeedKmh,
            avgHeartRate,
            maxHeartRate,
          })
        } else {
          result.push(currentGroup[0])
        }
        currentGroup = []
      }
      result.push(lap)
    }
  }

  if (currentGroup.length > 0) {
    if (currentGroup.length > 1) {
      const totalTime = currentGroup.reduce((sum, l) => sum + l.original.moving_time, 0)
      const totalDistance = currentGroup.reduce((sum, l) => sum + l.bislett_distance, 0)
      const totalRounds = currentGroup.reduce((sum, l) => sum + l.estimatedRounds, 0)
      const avgPacePerKm = totalTime / (totalDistance / 1000)
      const avgSpeedKmh = totalDistance / 1000 / (totalTime / 3600)
      const lapsWithHR = currentGroup.filter((l) => l.avgHeartRate)
      const avgHeartRate =
        lapsWithHR.length > 0
          ? Math.round(lapsWithHR.reduce((sum, l) => sum + (l.avgHeartRate || 0), 0) / lapsWithHR.length)
          : undefined
      const maxHeartRate = lapsWithHR.length > 0 ? Math.max(...lapsWithHR.map((l) => l.maxHeartRate || 0)) : undefined

      result.push({
        laps: currentGroup,
        totalTime,
        totalDistance,
        totalRounds,
        avgPacePerKm,
        avgSpeedKmh,
        avgHeartRate,
        maxHeartRate,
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
      avgHeartRate?: number
      maxHeartRate?: number
    }>
  }) => void
  onLoadMockData?: () => void
}

type HeartRateStream = {
  heartrate: number[] | null
  time: number[] | null
}

function HeartRateTimeline({
  stream,
  lapStartTimes,
  laps,
}: {
  stream: HeartRateStream
  lapStartTimes: number[]
  laps: (AnalyzedLap | LapGroup)[]
}) {
  if (!stream.heartrate || !stream.time || stream.heartrate.length === 0) {
    return null
  }

  const hrData = stream.heartrate
  const timeData = stream.time
  const minHR = Math.min(...hrData)
  const maxHR = Math.max(...hrData)
  const totalTime = timeData[timeData.length - 1]

  // Lag gradient basert på heartrate data
  const getHRColor = (hr: number) => {
    const normalized = (hr - minHR) / (maxHR - minHR)
    // Fra grønn (lav) via gul til rød (høy)
    if (normalized < 0.5) {
      const g = Math.round(200 + normalized * 55)
      const r = Math.round(normalized * 2 * 255)
      return `rgb(${r}, ${g}, 100)`
    } else {
      const r = 255
      const g = Math.round(255 - (normalized - 0.5) * 2 * 200)
      return `rgb(${r}, ${g}, 80)`
    }
  }

  // Samle HR-verdier i segmenter for bedre ytelse
  const segments = 100
  const segmentSize = Math.ceil(hrData.length / segments)
  const segmentData: { hr: number; time: number }[] = []

  for (let i = 0; i < segments; i++) {
    const start = i * segmentSize
    const end = Math.min(start + segmentSize, hrData.length)
    const segmentHRs = hrData.slice(start, end)
    const avgHR = segmentHRs.reduce((a, b) => a + b, 0) / segmentHRs.length
    const avgTime = (timeData[start] + timeData[Math.min(end - 1, timeData.length - 1)]) / 2
    segmentData.push({ hr: avgHR, time: avgTime })
  }

  return (
    <div className="mt-4 rounded-xl bg-card/50 border border-border p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-muted-foreground">Puls over tid</span>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{Math.round(minHR)} bpm</span>
          <div
            className="w-16 h-2 rounded-full"
            style={{
              background: `linear-gradient(to right, rgb(100, 200, 100), rgb(255, 200, 80), rgb(255, 80, 80))`,
            }}
          />
          <span>{Math.round(maxHR)} bpm</span>
        </div>
      </div>

      {/* Heartrate stripe */}
      <div className="relative h-8 rounded-lg overflow-hidden flex">
        {segmentData.map((seg, i) => (
          <div
            key={i}
            className="h-full flex-1"
            style={{ backgroundColor: getHRColor(seg.hr) }}
            title={`${Math.round(seg.hr)} bpm`}
          />
        ))}
      </div>

      {/* Lap markers */}
      <div className="relative h-4 mt-1">
        {lapStartTimes.slice(1).map((startTime, i) => {
          const position = (startTime / totalTime) * 100
          return (
            <div key={i} className="absolute top-0 w-px h-full bg-foreground/30" style={{ left: `${position}%` }}>
              <span className="absolute -top-0 left-1 text-[9px] text-muted-foreground">{i + 2}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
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
  const [activityStreams, setActivityStreams] = useState<Record<number, HeartRateStream>>({})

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
      const [lapsResponse, streamsResponse] = await Promise.all([
        fetch(`/api/strava/activities/${activityId}/laps`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`/api/strava/activities/${activityId}/streams`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ])

      if (!lapsResponse.ok) {
        throw new Error("Kunne ikke hente laps")
      }

      const laps: StravaLap[] = await lapsResponse.json()

      if (streamsResponse.ok) {
        const streamData: HeartRateStream = await streamsResponse.json()
        setActivityStreams((prev) => ({
          ...prev,
          [activityId]: streamData,
        }))
      }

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
        fetchActivities(token)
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

    const warmupLap = laps.find((l) => !isLapGroup(l) && l.isWarmup) as AnalyzedLap | undefined
    const workLaps = laps.filter((l) => isLapGroup(l) || !l.isWarmup)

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
          return lap.laps.map((l) => ({
            name: l.original.name,
            time: l.original.moving_time,
            distance: l.bislett_distance,
            estimatedRounds: l.estimatedRounds,
            pacePerKm: l.pacePerKm,
            speedKmh: l.speedKmh,
            isEstimated: l.confidence !== "high",
            avgHeartRate: l.avgHeartRate,
            maxHeartRate: l.maxHeartRate,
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
              avgHeartRate: lap.avgHeartRate,
              maxHeartRate: lap.maxHeartRate,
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

  const getHRRange = (laps: (AnalyzedLap | LapGroup)[]): { minHR: number; maxHR: number } => {
    let minHR = Number.POSITIVE_INFINITY
    let maxHR = 0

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

    if (minHR === Number.POSITIVE_INFINITY) minHR = 100
    if (maxHR === 0) maxHR = 200
    minHR = Math.max(60, minHR - 10)

    return { minHR, maxHR }
  }

  const getLapStartTimes = (laps: (AnalyzedLap | LapGroup)[]): number[] => {
    const times: number[] = [0]
    let cumulative = 0

    for (const item of laps) {
      if (isLapGroup(item)) {
        for (const lap of item.laps) {
          cumulative += lap.original.moving_time
          times.push(cumulative)
        }
      } else {
        cumulative += item.original.moving_time
        times.push(cumulative)
      }
    }

    return times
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
        <div className="space-y-3">
          {activities.map((activity) => (
            <div
              key={activity.id}
              className={`rounded-xl border transition-all ${
                expandedActivity === activity.id
                  ? "border-primary/50 bg-primary/5"
                  : "border-border bg-card hover:border-primary/30"
              }`}
            >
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

              {expandedActivity === activity.id && activityLaps[activity.id] && (
                <div className="border-t border-border p-4">
                  {activityStreams[activity.id] && (
                    <HeartRateTimeline
                      stream={activityStreams[activity.id]}
                      lapStartTimes={getLapStartTimes(activityLaps[activity.id])}
                      laps={activityLaps[activity.id]}
                    />
                  )}

                  <div className="space-y-3">
                    <div className="space-y-2">
                      {(() => {
                        let lapCounter = 0

                        return activityLaps[activity.id].map((item, index) => {
                          if (isLapGroup(item)) {
                            const startLapNumber = lapCounter + 1
                            lapCounter += item.laps.length

                            return (
                              <div key={`group-${index}`} className="space-y-1">
                                {item.laps.map((lap, lapIndex) => (
                                  <LapCard
                                    key={lap.original.id}
                                    lap={lap}
                                    lapNumber={startLapNumber + lapIndex}
                                    minHR={getHRRange(activityLaps[activity.id]).minHR}
                                    maxHR={getHRRange(activityLaps[activity.id]).maxHR}
                                    formatTime={formatTime}
                                    formatDistance={formatDistance}
                                    formatPace={formatPace}
                                  />
                                ))}
                                <GroupSummaryCard
                                  totalRounds={item.totalRounds}
                                  totalTime={item.totalTime}
                                  totalDistance={item.totalDistance}
                                  lapCount={item.laps.length}
                                  avgPacePerKm={item.avgPacePerKm}
                                  avgSpeedKmh={item.avgSpeedKmh}
                                  avgHeartRate={item.avgHeartRate}
                                  maxHeartRate={item.maxHeartRate}
                                  hasEstimates={item.laps.some((l) => l.estimatedRounds > 1)}
                                  minHR={getHRRange(activityLaps[activity.id]).minHR}
                                  maxHR={getHRRange(activityLaps[activity.id]).maxHR}
                                  formatTime={formatTime}
                                  formatDistance={formatDistance}
                                  formatPace={formatPace}
                                />
                              </div>
                            )
                          } else {
                            if (!item.isWarmup && !item.isPause && !item.isCooldown) {
                              lapCounter++
                            }

                            return (
                              <LapCard
                                key={item.original.id}
                                lap={item}
                                lapNumber={!item.isWarmup && !item.isPause && !item.isCooldown ? lapCounter : undefined}
                                minHR={getHRRange(activityLaps[activity.id]).minHR}
                                maxHR={getHRRange(activityLaps[activity.id]).maxHR}
                                formatTime={formatTime}
                                formatDistance={formatDistance}
                                formatPace={formatPace}
                              />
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
                </div>
              )}
            </div>
          ))}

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
