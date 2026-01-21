"use client"

import { useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  RefreshCw,
  Calendar,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Plus,
  Save,
  Calculator,
  Tag,
  X,
  Check,
} from "lucide-react"
import { analyzeLaps, type StravaLap, type AnalyzedLap } from "@/lib/bislett-laps-analyzer"
import { MOCK_STRAVA_LAPS, MOCK_STRAVA_ACTIVITY, MOCK_HEARTRATE_STREAM } from "@/lib/mock-strava-data"
import { LapCard, GroupSummaryCard } from "@/components/lap-card"
import { useStravaAuth } from "@/hooks/use-strava-auth"
import { useSessionStore } from "@/hooks/use-session-store"
import {
  type StravaActivity,
  type LapGroup,
  type HeartRateStream,
  isLapGroup,
} from "@/lib/strava-types"
import type { SessionCategory, SessionLabel, SessionLap } from "@/lib/session-types"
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
  clearActivitiesCache,
} from "@/lib/strava-utils"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import Link from "next/link"

export function WorkoutsDashboard() {
  const [activities, setActivities] = useState<StravaActivity[]>([])
  const [isLoadingActivities, setIsLoadingActivities] = useState(false)
  const [activitiesError, setActivitiesError] = useState<string | null>(null)
  const [expandedActivity, setExpandedActivity] = useState<number | null>(null)
  const [activityLaps, setActivityLaps] = useState<Record<number, (AnalyzedLap | LapGroup)[]>>({})
  const [rawActivityLaps, setRawActivityLaps] = useState<Record<number, AnalyzedLap[]>>({})
  const [activityStreams, setActivityStreams] = useState<Record<number, HeartRateStream>>({})
  const [loadingLaps, setLoadingLaps] = useState<number | null>(null)
  const [isTestMode, setIsTestMode] = useState(false)
  const [specificActivityId, setSpecificActivityId] = useState("")
  const [isLoadingSpecific, setIsLoadingSpecific] = useState(false)
  const [specificError, setSpecificError] = useState<string | null>(null)
  const [expandedBislett, setExpandedBislett] = useState<number | null>(null)

  // Session saving state
  const [savingActivity, setSavingActivity] = useState<number | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<SessionCategory | null>(null)
  const [selectedLabels, setSelectedLabels] = useState<SessionLabel[]>([])
  const [newCategoryName, setNewCategoryName] = useState("")
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [labelsOpen, setLabelsOpen] = useState(false)

  const {
    categories,
    labels,
    addCategory,
    addSession,
    isActivitySaved,
    isLoaded: storeLoaded,
  } = useSessionStore()

  const fetchActivities = useCallback(async (forceRefresh = false) => {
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
      const response = await fetch("/api/strava/activities")
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Kunne ikke hente aktiviteter")
      }

      const runs = data.filter(
        (a: StravaActivity) =>
          a.type === "Run" &&
          (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
      )

      setActivities(runs)
      saveActivitiesToCache(runs)
    } catch (err) {
      setActivitiesError(err instanceof Error ? err.message : "Noe gikk galt")
    } finally {
      setIsLoadingActivities(false)
    }
  }, [])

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
    clearActivitiesCache()
    setActivities([])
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
  }, [])

  const fetchLaps = async (activityId: number) => {
    setLoadingLaps(activityId)
    try {
      const [lapsResponse, streamsResponse] = await Promise.all([
        fetch(`/api/strava/activities/${activityId}/laps`),
        fetch(`/api/strava/activities/${activityId}/streams`),
      ])

      if (!lapsResponse.ok) {
        const data = await lapsResponse.json()
        throw new Error(data.error || "Kunne ikke hente laps")
      }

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
    if (expandedActivity === activityId) {
      setExpandedActivity(null)
    } else {
      setExpandedActivity(activityId)
      if (!activityLaps[activityId]) {
        await fetchLaps(activityId)
      }
    }
  }

  const fetchSpecificActivity = async () => {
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
      const response = await fetch(`/api/strava/activity/${numericId}`)
      const data = await response.json()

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

  const startSaving = (activityId: number) => {
    setSavingActivity(activityId)
    setSelectedCategory(null)
    setSelectedLabels([])
    setNewCategoryName("")
  }

  const cancelSaving = () => {
    setSavingActivity(null)
    setSelectedCategory(null)
    setSelectedLabels([])
    setNewCategoryName("")
  }

  const handleSaveSession = (activity: StravaActivity) => {
    if (!selectedCategory) return

    const laps = rawActivityLaps[activity.id] || []
    const workLaps = laps.filter((l) => !l.isWarmup && !l.isPause && !l.isCooldown)

    const sessionLaps: SessionLap[] = workLaps.map((lap, index) => ({
      lapNumber: index + 1,
      time: lap.original.moving_time,
      distance: lap.bislett_distance || lap.original.distance,
      pace: lap.pacePerKm,
      avgHeartRate: lap.avgHeartRate,
      maxHeartRate: lap.maxHeartRate,
      isEstimated: lap.confidence !== "high",
    }))

    const totalDistance = sessionLaps.reduce((sum, l) => sum + l.distance, 0)
    const totalTime = sessionLaps.reduce((sum, l) => sum + l.time, 0)
    const avgPace = totalTime / (totalDistance / 1000)

    addSession({
      stravaActivityId: activity.id,
      activityName: activity.name,
      categoryId: selectedCategory.id,
      category: selectedCategory,
      labels: selectedLabels,
      date: activity.start_date_local,
      totalDistance,
      totalTime,
      avgPace,
      laps: sessionLaps,
    })

    cancelSaving()
  }

  const handleCreateCategory = () => {
    if (!newCategoryName.trim()) return
    const newCategory = addCategory(newCategoryName)
    setSelectedCategory(newCategory)
    setNewCategoryName("")
    setCategoryOpen(false)
  }

  const toggleLabel = (label: SessionLabel) => {
    setSelectedLabels((prev) =>
      prev.some((l) => l.id === label.id) ? prev.filter((l) => l.id !== label.id) : [...prev, label],
    )
  }

  const error = authError || activitiesError
  const isLoading = isAuthLoading || isLoadingActivities

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-2xl lg:max-w-4xl">
        {/* Header */}
        <div className="mb-8">
          <h1 className="mb-2 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            Mine treningsøkter
          </h1>
          <p className="text-muted-foreground">
            Hent økter fra Strava, lagre dem med kategorier og labels for å sammenligne over tid
          </p>
        </div>

        {/* Quick Links */}
        <div className="mb-6 flex flex-wrap gap-2">
          <Link href="/bislett">
            <Button variant="outline" size="sm" className="bg-transparent">
              <Calculator className="mr-2 h-4 w-4" />
              Beregn rundetider for Bislett
            </Button>
          </Link>
        </div>

        {/* Not connected view */}
        {!isConnected && !isTestMode ? (
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fc4c02]/10">
                <StravaLogo className="h-8 w-8" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Koble til Strava</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Hent dine løpeøkter direkte fra Strava for å lagre og sammenligne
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

              <button
                onClick={loadMockData}
                className="text-xs text-muted-foreground hover:text-foreground underline"
              >
                Eller test med eksempeldata
              </button>
            </div>
          </div>
        ) : (
          /* Connected view */
          <div className="space-y-4">
            <ConnectionHeader
              isTestMode={isTestMode}
              activitiesCount={activities.length}
              isLoading={isLoading}
              onRefresh={() => fetchActivities(true)}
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

                {activities.map((activity) => {
                  const isSaved = storeLoaded && isActivitySaved(activity.id)
                  const isSaving = savingActivity === activity.id
                  const isExpanded = expandedActivity === activity.id
                  const laps = activityLaps[activity.id]
                  const stream = activityStreams[activity.id]

                  return (
                    <div
                      key={activity.id}
                      className={`rounded-xl border transition-all ${
                        isExpanded ? "border-primary/50 bg-primary/5" : "border-border bg-card hover:border-primary/30"
                      }`}
                    >
                      <button
                        onClick={() => selectActivity(activity.id)}
                        className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-muted/30"
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-foreground">{activity.name}</span>
                            {isSaved && (
                              <span className="rounded bg-green-500/20 px-1.5 py-0.5 text-[10px] font-medium text-green-500">
                                Lagret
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
                        <div className="border-t border-border p-4 space-y-4">
                          {loadingLaps === activity.id ? (
                            <div className="flex items-center justify-center py-4">
                              <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
                            </div>
                          ) : (
                            <>
                              {/* Action buttons */}
                              <div className="flex flex-wrap gap-2">
                                {!isSaved && !isSaving && (
                                  <Button
                                    size="sm"
                                    onClick={() => startSaving(activity.id)}
                                    className="gap-2"
                                  >
                                    <Save className="h-4 w-4" />
                                    Lagre økt
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setExpandedBislett(expandedBislett === activity.id ? null : activity.id)
                                  }
                                  className="gap-2 bg-transparent"
                                >
                                  <Calculator className="h-4 w-4" />
                                  {expandedBislett === activity.id ? "Skjul" : "Beregn"} Bislett-tider
                                </Button>
                              </div>

                              {/* Saving form */}
                              {isSaving && (
                                <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-4">
                                  <div className="flex items-center justify-between">
                                    <h4 className="font-medium text-foreground">Lagre økt</h4>
                                    <Button variant="ghost" size="sm" onClick={cancelSaving}>
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>

                                  {/* Category selector */}
                                  <div className="space-y-2">
                                    <label className="text-sm font-medium text-foreground">
                                      Kategori *
                                    </label>
                                    <Popover open={categoryOpen} onOpenChange={setCategoryOpen}>
                                      <PopoverTrigger asChild>
                                        <Button
                                          variant="outline"
                                          role="combobox"
                                          className="w-full justify-between bg-transparent"
                                        >
                                          {selectedCategory?.name || "Velg kategori..."}
                                          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                      </PopoverTrigger>
                                      <PopoverContent className="w-full p-0" align="start">
                                        <Command>
                                          <CommandInput placeholder="Søk eller opprett kategori..." />
                                          <CommandList>
                                            <CommandEmpty>
                                              <div className="p-2">
                                                <Input
                                                  placeholder="Ny kategori (f.eks. 6 x 6 min)"
                                                  value={newCategoryName}
                                                  onChange={(e) => setNewCategoryName(e.target.value)}
                                                  onKeyDown={(e) => e.key === "Enter" && handleCreateCategory()}
                                                />
                                                <Button
                                                  size="sm"
                                                  onClick={handleCreateCategory}
                                                  className="mt-2 w-full"
                                                  disabled={!newCategoryName.trim()}
                                                >
                                                  <Plus className="mr-2 h-4 w-4" />
                                                  Opprett kategori
                                                </Button>
                                              </div>
                                            </CommandEmpty>
                                            <CommandGroup>
                                              {categories.map((cat) => (
                                                <CommandItem
                                                  key={cat.id}
                                                  value={cat.name}
                                                  onSelect={() => {
                                                    setSelectedCategory(cat)
                                                    setCategoryOpen(false)
                                                  }}
                                                >
                                                  <Check
                                                    className={`mr-2 h-4 w-4 ${
                                                      selectedCategory?.id === cat.id ? "opacity-100" : "opacity-0"
                                                    }`}
                                                  />
                                                  {cat.name}
                                                </CommandItem>
                                              ))}
                                            </CommandGroup>
                                          </CommandList>
                                        </Command>
                                      </PopoverContent>
                                    </Popover>
                                  </div>

                                  {/* Labels selector */}
                                  <div className="space-y-2">
                                    <label className="text-sm font-medium text-foreground">
                                      Labels (valgfritt)
                                    </label>
                                    <div className="flex flex-wrap gap-2">
                                      {labels.map((label) => {
                                        const isSelected = selectedLabels.some((l) => l.id === label.id)
                                        return (
                                          <button
                                            key={label.id}
                                            onClick={() => toggleLabel(label)}
                                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                                              isSelected
                                                ? "bg-primary text-primary-foreground"
                                                : "bg-muted text-muted-foreground hover:bg-muted/80"
                                            }`}
                                          >
                                            <Tag className="h-3 w-3" />
                                            {label.name}
                                          </button>
                                        )
                                      })}
                                    </div>
                                  </div>

                                  <Button
                                    onClick={() => handleSaveSession(activity)}
                                    disabled={!selectedCategory}
                                    className="w-full"
                                  >
                                    <Save className="mr-2 h-4 w-4" />
                                    Lagre økt
                                  </Button>
                                </div>
                              )}

                              {/* Bislett calculation */}
                              {expandedBislett === activity.id && laps && (
                                <div className="rounded-lg border border-border bg-muted/30 p-4">
                                  <h4 className="mb-3 text-sm font-medium text-foreground">
                                    Bislett-beregning (546,5 m/runde)
                                  </h4>
                                  <ActivityLaps laps={laps} stream={stream} />
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}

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
              </div>
            )}
          </div>
        )}
      </div>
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
                const hrData = stream ? getHRDataForLap(lap, stream) : undefined
                return (
                  <LapCard
                    key={lap.original.id}
                    lap={lap}
                    lapNumber={startLapNumber + lapIndex}
                    heartrateData={hrData}
                    minHR={minHR}
                    maxHR={maxHR}
                    formatTime={formatTime}
                    formatDistance={formatDistance}
                    formatPace={formatPace}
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
                hasEstimates={item.hasEstimates}
                minHR={minHR}
                maxHR={maxHR}
                formatTime={formatTime}
                formatDistance={formatDistance}
                formatPace={formatPace}
              />
            </div>
          )
        }

        if (!item.isPause && !item.isWarmup && !item.isCooldown) {
          lapCounter++
        }

        const hrData = stream ? getHRDataForLap(item, stream) : undefined

        return (
          <LapCard
            key={item.original.id}
            lap={item}
            lapNumber={item.isPause || item.isWarmup || item.isCooldown ? undefined : lapCounter}
            heartrateData={hrData}
            minHR={minHR}
            maxHR={maxHR}
            formatTime={formatTime}
            formatDistance={formatDistance}
            formatPace={formatPace}
          />
        )
      })}
    </div>
  )
}
