"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  RefreshCw,
  Calendar,
  ExternalLink,
  ChevronDown,
  Plus,
  Save,
  Tag,
  X,
  Check,
  Activity,
  Trash2,
  ArrowLeft,
  Info,
  BarChart3,
} from "lucide-react"
import { analyzeLaps, applyPaceOverrides, type StravaLap, type AnalyzedLap, CONFIG } from "@/lib/bislett-laps-analyzer"
import { MOCK_STRAVA_LAPS, MOCK_STRAVA_ACTIVITY, MOCK_HEARTRATE_STREAM } from "@/lib/mock-strava-data"
import { LapCard } from "@/components/lap-card"
import { REVEAL_MOCK_EVENT } from "@/components/app-header"
import { useStravaAuth } from "@/hooks/use-strava-auth"
import {
  type StravaActivity,
  type LapGroup,
  type HeartRateStream,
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
  clearActivitiesCache,
} from "@/lib/strava-utils"
import {
  USE_LOCAL_STRAVA_MOCK,
  activitiesUrl,
  activityLapsUrl,
  activityStreamsUrl,
  activityByIdUrl,
} from "@/lib/use-local-strava-mock"
import { buildComparisonSeries, COMPARISON_METRICS } from "@/lib/compare-workouts"
import { ChartContainer, ChartTooltip, ChartLegend, ChartLegendContent, ChartTooltipContent } from "@/components/ui/chart"
import { LineChart, Line, XAxis, YAxis, CartesianGrid } from "recharts"


// Types for saved activities from DB
type SavedActivityDB = {
  id: string
  strava_athlete_id: number
  strava_activity_id: number
  name: string | null
  sport_type: string | null
  start_date: string
  elapsed_time: number | null
  moving_time: number | null
  distance_total: number | null
  category: string
  labels: string[]
  streams: { heartrate?: number[]; time?: number[] } | null
  laps: AnalyzedLap[] | null
  description?: string | null
  private_note?: string | null
  created_at: string
}

