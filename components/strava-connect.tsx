"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { RefreshCw, Calendar, ExternalLink, ChevronDown, ChevronUp, Plus } from "lucide-react"
import { analyzeLaps, type StravaLap, type AnalyzedLap } from "@/lib/bislett-laps-analyzer"
import { MOCK_STRAVA_LAPS, MOCK_STRAVA_ACTIVITY, MOCK_HEARTRATE_STREAM } from "@/lib/mock-strava-data"
import { LapCard, GroupSummaryCard } from "@/components/lap-card"
import { useStravaAuth } from "@/hooks/use-strava-auth"
import {
  type StravaActivity,
  type LapGroup,
  type HeartRateStream,
  type ImportedLapsData,
  isLapGroup,
} from "@/lib/strava-types"
import {
  groupConsecutiveWorkLaps,
  getHRDataForLap,
  getHRRange,
  formatDate,
  formatTime,
  formatPace,
  formatDistance,
  loadActivitiesFromCache,
  saveActivitiesToCache,
  parseActivityId,
} from "@/lib/strava-utils"

type Props = {
  onImportLaps: (data: ImportedLapsData) => void
  onLoadMockData?: () => void
}

export function StravaConnect({ onImportLaps, onLoadMockData }: Props) {
  const [activities, setActivities] = useState<StravaActivity[]>([])
  const [isLoadingActivities, setIsLoadingActivities] = useState(false)
  const [activitiesError, setActivitiesError] = useState<string | null>(null)
  const [importedIds, setImportedIds] = useState<Set<number>>(new Set())
  const [expandedActivity, setExpandedActivity] = useState<number | null>(null)
  const [activityLaps, setActivityLaps] = useState<Record<number, (AnalyzedLap | LapGroup)[]>>({})
  const [rawActivityLaps, setRawActivityLaps] = useState<Record<number, AnalyzedLap[]>>({})
  const [activityStreams, setActivityStreams] = useState<Record<number, HeartRateStream>>({})
  const [loadingLaps, setLoadingLaps] = useState<number | null>(null)
  const [isTestMode, setIsTestMode] = useState(false)
  const [specificActivityId, setSpecificActivityId] = useState("")
  const [isLoadingSpecific, setIsLoadingSpecific] = useState(false)
  const [specificError, setSpecificError] = useState<string | null>(null)

  const { getToken, refreshToken } = useStravaAuth()

  const fetchActivities = useCallback(async (token: string, forceRefresh = false, isRetry = false) => {
    if (!forceRefresh) {
      const cached = loadActivitiesFromCache()
      if (cached) {
        setActivities(cached as StravaActivity[])
        return
      }
    }

    setIsLoadingActivities(true)
    setActivitiesError(null)
    try {
      const response = await fetch("/api/strava/activities", {
        headers: { Authorization: `Bearer ${token}` },
      })

      const data = await response.json()

      // Handle token expiry - try refresh once
      if (response.status === 401 && !isRetry) {
        const newToken = await refreshToken()
        if (newToken) {
          return fetchActivities(newToken, forceRefresh, true)
        }
        throw new Error("Sesjonen utløp. Vennligst koble til på nytt.")
      }

      if (!response.ok) {
        throw new Error(data.error || "Kunne ikke hente aktiviteter")
      }

      const indoorRuns = data.filter(
        (a: StravaActivity) =>
          a.type === "Run" &&
          (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
      )

      setActivities(indoorRuns)
      saveActivitiesToCache(indoorRuns)
    } catch (err) {
      setActivitiesError(err instanceof Error ? err.message : "Noe gikk galt")
    } finally {
      setIsLoadingActivities(false)
    }
  }, [refreshToken])

  const {
    isConnected,
    isLoading: isAuthLoading,
    error: authError,
    stravaAuthUrl,
    connect,
    disconnect: authDisconnect,
  } = useStravaAuth(fetchActivities)

  const disconnect = useCallback(() => {
    authDisconnect()
    setActivities([])
    setImportedIds(new Set())
    setActivityLaps({})
    setRawActivityLaps({})
    setActivityStreams({})
    setExpandedActivity(null)
    setIsTestMode(false)
  }, [authDisconnect])

  const loadMockData = useCallback(() => {
    setIsTestMode(true)
    setActivities([MOCK_STRAVA_ACTIVITY])
    const analyzedLaps = analyzeLaps(MOCK_STRAVA_LAPS)
    const groupedLaps = groupConsecutiveWorkLaps(analyzedLaps)
    setActivityLaps({ [MOCK_STRAVA_ACTIVITY.id]: groupedLaps })
    setRawActivityLaps({ [MOCK_STRAVA_ACTIVITY.id]: analyzedLaps })
    setActivityStreams({ [MOCK_STRAVA_ACTIVITY.id]: MOCK_HEARTRATE_STREAM })
    setExpandedActivity(MOCK_STRAVA_ACTIVITY.id)
    onLoadMockData?.()
  }, [onLoadMockData])

  // Expose mock data loader for testing
  useEffect(() => {
    (window as unknown as { __loadBislettMockData?: () => void }).__loadBislettMockData = loadMockData
    return () => {
      delete (window as unknown as { __loadBislettMockData?: () => void }).__loadBislettMockData
    }
  }, [loadMockData])

  const fetchLaps = async (activityId: number, isRetry = false) => {
    let token = getToken()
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

      // Handle token expiry - try refresh once
      if (lapsResponse.status === 401 && !isRetry) {
        const newToken = await refreshToken()
        if (newToken) {
          return fetchLaps(activityId, true)
        }
        throw new Error("Sesjonen utløp. Vennligst koble til på nytt.")
      }

      if (!lapsResponse.ok) throw new Error("Kunne ikke hente laps")

      const laps: StravaLap[] = await lapsResponse.json()

      if (streamsResponse.ok) {
        const streamData: HeartRateStream = await streamsResponse.json()
        setActivityStreams((prev) => ({ ...prev, [activityId]: streamData }))
      }

      const lapsWithOriginal = laps.map((lap) => ({
        ...lap,
        original_distance: lap.distance,
      }))

      const analyzedLaps = analyzeLaps(lapsWithOriginal)
      const groupedLaps = groupConsecutiveWorkLaps(analyzedLaps)

      setActivityLaps((prev) => ({ ...prev, [activityId]: groupedLaps }))
      setRawActivityLaps((prev) => ({ ...prev, [activityId]: analyzedLaps }))
    } catch (err) {
      setActivitiesError(err instanceof Error ? err.message : "Kunne ikke hente laps")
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

  const fetchSpecificActivity = async (isRetry = false) => {
    let token = getToken()
    if (!token) {
      setSpecificError("Ikke tilkoblet Strava")
      return
    }

    const numericId = parseActivityId(specificActivityId)
    if (!numericId) {
      setSpecificError("Ugyldig ID. Bruk aktivitets-ID eller Strava-URL.")
      return
    }

    if (activities.some((a) => a.id === numericId)) {
      setSpecificError("Denne aktiviteten er allerede i listen")
      setExpandedActivity(numericId)
      return
    }

    setIsLoadingSpecific(true)
    setSpecificError(null)

    try {
      const response = await fetch(`/api/strava/activity/${numericId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      const data = await response.json()

      // Handle token expiry - try refresh once
      if (response.status === 401 && !isRetry) {
        const newToken = await refreshToken()
        if (newToken) {
          return fetchSpecificActivity(true)
        }
        throw new Error("Sesjonen utløp. Vennligst koble til på nytt.")
      }

      if (!response.ok) throw new Error(data.error || "Kunne ikke hente aktivitet")

      setActivities((prev) => [data, ...prev])
      setSpecificActivityId("")
      setExpandedActivity(numericId)
      await fetchLaps(numericId)
    } catch (err) {
      setSpecificError(err instanceof Error ? err.message : "Noe gikk galt")
    } finally {
      setIsLoadingSpecific(false)
    }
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
        }
        return [{
          name: lap.original.name,
          time: lap.original.moving_time,
          distance: lap.bislett_distance,
          estimatedRounds: lap.estimatedRounds,
          pacePerKm: lap.pacePerKm,
          speedKmh: lap.speedKmh,
          isEstimated: lap.confidence !== "high",
          avgHeartRate: lap.avgHeartRate,
          maxHeartRate: lap.maxHeartRate,
        }]
      }),
    })

    setImportedIds(new Set([...importedIds, activity.id]))
  }

  const error = authError || activitiesError
  const isLoading = isAuthLoading || isLoadingActivities

  // Not connected view
  if (!isConnected && !isTestMode) {
    return (
      <div className="mb-6 rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fc4c02]/10">
            <StravaLogo className="h-8 w-8" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Koble til Strava</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Importer aktiviteter direkte fra Strava for å beregne pace fra Bislett-økter
            </p>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button
            onClick={connect}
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

          <div className="mt-4 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground/80">Forutsetning:</p>
            <p className="mt-0.5">Kalkulatoren forutsetter at du lapper hver runde (546,5 m). Hvis du glemmer å lappe, estimeres antall runder basert på tid.</p>
          </div>
        </div>
      </div>
    )
  }

  // Connected view
  return (
    <div className="mb-6 space-y-4">
      <ConnectionHeader
        isTestMode={isTestMode}
        activitiesCount={activities.length}
        isLoading={isLoading}
        onRefresh={() => {
          const token = getToken()
          if (token) fetchActivities(token, true)
        }}
        onDisconnect={() => {
          disconnect()
          setIsTestMode(false)
        }}
      />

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
        <EmptyState />
      ) : (
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-foreground">Dine økter</h3>

          {activities.map((activity) => (
            <ActivityCard
              key={activity.id}
              activity={activity}
              isExpanded={expandedActivity === activity.id}
              isImported={importedIds.has(activity.id)}
              isLoadingLaps={loadingLaps === activity.id}
              laps={activityLaps[activity.id]}
              stream={activityStreams[activity.id]}
              onSelect={() => selectActivity(activity.id)}
              onImport={() => handleImportLaps(activity)}
            />
          ))}

          <AddSpecificActivity
            value={specificActivityId}
            onChange={(v) => {
              setSpecificActivityId(v)
              setSpecificError(null)
            }}
            onSubmit={fetchSpecificActivity}
            isLoading={isLoadingSpecific}
            error={specificError}
          />

          <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground/80">Forutsetning:</p>
            <p className="mt-0.5">Kalkulatoren forutsetter at du lapper hver runde (546,5 m). Hvis du glemmer å lappe, estimeres antall runder basert på tid.</p>
          </div>
        </div>
      )}
    </div>
  )
}

// Sub-components
function StravaLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`fill-[#fc4c02] ${className}`}>
      <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
    </svg>
  )
}

function ConnectionHeader({
  isTestMode,
  activitiesCount,
  isLoading,
  onRefresh,
  onDisconnect,
}: {
  isTestMode: boolean
  activitiesCount: number
  isLoading: boolean
  onRefresh: () => void
  onDisconnect: () => void
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-[#fc4c02]/30 bg-[#fc4c02]/5 p-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#fc4c02]/20">
          <StravaLogo className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">
            {isTestMode ? "Strava (Test-modus)" : "Strava tilkoblet"}
          </p>
          <p className="text-xs text-muted-foreground">{activitiesCount} løpeaktiviteter funnet</p>
        </div>
      </div>
      <div className="flex gap-2">
        {!isTestMode && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onRefresh}
            disabled={isLoading}
            title="Hent nye aktiviteter fra Strava"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onDisconnect}>
          {isTestMode ? "Avslutt test" : "Koble fra"}
        </Button>
      </div>
    </div>
  )
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-border bg-card p-6 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <Calendar className="h-6 w-6 text-muted-foreground" />
      </div>
      <p className="font-medium text-foreground">Ingen løpeøkter funnet</p>
      <p className="mt-2 text-sm text-muted-foreground">
        Prøv å oppdatere eller sjekk at du har løpeaktiviteter på Strava.
      </p>
    </div>
  )
}

function AddSpecificActivity({
  value,
  onChange,
  onSubmit,
  isLoading,
  error,
}: {
  value: string
  onChange: (v: string) => void
  onSubmit: () => void
  isLoading: boolean
  error: string | null
}) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/50 p-3">
      <p className="mb-2 text-xs font-medium text-muted-foreground">
        Finner ikke økten din? Legg til manuelt
      </p>
      <div className="flex gap-2">
        <Input
          type="text"
          placeholder="Aktivitets-ID eller Strava-URL"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSubmit()}
          className="h-9 flex-1 text-sm"
        />
        <Button
          size="sm"
          variant="outline"
          onClick={onSubmit}
          disabled={isLoading || !value.trim()}
          className="h-9 bg-transparent"
        >
          {isLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
      <p className="mt-2 text-[10px] text-muted-foreground">
        Finn ID-en i Strava-URLen, f.eks. strava.com/activities/<strong>123456789</strong>
      </p>
    </div>
  )
}

function ActivityCard({
  activity,
  isExpanded,
  isImported,
  isLoadingLaps,
  laps,
  stream,
  onSelect,
  onImport,
}: {
  activity: StravaActivity
  isExpanded: boolean
  isImported: boolean
  isLoadingLaps: boolean
  laps?: (AnalyzedLap | LapGroup)[]
  stream?: HeartRateStream
  onSelect: () => void
  onImport: () => void
}) {
  return (
    <div
      className={`rounded-xl border transition-all ${
        isExpanded ? "border-primary/50 bg-primary/5" : "border-border bg-card hover:border-primary/30"
      }`}
    >
      <button
        onClick={onSelect}
        className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-muted/30"
      >
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">{activity.name}</span>
            {isImported && (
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
          {isExpanded ? (
            <ChevronUp className="h-5 w-5 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-5 w-5 text-muted-foreground" />
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-border p-4">
          {isLoadingLaps ? (
            <div className="flex items-center justify-center py-4">
              <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : laps ? (
            <ActivityLaps laps={laps} stream={stream} />
          ) : null}
        </div>
      )}
    </div>
  )
}

function ActivityLaps({
  laps,
  stream,
}: {
  laps: (AnalyzedLap | LapGroup)[]
  stream?: HeartRateStream
}) {
  const { minHR, maxHR } = getHRRange(laps)
  let lapCounter = 0

  return (
    <div className="space-y-2">
      {laps.map((item, index) => {
        if (isLapGroup(item)) {
          const startLapNumber = lapCounter + 1
          lapCounter += item.laps.length

          return (
            <div key={`group-${index}`} className="space-y-1">
              {item.laps.map((lap, lapIndex) => {
                const hrData = getHRDataForLap(stream, lap.original.start_index, lap.original.end_index)
                return (
                  <LapCard
                    key={lap.original.id}
                    lap={lap}
                    lapNumber={startLapNumber + lapIndex}
                    minHR={minHR}
                    maxHR={maxHR}
                    formatTime={formatTime}
                    formatDistance={formatDistance}
                    formatPace={formatPace}
                    heartrateData={hrData}
                  />
                )
              })}
              <GroupSummaryCard
                totalRounds={item.totalRounds}
                totalTime={item.totalTime}
                totalDistance={item.totalDistance}
                lapCount={item.laps.length}
                avgPacePerKm={item.avgPacePerKm}
                avgSpeedKmh={item.avgSpeedKmh}
                hasEstimates={item.laps.some((l) => l.estimatedRounds > 1)}
                minHR={minHR}
                maxHR={maxHR}
                formatTime={formatTime}
                formatDistance={formatDistance}
                formatPace={formatPace}
              />
            </div>
          )
        }

        if (!item.isWarmup && !item.isPause && !item.isCooldown) {
          lapCounter++
        }

        const hrData = getHRDataForLap(stream, item.original.start_index, item.original.end_index)

        return (
          <LapCard
            key={item.original.id}
            lap={item}
            lapNumber={!item.isWarmup && !item.isPause && !item.isCooldown ? lapCounter : undefined}
            minHR={minHR}
            maxHR={maxHR}
            formatTime={formatTime}
            formatDistance={formatDistance}
            formatPace={formatPace}
            heartrateData={hrData}
          />
        )
      })}
    </div>
  )
}
