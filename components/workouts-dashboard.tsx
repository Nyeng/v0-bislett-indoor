"use client"

import { useState, useCallback, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  RefreshCw,
  Calendar,
  ExternalLink,
  ChevronDown,
  Plus,
  Save,
  Calculator,
  Tag,
  X,
  Check,
  Activity,
  Trash2,
  ArrowLeft,
} from "lucide-react"
import { analyzeLaps, type StravaLap, type AnalyzedLap } from "@/lib/bislett-laps-analyzer"
import { MOCK_STRAVA_LAPS, MOCK_STRAVA_ACTIVITY, MOCK_HEARTRATE_STREAM } from "@/lib/mock-strava-data"
import { LapCard } from "@/components/lap-card"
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
import Image from "next/image"
import { StravaLogo } from "@/components/strava-logo" // Declare StravaLogo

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
  created_at: string
}

export function WorkoutsDashboard() {
  // View state
  const [view, setView] = useState<"home" | "add-workout">("home")
  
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
  const [expandedBislett, setExpandedBislett] = useState<number | null>(null)

  // Session saving state
  const [savingActivity, setSavingActivity] = useState<number | null>(null)
  const [saveStep, setSaveStep] = useState<"edit-pace" | "category">("edit-pace")
  const [selectedCategory, setSelectedCategory] = useState<string>("")
  const [selectedLabels, setSelectedLabels] = useState<string[]>([])
  const [newLabel, setNewLabel] = useState("")
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [lapOverrides, setLapOverrides] = useState<Record<number, number>>({})
  const [paceInputs, setPaceInputs] = useState<Record<number, string>>({})
  const [privateNote, setPrivateNote] = useState("")
  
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
      if (response.status === 401) {
        // Not authenticated, don't show error, just empty state
        setSavedActivities([])
        setSavedCategories([])
        setSavedLabels([])
        return
      }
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
    status: authStatus,
    user: authUser,
    isConnected,
    isLoading: isAuthLoading,
    error: authError,
    stravaAuthUrl,
    connect,
    disconnect: authDisconnect,
  } = useStravaAuth(fetchActivities)

  const disconnect = useCallback(async () => {
    await authDisconnect()
    clearActivitiesCache()
    setActivities([])
    setActivityLaps({})
    setRawActivityLaps({})
    setActivityStreams({})
    setExpandedActivity(null)
    setIsTestMode(false)
    setSavedActivities([])
    setSavedCategories([])
    setSavedLabels([])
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
    setSaveStep("edit-pace")
    setSelectedCategory("")
    setSelectedLabels([])
    setLapOverrides({})
    setPrivateNote("")
  }

  const cancelSaving = () => {
    setSavingActivity(null)
    setSaveStep("edit-pace")
    setSelectedCategory("")
    setSelectedLabels([])
    setLapOverrides({})
  }

  const handlePaceInputChange = (lapIndex: number, value: string) => {
    // Allow typing freely, just update the input state
    setPaceInputs((prev) => ({ ...prev, [lapIndex]: value }))
    
    // Try to parse and validate
    const parts = value.split(":")
    if (parts.length === 2) {
      const mins = Number.parseInt(parts[0], 10)
      const secs = Number.parseInt(parts[1], 10)
      if (!Number.isNaN(mins) && !Number.isNaN(secs) && secs >= 0 && secs < 60) {
        const totalSeconds = mins * 60 + secs
        // Validate reasonable pace (2:00 - 10:00 per km)
        if (totalSeconds >= 120 && totalSeconds <= 600) {
          setLapOverrides((prev) => ({ ...prev, [lapIndex]: totalSeconds }))
        }
      }
    }
  }

  const handlePaceOverride = (lapIndex: number, value: string) => {
    // Allow typing freely, just update the input state
    setPaceInputs((prev) => ({ ...prev, [lapIndex]: value }))
    
    // Try to parse and validate
    const parts = value.split(":")
    if (parts.length === 2) {
      const mins = Number.parseInt(parts[0], 10)
      const secs = Number.parseInt(parts[1], 10)
      if (!Number.isNaN(mins) && !Number.isNaN(secs) && secs >= 0 && secs < 60) {
        const totalSeconds = mins * 60 + secs
        // Validate reasonable pace (2:00 - 10:00 per km)
        if (totalSeconds >= 120 && totalSeconds <= 600) {
          setLapOverrides((prev) => ({ ...prev, [lapIndex]: totalSeconds }))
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

  const handleSaveActivity = async (activity: StravaActivity) => {
    if (!selectedCategory.trim()) return

    setIsSaving(true)
    try {
      const laps = rawActivityLaps[activity.id] || []
      const stream = activityStreams[activity.id]

      // Apply pace overrides to work laps
      let workLapIndex = 0
      const lapsWithOverrides = laps.map((lap) => {
        if (!lap.isWarmup && !lap.isPause && !lap.isCooldown) {
          const override = lapOverrides[workLapIndex]
          workLapIndex++
          if (override !== undefined) {
            return { ...lap, overridePacePerKm: override }
          }
        }
        return lap
      })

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
          laps: lapsWithOverrides,
          description: activity.description || null,
          private_note: privateNote.trim() || activity.private_note || null,
        }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || "Kunne ikke lagre")
      }

      await fetchSavedActivities()
      cancelSaving()
      setView("home")
    } catch (err) {
      setActivitiesError(err instanceof Error ? err.message : "Kunne ikke lagre økt")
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
    // Loading state
    if (authStatus === "loading") {
      return (
        <div className="min-h-screen bg-background p-4 md:p-8">
          <div className="mx-auto max-w-2xl lg:max-w-4xl">
            <div className="flex items-center justify-center py-16">
              <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          </div>
        </div>
      )
    }

    // Unauthenticated state
    if (authStatus === "unauthenticated" || authStatus === "expired") {
      return (
        <div className="min-h-screen bg-background p-4 md:p-8">
          <div className="mx-auto max-w-2xl lg:max-w-4xl">
            {/* Header */}
            <div className="mb-8">
              <h1 className="mb-2 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
                Treningslogg
              </h1>
              <p className="text-muted-foreground">
                Lagre og sammenlign treningsøkter over tid. Kategoriser økter og legg til labels for detaljert analyse.
              </p>
            </div>

            {/* Login CTA */}
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-[#FC4C02]/10">
                <StravaLogo className="h-8 w-8 text-[#FC4C02]" />
              </div>
              
              {authStatus === "expired" ? (
                <>
                  <h2 className="mb-2 text-xl font-semibold text-foreground">Session utløpt</h2>
                  <p className="mb-6 text-muted-foreground">
                    Din Strava-tilkobling har utløpt. Logg inn på nytt for å se og lagre økter.
                  </p>
                </>
              ) : (
                <>
                  <h2 className="mb-2 text-xl font-semibold text-foreground">Koble til Strava</h2>
                  <p className="mb-6 text-muted-foreground">
                    Logg inn med Strava for å se dine treningsøkter og lagre dem i treningsloggen.
                  </p>
                </>
              )}
              
              <Button 
                onClick={connect} 
                disabled={isAuthLoading || !stravaAuthUrl}
                className="gap-2 bg-[#FC4C02] hover:bg-[#e04402] text-white"
                size="lg"
              >
                {isAuthLoading ? (
                  <RefreshCw className="h-5 w-5 animate-spin" />
                ) : (
                  <StravaLogo className="h-5 w-5" />
                )}
                {authStatus === "expired" ? "Logg inn på nytt" : "Koble til Strava"}
              </Button>
              
              {authError && (
                <p className="mt-4 text-sm text-destructive">{authError}</p>
              )}
            </div>

            {/* Bislett calculator link - always available */}
            <div className="mt-6 text-center">
              <Link href="/bislett">
                <Button variant="outline" className="gap-2 bg-transparent">
                  <Calculator className="h-4 w-4" />
                  Bislett-kalkulator
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )
    }

    // Authenticated state
    return (
      <div className="min-h-screen bg-background p-4 md:p-8">
        <div className="mx-auto max-w-2xl lg:max-w-4xl">
          {/* Header with user info */}
          <div className="mb-8 flex items-start justify-between">
            <div>
              <h1 className="mb-2 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
                Treningslogg
              </h1>
              <p className="text-muted-foreground">
                Lagre og sammenlign treningsøkter over tid. Kategoriser økter og legg til labels for detaljert analyse.
              </p>
            </div>
            
            {/* User badge */}
            {authUser && (
              <div className="flex items-center gap-3 rounded-full border border-border bg-card px-4 py-2">
                {authUser.avatar ? (
                  <Image
                    src={authUser.avatar || "/placeholder.svg"}
                    alt={authUser.name}
                    width={32}
                    height={32}
                    className="rounded-full"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                    <span className="text-sm font-medium text-primary">
                      {authUser.firstName?.[0] || "?"}
                    </span>
                  </div>
                )}
                <span className="text-sm font-medium text-foreground hidden sm:inline">{authUser.name}</span>
                <button
                  onClick={disconnect}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  Logg ut
                </button>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="mb-6 flex flex-wrap gap-3">
            <Button onClick={() => setView("add-workout")} className="gap-2">
              <Plus className="h-4 w-4" />
              Legg til ny økt
            </Button>
            <Link href="/bislett">
              <Button variant="outline" className="gap-2 bg-transparent">
                <Calculator className="h-4 w-4" />
                Bislett-kalkulator
              </Button>
            </Link>
          </div>

          {/* Categories with saved activities */}
          {isLoadingSaved ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : Object.keys(activitiesByCategory).length > 0 ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-foreground">Dine øktkategorier</h2>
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
                            {categoryActivities.length} økt{categoryActivities.length !== 1 ? "er" : ""}
                          </p>
                        </div>
                      </div>
                      <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${expandedCategory === category ? "rotate-180" : ""}`} />
                    </button>
                    
                    {expandedCategory === category && (
                      <div className="border-t border-border p-4 space-y-3">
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
              <h3 className="font-medium text-foreground">Ingen lagrede økter enda</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Legg til din første økt fra Strava for å komme i gang
              </p>
              <Button onClick={() => setView("add-workout")} className="mt-4 gap-2">
                <Plus className="h-4 w-4" />
                Legg til økt
              </Button>
            </div>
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
          Tilbake
        </button>

        <div className="mb-6">
          <h1 className="mb-2 text-2xl font-bold tracking-tight text-foreground">Legg til ny økt</h1>
          <p className="text-sm text-muted-foreground">
            Hent økter fra Strava eller legg til manuelt med aktivitets-ID
          </p>
        </div>

        {!isConnected && !isTestMode ? (
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fc4c02]/10">
                <svg viewBox="0 0 24 24" className="fill-[#fc4c02] h-8 w-8">
                  <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Koble til Strava</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Hent dine løpeøkter direkte fra Strava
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
                    Venter...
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
                className="text-xs text-muted-foreground underline hover:text-foreground"
              >
                Test med eksempeldata
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Add specific activity - now at the top */}
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-2 text-sm font-medium text-foreground">
                Legg til økt med ID eller URL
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
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 24 24" className="fill-[#fc4c02] h-5 w-5">
                  <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
                </svg>
                <span className="text-sm font-medium">
                  {isTestMode ? "Testmodus" : `${activities.length} siste økter`}
                </span>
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
                  Koble fra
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
                                Lagret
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
                              {!saved && !saving && (
                                <Button onClick={() => startSaving(activity.id)} className="mb-4 gap-2">
                                  <Save className="h-4 w-4" />
                                  Lagre økt
                                </Button>
                              )}

                              {saving && (
                                <div className="mb-4 rounded-lg border border-border bg-muted/50 p-4">
                                  {saveStep === "edit-pace" ? (
                                    <>
                                      <h4 className="mb-1 font-medium">Rediger pace for intervaller</h4>
                                      <p className="mb-3 text-xs text-muted-foreground">
                                        Overstyr pace hvis Strava-data ikke stemmer
                                      </p>
                                      
                                      <div className="space-y-2 mb-4">
                                        {(() => {
                                          const rawLaps = rawActivityLaps[activity.id] || []
                                          const workLaps = rawLaps.filter(
                                            (lap) => !lap.isWarmup && !lap.isPause && !lap.isCooldown
                                          )
                                          return workLaps.map((lap, idx) => {
                                            const rawDistance = lap.original?.original_distance || lap.original?.distance || 0
                                            const rawTime = lap.original?.moving_time || 0
                                            const rawPace = rawDistance > 0 ? rawTime / (rawDistance / 1000) : 0
                                            const overridePace = lapOverrides[idx]
                                            const displayPace = overridePace ?? rawPace
                                            
                                            const inputValue = paceInputs[idx] ?? formatPaceInput(displayPace)
                                            const isValid = isPaceValid(inputValue)
                                            
                                            return (
                                              <div key={lap.original?.id || idx} className="flex items-center gap-3 rounded bg-background/50 p-2">
                                                <span className="w-6 text-sm font-medium text-muted-foreground">#{idx + 1}</span>
                                                <span className="text-xs text-muted-foreground flex-1">
                                                  {formatTime(rawTime)} · {formatDistance(rawDistance)} km
                                                </span>
                                                <div className="flex items-center gap-1">
                                                  <Input
                                                    value={inputValue}
                                                    onChange={(e) => handlePaceInputChange(idx, e.target.value)}
                                                    className={`h-7 w-16 text-center font-mono text-sm ${!isValid && inputValue ? "border-destructive" : ""}`}
                                                    placeholder="4:30"
                                                  />
                                                  <span className="text-xs text-muted-foreground">/km</span>
                                                </div>
                                              </div>
                                            )
                                          })
                                        })()}
                                      </div>
                                      
                                      <div className="flex gap-2">
                                        <Button onClick={() => setSaveStep("category")} className="gap-2">
                                          Neste
                                        </Button>
                                        <Button variant="outline" onClick={cancelSaving} className="bg-transparent">
                                          Avbryt
                                        </Button>
                                      </div>
                                    </>
                                  ) : (
                                    <>
                                      <h4 className="mb-3 font-medium">Kategori og labels</h4>
                                      
                                      {/* Description from Strava */}
                                      {activity.description && (
                                        <div className="mb-4 rounded-lg bg-muted/50 p-3">
                                          <label className="mb-1 block text-xs font-medium text-muted-foreground">Beskrivelse fra Strava</label>
                                          <p className="text-sm text-foreground whitespace-pre-wrap">{activity.description}</p>
                                        </div>
                                      )}
                                      
                                      {/* Category */}
                                      <div className="mb-4">
                                        <label className="mb-2 block text-sm text-muted-foreground">Kategori</label>
                                        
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
                                            placeholder="Skriv ny kategori (f.eks. 6x6min)"
                                            value={savedCategories.includes(selectedCategory) ? "" : selectedCategory}
                                            onChange={(e) => setSelectedCategory(e.target.value)}
                                            className="text-sm"
                                          />
                                        </div>
                                        {selectedCategory && !savedCategories.includes(selectedCategory) && (
                                          <p className="mt-1 text-xs text-muted-foreground">
                                            Ny kategori: <span className="font-medium text-foreground">{selectedCategory}</span>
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
                                          <label className="mb-1 block text-xs font-medium text-blue-600">Privat notat fra Strava</label>
                                          <p className="text-sm text-foreground whitespace-pre-wrap">{activity.private_note}</p>
                                        </div>
                                      )}

                                      {/* Additional private note */}
                                      <div className="mb-4">
                                        <label className="mb-1 block text-sm text-muted-foreground">
                                          {activity.private_note ? "Legg til eget notat (valgfritt)" : "Privat notat (valgfritt)"}
                                        </label>
                                        <textarea
                                          placeholder="Legg til et privat notat om økten..."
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
                                          Lagre
                                        </Button>
                                        <Button variant="outline" onClick={() => setSaveStep("edit-pace")} className="bg-transparent">
                                          Tilbake
                                        </Button>
                                        <Button variant="outline" onClick={cancelSaving} className="bg-transparent">
                                          Avbryt
                                        </Button>
                                      </div>
                                    </>
                                  )}
                                </div>
                              )}

                              {/* Laps */}
                              {laps && laps.length > 0 && (
                                <div className="space-y-2">
                                  <h4 className="text-sm font-medium text-muted-foreground">Intervaller</h4>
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
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// Sub-components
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
  const laps = saved.laps || []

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
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Beskrivelse</label>
                  <p className="text-sm text-foreground whitespace-pre-wrap">{saved.description}</p>
                </div>
              )}
              {saved.private_note && (
                <div className="rounded-lg bg-blue-500/10 p-3">
                  <label className="mb-1 block text-xs font-medium text-blue-600">Privat notat</label>
                  <p className="text-sm text-foreground whitespace-pre-wrap">{saved.private_note}</p>
                </div>
              )}
            </div>
          )}
          
          {laps.length > 0 ? (
            <div className="space-y-2">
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
            // Simple view for activities without detailed laps (e.g. long runs)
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
                      {formatPace(saved.moving_time / (saved.distance_total / 1000))} /km
                    </div>
                  </div>
                )}
              </div>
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

function ActivityLaps({ laps, stream }: { laps: (AnalyzedLap | LapGroup)[]; stream?: HeartRateStream }) {
  const { minHR, maxHR } = getHRRange(stream?.heartrate || laps)
  let lapCounter = 0

  // Flatten lap groups - we don't show group summaries in add-workout view (that's Bislett-specific)
  const flatLaps: AnalyzedLap[] = []
  for (const item of laps) {
    if (isLapGroup(item)) {
      flatLaps.push(...item.laps)
    } else {
      flatLaps.push(item)
    }
  }

  return (
    <div className="space-y-2">
      {flatLaps.map((lap, index) => {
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
            useRawData={true}
          />
        )
      })}
    </div>
  )
}