export function WorkoutsDashboard() {
  // View state
  const [view, setView] = useState<"home" | "add-workout" | "compare">("home")
  const [compareCategory, setCompareCategory] = useState<string | null>(null)
  const [selectedMetricId, setSelectedMetricId] = useState<string>("pace")
  /** Activity IDs to show in compare chart; empty = show all when entering compare */
  const [selectedCompareActivityIds, setSelectedCompareActivityIds] = useState<string[]>([])
  
  // Saved activities from DB
  const [savedActivities, setSavedActivities] = useState<SavedActivityDB[]>([])
  const [savedCategories, setSavedCategories] = useState<string[]>([])
  const [savedLabels, setSavedLabels] = useState<string[]>([])
  const [isLoadingSaved, setIsLoadingSaved] = useState(true)
  
  // Strava activities state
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
  const [bislettEnabled, setBislettEnabled] = useState<Record<number, boolean>>({})
  const [showBislettInfo, setShowBislettInfo] = useState<number | null>(null)
  const [showMockButton, setShowMockButton] = useState(false)

  // Session saving state
  const [savingActivity, setSavingActivity] = useState<number | null>(null)
  const [saveStep, setSaveStep] = useState<"edit-pace" | "category">("edit-pace")
  const [selectedCategory, setSelectedCategory] = useState<string>("")
  const [selectedLabels, setSelectedLabels] = useState<string[]>([])
  const [newLabel, setNewLabel] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [lapOverrides, setLapOverrides] = useState<Record<number, number>>({})
  const [paceInputs, setPaceInputs] = useState<Record<number, string>>({})
  const [privateNote, setPrivateNote] = useState("")
  /** Laps with overrides applied, captured when user clicks "Next" so we always POST what they edited (fixes override not posted for Bislett indoor run) */
  const [lapsToSave, setLapsToSave] = useState<AnalyzedLap[] | null>(null)
  /** Ref updated synchronously in handlePaceInputChange so Next/Save always see latest (do not overwrite with state) */
  const lapOverridesRef = useRef<Record<number, number>>({})

  // Saved view state
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null)
  const [expandedSaved, setExpandedSaved] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  
  // Group saved activities by category
  const activitiesByCategory = savedActivities.reduce((acc, activity) => {
    const cat = activity.category
    if (!acc[cat]) acc[cat] = []
    acc[cat].push(activity)
    return acc
  }, {} as Record<string, SavedActivityDB[]>)

  // Fetch saved activities from DB
  const fetchSavedActivities = useCallback(async () => {
    setIsLoadingSaved(true)
    try {
      const response = await fetch("/api/saved-activities")
      if (response.ok) {
        const data = await response.json()
        setSavedActivities(data.activities || [])
        setSavedCategories(data.categories || [])
        setSavedLabels(data.labels || [])
      }
    } catch (err) {
      console.error("Error fetching saved activities:", err)
    } finally {
      setIsLoadingSaved(false)
    }
  }, [])

  // Load saved activities on mount
  useEffect(() => {
    fetchSavedActivities()
  }, [fetchSavedActivities])

  // Reveal "Test with sample data" only after 3 clicks on header
  useEffect(() => {
    const handler = () => setShowMockButton(true)
    window.addEventListener(REVEAL_MOCK_EVENT, handler)
    return () => window.removeEventListener(REVEAL_MOCK_EVENT, handler)
  }, [])

  const fetchActivities = useCallback(async (forceRefresh = false) => {
    // When using local Strava mock, skip cache so testdata changes are reflected
    if (!forceRefresh && !USE_LOCAL_STRAVA_MOCK) {
      const cached = loadActivitiesFromCache()
      if (cached) {
        setActivities(cached as StravaActivity[])
        return
      }
    }

    setIsLoadingActivities(true)
    setActivitiesError(null)
    try {
      const response = await fetch(activitiesUrl())
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Could not fetch activities")
      }

      const runs = data.filter(
        (a: StravaActivity) =>
          a.type === "Run" &&
          (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
      )

      setActivities(runs)
      saveActivitiesToCache(runs)
    } catch (err) {
      setActivitiesError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setIsLoadingActivities(false)
    }
  }, [])

  const onConnected = useCallback(() => {
    fetchActivities()
    fetchSavedActivities()
  }, [fetchActivities, fetchSavedActivities])

  const {
    isConnected,
    isLoading: isAuthLoading,
    error: authError,
    stravaAuthUrl,
    isLocalDev,
    connect,
    disconnect: authDisconnect,
  } = useStravaAuth(onConnected)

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
        fetch(activityLapsUrl(activityId)),
        fetch(activityStreamsUrl(activityId)),
      ])

      if (!lapsResponse.ok) {
        const data = await lapsResponse.json()
        throw new Error(data.error || "Could not fetch laps")
      }

      const laps: StravaLap[] = await lapsResponse.json()

      if (streamsResponse.ok) {
        const streamData: HeartRateStream = await streamsResponse.json()
        setActivityStreams((prev) => ({ ...prev, [activityId]: streamData }))
      }

      // Handle empty laps array
      if (!laps || laps.length === 0) {
        setActivityLaps((prev) => ({ ...prev, [activityId]: [] }))
        setRawActivityLaps((prev) => ({ ...prev, [activityId]: [] }))
        return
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
      setActivitiesError(err instanceof Error ? err.message : "Could not fetch laps")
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
      const response = await fetch(activityByIdUrl(numericId))
      const data = await response.json()

      if (!response.ok) throw new Error(data.error || "Could not fetch activity")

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
    setSaveStep("edit-pace")
    setSelectedCategory("")
    setSelectedLabels([])
    setLapOverrides({})
    setPaceInputs({})
    lapOverridesRef.current = {}
    setLapsToSave(null)
    setPrivateNote("")
  }

  const cancelSaving = () => {
    setSavingActivity(null)
    setSaveStep("edit-pace")
    setSelectedCategory("")
    setSelectedLabels([])
    setLapOverrides({})
    setPaceInputs({})
    lapOverridesRef.current = {}
    setLapsToSave(null)
  }

  const handlePaceInputChange = (lapIndex: number, value: string) => {
    setPaceInputs((prev) => ({ ...prev, [lapIndex]: value }))

    const parts = value.split(":")
    if (parts.length === 2) {
      const mins = Number.parseInt(parts[0], 10)
      const secs = Number.parseInt(parts[1], 10)
      if (!Number.isNaN(mins) && !Number.isNaN(secs) && secs >= 0 && secs < 60) {
        const totalSeconds = mins * 60 + secs
        if (totalSeconds >= 120 && totalSeconds <= 600) {
          setLapOverrides((prev) => ({ ...prev, [lapIndex]: totalSeconds }))
          lapOverridesRef.current = { ...lapOverridesRef.current, [lapIndex]: totalSeconds }
        }
      }
    }
  }


  const formatPaceInput = (seconds: number): string => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.round(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const isPaceValid = (value: string): boolean => {
    const parts = value.split(":")
    if (parts.length !== 2) return false
    const mins = Number.parseInt(parts[0], 10)
    const secs = Number.parseInt(parts[1], 10)
    if (Number.isNaN(mins) || Number.isNaN(secs) || secs < 0 || secs >= 60) return false
    const total = mins * 60 + secs
    return total >= 120 && total <= 600
  }

  /** Parse pace input "M:SS" to seconds per km, or null if invalid */
  const parsePaceInput = (value: string): number | null => {
    const parts = value.trim().split(":")
    if (parts.length !== 2) return null
    const mins = Number.parseInt(parts[0], 10)
    const secs = Number.parseInt(parts[1], 10)
    if (Number.isNaN(mins) || Number.isNaN(secs) || secs < 0 || secs >= 60) return null
    const total = mins * 60 + secs
    return total >= 120 && total <= 600 ? total : null
  }

  /** Build laps with overrides from a map (ref or state). Uses shared applyPaceOverrides. */
  const buildLapsWithOverridesMap = useCallback(
    (activityId: number, overrides: Record<number, number>): AnalyzedLap[] => {
      const laps = rawActivityLaps[activityId] || []
      return applyPaceOverrides(laps, overrides)
    },
    [rawActivityLaps],
  )

  /** Build laps from pace input strings (fallback when ref not used) */
  const buildLapsFromPaceInputs = useCallback(
    (activityId: number, inputs: Record<number, string>): AnalyzedLap[] => {
      const laps = rawActivityLaps[activityId] || []
      const overrides: Record<number, number> = {}
      let workIdx = 0
      for (const lap of laps) {
        if (!lap.isWarmup && !lap.isPause && !lap.isCooldown) {
          const override = parsePaceInput(inputs[workIdx] ?? "")
          if (override != null) overrides[workIdx] = override
          workIdx++
        }
      }
      return applyPaceOverrides(laps, overrides)
    },
    [rawActivityLaps],
  )

  /** Build laps with pace overrides applied (used when saving without captured laps) */
  const buildLapsWithOverrides = useCallback(
    (activityId: number): AnalyzedLap[] => {
      const laps = rawActivityLaps[activityId] || []
      return applyPaceOverrides(laps, lapOverrides)
    },
    [rawActivityLaps, lapOverrides],
  )

  const handleSaveActivity = async (activity: StravaActivity) => {
    if (!selectedCategory.trim()) return

    setIsSaving(true)
    try {
      const stream = activityStreams[activity.id]
      const rawLaps = rawActivityLaps[activity.id] || []
      // Prefer laps captured when user clicked "Next" (has overrides baked in)
      const useCaptured =
        lapsToSave != null && savingActivity === activity.id && lapsToSave.length > 0
      let lapsToSend: AnalyzedLap[]
      if (useCaptured) {
        lapsToSend = lapsToSave
      } else {
        lapsToSend = applyPaceOverrides(rawLaps, lapOverridesRef.current)
      }
      if (lapsToSend.length === 0 && rawLaps.length > 0) lapsToSend = rawLaps
      const workLapsInPayload = lapsToSend.filter((l) => !l.isWarmup && !l.isPause && !l.isCooldown)
      const hasOverridesInPayload = workLapsInPayload.some((l) => l.overridePacePerKm != null && l.overridePacePerKm > 0)
      const refHasOverrides = Object.keys(lapOverridesRef.current).length > 0
      if (workLapsInPayload.length > 0 && !hasOverridesInPayload && refHasOverrides) {
        lapsToSend = applyPaceOverrides(rawLaps, lapOverridesRef.current)
      }

      const response = await fetch("/api/saved-activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          strava_activity_id: activity.id,
          name: activity.name,
          sport_type: activity.sport_type,
          start_date: activity.start_date_local,
          elapsed_time: activity.elapsed_time,
          moving_time: activity.moving_time,
          distance_total: activity.distance,
          category: selectedCategory.trim(),
          labels: selectedLabels,
          streams: stream ? { heartrate: stream.heartrate, time: stream.time } : null,
          laps: lapsToSend,
          description: activity.description || null,
          private_note: privateNote.trim() || activity.private_note || null,
        }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || "Could not save")
      }

      await fetchSavedActivities()
      setLapsToSave(null)
      cancelSaving()
      setView("home")
    } catch (err) {
      setActivitiesError(err instanceof Error ? err.message : "Could not save workout")
    } finally {
      setIsSaving(false)
    }
  }

  const handleDeleteSaved = async (id: string) => {
    setDeletingId(id)
    try {
      const response = await fetch(`/api/saved-activities/${id}`, { method: "DELETE" })
      if (response.ok) {
        setSavedActivities((prev) => prev.filter((a) => a.id !== id))
      }
    } catch (err) {
      console.error("Error deleting:", err)
    } finally {
      setDeletingId(null)
    }
  }

  const toggleLabel = (label: string) => {
    setSelectedLabels((prev) =>
      prev.includes(label) ? prev.filter((l) => l !== label) : [...prev, label],
    )
  }

  const addNewLabel = () => {
    if (newLabel.trim() && !selectedLabels.includes(newLabel.trim())) {
      setSelectedLabels((prev) => [...prev, newLabel.trim()])
      setNewLabel("")
    }
  }

  const isActivitySaved = (stravaId: number) =>
    savedActivities.some((a) => a.strava_activity_id === stravaId)

  const error = authError || activitiesError
  const isLoading = isAuthLoading || isLoadingActivities

  // Home view
  if (view === "home") {
    return (
      <div className="min-h-screen bg-background p-4 pt-6 md:p-8 md:pt-8">
        <div className="mx-auto max-w-2xl lg:max-w-4xl">
          {/* Intro */}
          {savedActivities.length === 0 && !isLoadingSaved && (
            <div className="mb-8">
              <h2 className="mb-2 text-lg font-semibold text-foreground text-balance">
                Compare the same workouts — not random ones.
              </h2>
              <div className="text-sm text-muted-foreground space-y-2">
                <p>
                  Strava is great for logging, but poor at measuring progress in repeated workouts. Here, you define known workouts — specific interval sessions or test runs you repeat over time.
                </p>
                <ul className="list-disc list-inside space-y-1 text-muted-foreground/80">
                  <li>Automatically recognizes these workouts</li>
                  <li>Groups identical sessions together</li>
                  <li>Shows performance trends over time with simple, clear charts</li>
                </ul>
              </div>
            </div>
          )}

          {/* Categories with saved activities */}
          {isLoadingSaved ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : Object.keys(activitiesByCategory).length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-foreground">Your workouts</h2>
                <Button variant="outline" size="sm" onClick={() => setView("add-workout")} className="gap-1.5 bg-transparent">
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </div>
              <div className="space-y-3">
                {Object.entries(activitiesByCategory).map(([category, categoryActivities]) => (
                  <div 
                    key={category} 
                    className={`rounded-xl border transition-all ${expandedCategory === category ? "border-primary/50" : "border-border"} bg-card`}
                  >
                    <button 
                      onClick={() => setExpandedCategory(expandedCategory === category ? null : category)}
                      className="flex w-full items-center justify-between p-4 text-left"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                          <Tag className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <span className="font-semibold text-foreground">{category}</span>
                          <p className="text-sm text-muted-foreground">
                            {categoryActivities.length} workout{categoryActivities.length !== 1 ? "s" : ""}
                          </p>
                        </div>
                      </div>
                      <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${expandedCategory === category ? "rotate-180" : ""}`} />
                    </button>
                    
                    {expandedCategory === category && (
                      <div className="border-t border-border p-4 space-y-3">
                        {categoryActivities.length > 1 && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full gap-2"
                            onClick={() => {
                              setCompareCategory(category)
                              setSelectedCompareActivityIds(categoryActivities.map((a) => a.id))
                              setView("compare")
                            }}
                          >
                            <BarChart3 className="h-4 w-4" />
                            Compare workouts
                          </Button>
                        )}
                        {categoryActivities.map((saved) => (
                          <SavedActivityCard
                            key={saved.id}
                            saved={saved}
                            isExpanded={expandedSaved === saved.id}
                            isDeleting={deletingId === saved.id}
                            onToggle={() => setExpandedSaved(expandedSaved === saved.id ? null : saved.id)}
                            onDelete={() => handleDeleteSaved(saved.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Activity className="h-6 w-6 text-muted-foreground" />
              </div>
              <h3 className="font-medium text-foreground">No workouts saved yet</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Add workout from Strava to get started
              </p>
              <Button onClick={() => setView("add-workout")} className="mt-4 gap-2">
                <Plus className="h-4 w-4" />
                Add workout
              </Button>
            </div>
          )}
        </div>
      </div>
    )
  }

  // Compare view
  if (view === "compare" && compareCategory) {
    const categoryActivities = activitiesByCategory[compareCategory] ?? []
    const activitiesForCompare = categoryActivities.map((a) => ({
      id: a.id,
      name: a.name,
      start_date: a.start_date,
      laps: normalizeSavedLaps(a.laps),
    }))
    const { series, lapLabels } = buildComparisonSeries(activitiesForCompare, selectedMetricId)
    const metric = COMPARISON_METRICS.find((m) => m.id === selectedMetricId)
    const chartData = lapLabels.map((lap, i) => ({
      lap,
      ...Object.fromEntries(series.map((s) => [s.activityId, s.data[i] ?? null])),
    }))
    const chartConfig = series.reduce(
      (acc, s, i) => ({
        ...acc,
        [s.activityId]: {
          label: `${s.name} (${formatDate(categoryActivities.find((a) => a.id === s.activityId)?.start_date ?? "")})`,
          color: ["#3b82f6", "#f97316", "#22c55e", "#a855f7"][i % 4],
        },
      }),
      {} as Record<string, { label: string; color: string }>,
    )

    return (
      <div className="min-h-screen bg-background p-4 md:p-8 overflow-x-hidden">
        <div className="mx-auto max-w-2xl lg:max-w-4xl min-w-0">
          <button
            onClick={() => {
              setView("home")
              setCompareCategory(null)
              setSelectedCompareActivityIds([])
            }}
            className="mb-4 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground touch-manipulation min-h-[44px] min-w-[44px]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <h1 className="text-xl font-semibold text-foreground mb-2">Compare: {compareCategory}</h1>
          {series.length > 0 && (
            <div className="mb-4 space-y-2" role="group" aria-label="Workouts to compare">
              <span className="text-sm font-medium text-foreground block">Workouts to compare</span>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {series.map((s, i) => {
                  const isSelected =
                    selectedCompareActivityIds.length === 0 || selectedCompareActivityIds.includes(s.activityId)
                  const label = `${s.name} (${formatDate(categoryActivities.find((a) => a.id === s.activityId)?.start_date ?? "")})`
                  return (
                    <label
                      key={s.activityId}
                      className="flex items-center gap-2 cursor-pointer select-none min-h-[44px] rounded-md px-2 py-1.5 hover:bg-muted/50 touch-manipulation"
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {
                          if (selectedCompareActivityIds.length === 0) {
                            setSelectedCompareActivityIds(series.map((x) => x.activityId).filter((id) => id !== s.activityId))
                          } else if (isSelected) {
                            setSelectedCompareActivityIds(selectedCompareActivityIds.filter((id) => id !== s.activityId))
                          } else {
                            setSelectedCompareActivityIds([...selectedCompareActivityIds, s.activityId])
                          }
                        }}
                        className="h-4 w-4 rounded border-input shrink-0"
                        aria-label={`Toggle ${s.name}`}
                      />
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: ["#3b82f6", "#f97316", "#22c55e", "#a855f7"][i % 4] }}
                        aria-hidden
                      />
                      <span className="text-sm text-foreground truncate max-w-[200px] sm:max-w-none">{label}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
          {COMPARISON_METRICS.length > 1 && (
            <div className="mb-4">
              <label className="text-sm text-muted-foreground mr-2">Metric:</label>
              <select
                value={selectedMetricId}
                onChange={(e) => setSelectedMetricId(e.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[44px] touch-manipulation"
              >
                {COMPARISON_METRICS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          {series.length > 0 && lapLabels.length > 0 ? (
            (() => {
              const visibleIds =
                selectedCompareActivityIds.length === 0
                  ? series.map((s) => s.activityId)
                  : selectedCompareActivityIds
              const visibleSeries = series.filter((s) => visibleIds.includes(s.activityId))
              const visibleChartData = lapLabels.map((lap, i) => ({
                lap,
                ...Object.fromEntries(visibleSeries.map((s) => [s.activityId, s.data[i] ?? null])),
              }))
              const visibleChartConfig = visibleSeries.reduce(
                (acc, s, i) => ({
                  ...acc,
                  [s.activityId]: {
                    label: `${s.name} (${formatDate(categoryActivities.find((a) => a.id === s.activityId)?.start_date ?? "")})`,
                    color: ["#3b82f6", "#f97316", "#22c55e", "#a855f7"][i % 4],
                  },
                }),
                {} as Record<string, { label: string; color: string }>,
              )
              const allNumericValues = visibleSeries.flatMap((s) => s.data).filter((v): v is number => typeof v === "number" && v > 0)
              const dataMin = allNumericValues.length > 0 ? Math.min(...allNumericValues) : 0
              const dataMax = allNumericValues.length > 0 ? Math.max(...allNumericValues) : 0
              const yDomainPace =
                allNumericValues.length > 0
                  ? [
                      Math.max(0, Math.floor(dataMin - 15)),
                      Math.ceil(dataMax + 15),
                    ] as [number, number]
                  : undefined
              const yDomainHeartrate =
                allNumericValues.length > 0
                  ? ([100, Math.max(120, Math.ceil(dataMax + 5))] as [number, number])
                  : [100, 200] as [number, number]
              const yDomain = selectedMetricId === "pace" ? yDomainPace : selectedMetricId === "heartrate" ? yDomainHeartrate : undefined
              return (
                <ChartContainer config={visibleChartConfig} className="h-[280px] sm:h-[320px] w-full min-w-0">
                  <LineChart data={visibleChartData} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="lap" tick={{ fontSize: 12 }} />
                    <YAxis
                      domain={yDomain}
                      tick={{ fontSize: 12 }}
                      tickFormatter={(v) =>
                        selectedMetricId === "pace" ? (typeof v === "number" ? formatPace(v) : String(v)) : String(v)
                      }
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          formatter={(v) =>
                            selectedMetricId === "pace"
                              ? (typeof v === "number" ? `${formatPace(v)}/km` : String(v))
                              : (typeof v === "number" ? `${v} ${metric?.unit ?? ""}` : String(v))
                          }
                        />
                      }
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    {visibleSeries.map((s) => (
                      <Line
                        key={s.activityId}
                        type="monotone"
                        dataKey={s.activityId}
                        name={s.activityId}
                        stroke={`var(--color-${s.activityId})`}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ChartContainer>
              )
            })()
          ) : (
            <p className="text-sm text-muted-foreground">No work laps to compare.</p>
          )}
        </div>
      </div>
    )
  }

  // Add workout view
  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-2xl lg:max-w-4xl">
        <button
          onClick={() => setView("home")}
          className="mb-4 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>



        {!isConnected && !isTestMode ? (
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fc4c02]/10">
                <StravaLogo className="h-8 w-8" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Connect to Strava</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Fetch your running workouts directly from Strava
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
                    Waiting...
                  </>
                ) : (
                  <>
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Connect to Strava
                  </>
                )}
              </Button>
              {showMockButton && (
                <button
                  onClick={loadMockData}
                  className="text-xs text-muted-foreground underline hover:text-foreground"
                >
                  Test with sample data
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Add specific activity - now at the top */}
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-2 text-sm font-medium text-foreground">
                Add workout with ID or URL
              </p>
              <div className="flex gap-2">
                <Input
                  placeholder="F.eks. 12345678 eller strava.com/activities/..."
                  value={specificActivityId}
                  onChange={(e) => {
                    setSpecificActivityId(e.target.value)
                    setSpecificError(null)
                  }}
                  onKeyDown={(e) => e.key === "Enter" && fetchSpecificActivity()}
                  className="text-sm"
                />
                <Button
                  variant="outline"
                  onClick={fetchSpecificActivity}
                  disabled={isLoadingSpecific || !specificActivityId.trim()}
                  className="bg-transparent shrink-0"
                >
                  {isLoadingSpecific ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                </Button>
              </div>
              {specificError && <p className="mt-2 text-xs text-destructive">{specificError}</p>}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-card p-3">
              <div className="flex items-center gap-2 flex-wrap">
                <StravaLogo className="h-5 w-5" />
                <span className="text-sm font-medium">
                  {isTestMode ? "Test mode" : `${activities.length} recent workouts`}
                </span>
                {USE_LOCAL_STRAVA_MOCK && (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                    Local mock (file data)
                  </span>
                )}
                {isLocalDev && (
                  <span className="rounded bg-sky-500/20 px-2 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-400">
                    Local dev (no login)
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                {!isTestMode && (
                  <Button size="sm" variant="ghost" onClick={() => fetchActivities(true)} disabled={isLoading}>
                    <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    disconnect()
                    setIsTestMode(false)
                  }}
                >
                  Disconnect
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
            ) : (
              <div className="space-y-3">
                {activities.map((activity) => {
                  const saved = isActivitySaved(activity.id)
                  const saving = savingActivity === activity.id
                  const expanded = expandedActivity === activity.id
                  const laps = activityLaps[activity.id]
                  const stream = activityStreams[activity.id]

                  return (
                    <div key={activity.id} className={`rounded-xl border transition-all ${expanded ? "border-primary/50" : "border-border"} bg-card`}>
                      <button
                        onClick={() => selectActivity(activity.id)}
                        className="flex w-full items-center justify-between p-4 text-left"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground truncate">{activity.name}</span>
                            {saved && (
                              <span className="shrink-0 rounded bg-green-500/20 px-1.5 py-0.5 text-xs text-green-600">
                                Saved
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
                            <span>{formatDate(activity.start_date_local)}</span>
                            <span>{formatDistance(activity.distance)}</span>
                            <span>{formatTime(activity.moving_time)}</span>
                          </div>
                        </div>
                        <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${expanded ? "rotate-180" : ""}`} />
                      </button>

                      {expanded && (
                        <div className="border-t border-border p-4">
                          {loadingLaps === activity.id ? (
                            <div className="flex items-center justify-center py-4">
                              <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
                            </div>
                          ) : (
                            <>
                              {/* Bislett Indoor toggle */}
                              <div className="mb-4">
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={bislettEnabled[activity.id] || false}
                                    onChange={(e) => setBislettEnabled((prev) => ({ ...prev, [activity.id]: e.target.checked }))}
                                    className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                                  />
                                  <span className="text-sm font-medium text-foreground">Bislett Indoor Lap</span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.preventDefault()
                                      setShowBislettInfo(showBislettInfo === activity.id ? null : activity.id)
                                    }}
                                    className="text-muted-foreground hover:text-foreground"
                                  >
                                    <Info className="h-3.5 w-3.5" />
                                  </button>
                                </label>
                                {showBislettInfo === activity.id && (
                                  <div className="mt-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                                    <p className="font-medium text-foreground/80 mb-1">How Bislett laps are calculated</p>
                                    <p>
                                      {'Each lap on the Bislett indoor track is '}
                                      <span className="font-semibold text-foreground">{CONFIG.ROUND_DISTANCE}m</span>
                                      {'. When enabled, pace and distance are recalculated based on the track distance instead of GPS data. If you forgot to press lap, the number of rounds is estimated from your lap time.'}
                                    </p>
                                  </div>
                                )}
                              </div>

                              {!saved && !saving && (
                                <Button onClick={() => startSaving(activity.id)} className="mb-4 gap-2">
                                  <Save className="h-4 w-4" />
                                  Save workout
                                </Button>
                              )}

                              {saving && (
                                <div className="mb-4 rounded-lg border border-border bg-muted/50 p-4">
                                  {saveStep === "edit-pace" ? (
                                    <>
                                      <h4 className="mb-1 font-medium">Edit pace for intervals</h4>
                                      <p className="mb-3 text-xs text-muted-foreground">
                                        Override pace if Strava data is incorrect
                                      </p>
                                      
                                      <div className="space-y-2 mb-4">
                                        {(() => {
                                          const rawLaps = rawActivityLaps[activity.id] || []
                                          const workLaps = rawLaps.filter(
                                            (lap) => !lap.isWarmup && !lap.isPause && !lap.isCooldown
                                          )
                                          const useBislett = bislettEnabled[activity.id]
                                          return workLaps.map((lap, idx) => {
                                            const rawTime = lap.original?.moving_time || 0
                                            const gpsDistance = lap.original?.original_distance || lap.original?.distance || 0
                                            const bislettDistance = lap.bislett_distance || 0
                                            const distance = useBislett ? bislettDistance : gpsDistance
                                            const rawPace = useBislett
                                              ? (lap.pacePerKm || (distance > 0 ? rawTime / (distance / 1000) : 0))
                                              : (gpsDistance > 0 ? rawTime / (gpsDistance / 1000) : 0)
                                            const overridePace = lapOverrides[idx]
                                            const displayPace = overridePace ?? rawPace
                                            
                                            const inputValue = paceInputs[idx] ?? formatPaceInput(displayPace)
                                            const isValid = isPaceValid(inputValue)
                                            
                                            return (
                                              <div key={lap.original?.id || idx} className="flex items-center gap-3 rounded bg-background/50 p-2">
                                                <span className="w-6 text-sm font-medium text-muted-foreground">#{idx + 1}</span>
                                                <span className="text-xs text-muted-foreground flex-1">
                                                  {formatTime(rawTime)} · {formatDistance(distance)} km
                                                  {useBislett && lap.estimatedRounds ? ` (${lap.estimatedRounds} r)` : ""}
                                                </span>
                                                <div className="flex items-center gap-1">
                                                  <Input
                                                    value={inputValue}
                                                    onChange={(e) => handlePaceInputChange(idx, e.target.value)}
                                                    className={`h-7 w-16 text-center font-mono text-sm ${!isValid && inputValue ? "border-destructive" : ""}`}
                                                    placeholder="4:30"
                                                  />
                                                  <span className="text-xs text-muted-foreground">{"/km"}</span>
                                                </div>
                                              </div>
                                            )
                                          })
                                        })()}
                                      </div>
                                      
                                      <div className="flex gap-2">
                                        <Button
                                          onClick={() => {
                                            const rawLaps = rawActivityLaps[activity.id] || []
                                            const overrides = lapOverridesRef.current
                                            const built =
                                              Object.keys(overrides).length > 0
                                                ? applyPaceOverrides(rawLaps, overrides)
                                                : buildLapsFromPaceInputs(activity.id, paceInputs)
                                            setLapsToSave(built.length > 0 ? built : null)
                                            setSaveStep("category")
                                          }}
                                          className="gap-2"
                                        >
                                          Next
                                        </Button>
                                        <Button variant="outline" onClick={cancelSaving} className="bg-transparent">
                                          Cancel
                                        </Button>
                                      </div>
                                    </>
                                  ) : (
                                    <>
                                      <h4 className="mb-3 font-medium">Category and labels</h4>
                                      
                                      {/* Description from Strava */}
                                      {activity.description && (
                                        <div className="mb-4 rounded-lg bg-muted/50 p-3">
                                          <label className="mb-1 block text-xs font-medium text-muted-foreground">Description from Strava</label>
                                          <p className="text-sm text-foreground whitespace-pre-wrap">{activity.description}</p>
                                        </div>
                                      )}
                                      
                                      {/* Category */}
                                      <div className="mb-4">
                                        <label className="mb-2 block text-sm text-muted-foreground">Category</label>
                                        
                                        {/* Existing categories as clickable chips */}
                                        {savedCategories.length > 0 && (
                                          <div className="flex flex-wrap gap-2 mb-3">
                                            {savedCategories.map((cat) => (
                                              <button
                                                key={cat}
                                                onClick={() => setSelectedCategory(cat)}
                                                className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                                                  selectedCategory === cat
                                                    ? "bg-primary text-primary-foreground"
                                                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                                                }`}
                                              >
                                                {cat}
                                              </button>
                                            ))}
                                          </div>
                                        )}
                                        
                                        {/* Input for new category */}
                                        <div className="flex gap-2">
                                          <Input
                                            placeholder="Enter new category (e.g. 6x6min)"
                                            value={savedCategories.includes(selectedCategory) ? "" : selectedCategory}
                                            onChange={(e) => setSelectedCategory(e.target.value)}
                                            className="text-sm"
                                          />
                                        </div>
                                        {selectedCategory && !savedCategories.includes(selectedCategory) && (
                                          <p className="mt-1 text-xs text-muted-foreground">
                                            New category: <span className="font-medium text-foreground">{selectedCategory}</span>
                                          </p>
                                        )}
                                      </div>

                                      {/* Labels */}
                                      <div className="mb-3">
                                        <label className="mb-1 block text-sm text-muted-foreground">Labels</label>
                                        <div className="flex flex-wrap gap-1 mb-2">
                                          {savedLabels.map((label) => (
                                            <button
                                              key={label}
                                              onClick={() => toggleLabel(label)}
                                              className={`rounded px-2 py-1 text-xs transition-colors ${
                                                selectedLabels.includes(label)
                                                  ? "bg-primary text-primary-foreground"
                                                  : "bg-muted text-muted-foreground hover:bg-muted/80"
                                              }`}
                                            >
                                              {label}
                                            </button>
                                          ))}
                                        </div>
                                        <div className="flex gap-2">
                                          <Input
                                            placeholder="Ny label..."
                                            value={newLabel}
                                            onChange={(e) => setNewLabel(e.target.value)}
                                            onKeyDown={(e) => e.key === "Enter" && addNewLabel()}
                                            className="h-8 text-sm"
                                          />
                                          <Button size="sm" variant="outline" onClick={addNewLabel} className="bg-transparent">
                                            <Plus className="h-4 w-4" />
                                          </Button>
                                        </div>
                                        {selectedLabels.length > 0 && (
                                          <div className="mt-2 flex flex-wrap gap-1">
                                            {selectedLabels.map((label) => (
                                              <span key={label} className="inline-flex items-center gap-1 rounded bg-primary/20 px-2 py-0.5 text-xs text-primary">
                                                {label}
                                                <button onClick={() => toggleLabel(label)}>
                                                  <X className="h-3 w-3" />
                                                </button>
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>

                                      {/* Private note from Strava */}
                                      {activity.private_note && (
                                        <div className="mb-4 rounded-lg bg-blue-500/10 p-3">
                                          <label className="mb-1 block text-xs font-medium text-blue-600">Private note from Strava</label>
                                          <p className="text-sm text-foreground whitespace-pre-wrap">{activity.private_note}</p>
                                        </div>
                                      )}

                                      {/* Additional private note */}
                                      <div className="mb-4">
                                        <label className="mb-1 block text-sm text-muted-foreground">
                                          {activity.private_note ? "Add your own note (optional)" : "Private note (optional)"}
                                        </label>
                                        <textarea
                                          placeholder="Add a private note about the workout..."
                                          value={privateNote}
                                          onChange={(e) => setPrivateNote(e.target.value)}
                                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none"
                                          rows={3}
                                        />
                                      </div>

                                      <div className="flex gap-2">
                                        <Button
                                          onClick={() => handleSaveActivity(activity)}
                                          disabled={!selectedCategory.trim() || isSaving}
                                          className="gap-2"
                                        >
                                          {isSaving ? (
                                            <RefreshCw className="h-4 w-4 animate-spin" />
                                          ) : (
                                            <Check className="h-4 w-4" />
                                          )}
                                          Save
                                        </Button>
                                        <Button
                                          variant="outline"
                                          onClick={() => {
                                            setLapsToSave(null)
                                            setSaveStep("edit-pace")
                                          }}
                                          className="bg-transparent"
                                        >
                                          Back
                                        </Button>
                                        <Button variant="outline" onClick={cancelSaving} className="bg-transparent">
                                          Cancel
                                        </Button>
                                      </div>
                                    </>
                                  )}
                                </div>
                              )}

                              {/* Laps */}
                              {!laps || laps.length === 0 ? (
                                <div className="rounded-lg bg-muted/50 p-4 text-center text-sm text-muted-foreground">
                                  No laps data available for this activity
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <h4 className="text-sm font-medium text-muted-foreground">Intervals</h4>
                                  <ActivityLaps laps={laps} stream={stream} useRawData={!bislettEnabled[activity.id]} />
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}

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

/** Normalize laps from API/DB: may come back as array, string (JSON), or null. */
function normalizeSavedLaps(laps: unknown): AnalyzedLap[] {
  if (Array.isArray(laps)) return laps as AnalyzedLap[]
  if (typeof laps === "string") {
    try {
      const parsed = JSON.parse(laps) as unknown
      return Array.isArray(parsed) ? (parsed as AnalyzedLap[]) : []
    } catch {
      return []
    }
  }
  return []
}

function SavedActivityCard({
  saved,
  isExpanded,
  isDeleting,
  onToggle,
  onDelete,
}: {
  saved: SavedActivityDB
  isExpanded: boolean
  isDeleting: boolean
  onToggle: () => void
  onDelete: () => void
}) {
  const { minHR, maxHR } = saved.streams ? getHRRange(saved.streams.heartrate || []) : { minHR: 0, maxHR: 0 }
  const laps: AnalyzedLap[] = normalizeSavedLaps(saved.laps)

  return (
    <div className={`rounded-xl border transition-all ${isExpanded ? "border-primary/50 bg-primary/5" : "border-border bg-card"}`}>
      <button onClick={onToggle} className="flex w-full items-center justify-between p-4 text-left">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-foreground truncate">{saved.name}</span>
            <span className="shrink-0 rounded bg-primary/20 px-2 py-0.5 text-xs font-medium text-primary">
              {saved.category}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {formatDate(saved.start_date)}
            </span>
            {saved.distance_total && <span>{formatDistance(saved.distance_total)}</span>}
            {saved.moving_time && <span>{formatTime(saved.moving_time)}</span>}
          </div>
          {saved.labels.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {saved.labels.map((label) => (
                <span key={label} className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  {label}
                </span>
              ))}
            </div>
          )}
        </div>
        <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${isExpanded ? "rotate-180" : ""}`} />
      </button>

      {isExpanded && (
        <div className="border-t border-border p-4">
          {/* Description and private note */}
          {(saved.description || saved.private_note) && (
            <div className="mb-4 space-y-2">
              {saved.description && (
                <div className="rounded-lg bg-muted/50 p-3">
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Description</label>
                  <p className="text-sm text-foreground whitespace-pre-wrap">{saved.description}</p>
                </div>
              )}
              {saved.private_note && (
                <div className="rounded-lg bg-blue-500/10 p-3">
                  <label className="mb-1 block text-xs font-medium text-blue-600">Private note</label>
                  <p className="text-sm text-foreground whitespace-pre-wrap">{saved.private_note}</p>
                </div>
              )}
            </div>
          )}
          
          {laps && laps.length > 0 ? (
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-muted-foreground">Intervals</h4>
              {(() => {
                let workLapCounter = 0
                return laps.map((lap: AnalyzedLap, index: number) => {
                  const isWorkLap = !lap.isWarmup && !lap.isPause && !lap.isCooldown
                  if (isWorkLap) workLapCounter++
                  
                  const stream = saved.streams ? { heartrate: saved.streams.heartrate || null, time: saved.streams.time || null } : undefined
                  const hrData = stream ? getHRDataForLap(lap, stream) : undefined

                  return (
                    <LapCard
                      key={lap.original?.id || index}
                      lap={lap}
                      lapNumber={isWorkLap ? workLapCounter : undefined}
                      heartrateData={hrData}
                      minHR={minHR}
                      maxHR={maxHR}
                      formatTime={formatTime}
                      formatDistance={formatDistance}
                      formatPace={formatPace}
                      useRawData={true}
                    />
                  )
                })
              })()}
            </div>
          ) : (
            // Simple view when no lap-by-lap data was stored (e.g. saved before lap fix, or long run)
            <div className="space-y-3">
              <div className="rounded-lg bg-muted/50 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{saved.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {saved.distance_total ? `${formatDistance(saved.distance_total)} km` : ""}
                      {saved.moving_time ? ` · ${formatTime(saved.moving_time)}` : ""}
                    </p>
                  </div>
                  {saved.distance_total && saved.moving_time && (
                    <div className="text-right">
                      <div className="font-mono text-sm font-semibold">
                        {formatPace(saved.moving_time / (saved.distance_total / 1000))}{" /km"}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                No lap-by-lap data for this workout. Re-save it from the Strava list (Add workout → choose activity → Save) to store intervals and overridden paces.
              </p>
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <Button
              size="sm"
              variant="ghost"
              onClick={(e) => {
                e.stopPropagation()
                onDelete()
              }}
              disabled={isDeleting}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              {isDeleting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              <span className="ml-1">Slett</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function ActivityLaps({ laps, stream, useRawData = true }: { laps: (AnalyzedLap | LapGroup)[]; stream?: HeartRateStream; useRawData?: boolean }) {
  const { minHR, maxHR } = getHRRange(stream?.heartrate || laps)
  let lapCounter = 0

  // Handle empty laps
  if (!laps || laps.length === 0) {
    return (
      <div className="rounded-lg bg-muted/50 p-4 text-center text-sm text-muted-foreground">
        No laps data available for this activity
      </div>
    )
  }

  // Flatten lap groups
  const flatLaps: AnalyzedLap[] = []
  for (const item of laps) {
    if (isLapGroup(item)) {
      flatLaps.push(...item.laps)
    } else {
      flatLaps.push(item)
    }
  }

  if (flatLaps.length === 0) {
    return (
      <div className="rounded-lg bg-muted/50 p-4 text-center text-sm text-muted-foreground">
        No laps data available for this activity
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {flatLaps.map((lap) => {
        const isWorkLap = !lap.isPause && !lap.isWarmup && !lap.isCooldown
        if (isWorkLap) lapCounter++

        const hrData = stream ? getHRDataForLap(lap, stream) : undefined
        return (
          <LapCard
            key={lap.original.id}
            lap={lap}
            lapNumber={isWorkLap ? lapCounter : undefined}
            heartrateData={hrData}
            minHR={minHR}
            maxHR={maxHR}
            formatTime={formatTime}
            formatDistance={formatDistance}
            formatPace={formatPace}
            useRawData={useRawData}
          />
        )
      })}
    </div>
  )
}
