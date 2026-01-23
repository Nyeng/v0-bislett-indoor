"use client"

import { useState, useCallback, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
  RefreshCw,
  Calendar,
  ChevronDown,
  Activity,
  ArrowLeft,
} from "lucide-react"
import { analyzeLaps, type StravaLap, type AnalyzedLap } from "@/lib/bislett-laps-analyzer"
import { LapCard } from "@/components/lap-card"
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
} from "@/lib/strava-utils"
import Link from "next/link"

export default function MockPage() {
  const [activities, setActivities] = useState<StravaActivity[]>([])
  const [isLoadingActivities, setIsLoadingActivities] = useState(false)
  const [activitiesError, setActivitiesError] = useState<string | null>(null)
  const [expandedActivity, setExpandedActivity] = useState<number | null>(null)
  const [activityLaps, setActivityLaps] = useState<Record<number, (AnalyzedLap | LapGroup)[]>>({})
  const [activityStreams, setActivityStreams] = useState<Record<number, HeartRateStream>>({})
  const [loadingLaps, setLoadingLaps] = useState<number | null>(null)

  const fetchActivities = useCallback(async () => {
    setIsLoadingActivities(true)
    setActivitiesError(null)
    try {
      const response = await fetch("/api/mock/activities")
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Could not fetch mock activities")
      }

      setActivities(data)
    } catch (err) {
      setActivitiesError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setIsLoadingActivities(false)
    }
  }, [])

  useEffect(() => {
    fetchActivities()
  }, [fetchActivities])

  const fetchLaps = async (activityId: number) => {
    setLoadingLaps(activityId)
    try {
      const lapsUrl = `/api/mock/activities/${activityId}/laps`
      const streamsUrl = `/api/mock/activities/${activityId}/streams`
      
      const [lapsResponse, streamsResponse] = await Promise.all([
        fetch(lapsUrl),
        fetch(streamsUrl),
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

      const lapsWithOriginal = laps.map((lap) => ({
        ...lap,
        original_distance: lap.distance,
      }))

      const analyzedLaps = analyzeLaps(lapsWithOriginal)
      const groupedLaps = groupConsecutiveWorkLaps(analyzedLaps)

      setActivityLaps((prev) => ({ ...prev, [activityId]: groupedLaps }))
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

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold">Mock Workouts</h1>
              <p className="text-sm text-muted-foreground">
                Test data from __tests__/testdata/
              </p>
            </div>
          </div>
          <Button onClick={fetchActivities} variant="outline" size="sm" disabled={isLoadingActivities}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isLoadingActivities ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {/* Error */}
        {activitiesError && (
          <div className="bg-destructive/10 text-destructive p-4 rounded-lg">
            {activitiesError}
          </div>
        )}

        {/* Activities List */}
        {isLoadingActivities ? (
          <div className="text-center py-8 text-muted-foreground">Loading activities...</div>
        ) : activities.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No mock activities found. Add test data to __tests__/testdata/
          </div>
        ) : (
          <div className="space-y-4">
            {activities.map((activity) => {
              const isExpanded = expandedActivity === activity.id
              const laps = activityLaps[activity.id]
              const stream = activityStreams[activity.id]
              const isLoading = loadingLaps === activity.id

              return (
                <div
                  key={activity.id}
                  className="border rounded-lg p-4 bg-card space-y-4"
                >
                  {/* Activity Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <Activity className="h-5 w-5 text-primary" />
                        <h3 className="font-semibold text-lg">{activity.name}</h3>
                        <span className="text-xs bg-muted px-2 py-1 rounded">
                          Mock Data
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-4 w-4" />
                          {formatDate(activity.start_date_local)}
                        </div>
                        <div>{formatTime(activity.moving_time)}</div>
                        <div>{formatDistance(activity.distance)} km</div>
                        {activity.average_heartrate && (
                          <div>Avg HR: {Math.round(activity.average_heartrate)} bpm</div>
                        )}
                      </div>
                    </div>
                    <Button
                      onClick={() => selectActivity(activity.id)}
                      variant="ghost"
                      size="sm"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <RefreshCw className="h-4 w-4 animate-spin" />
                      ) : (
                        <ChevronDown
                          className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                        />
                      )}
                    </Button>
                  </div>

                  {/* Laps */}
                  {isExpanded && laps && (
                    <div className="border-t pt-4">
                      <ActivityLaps laps={laps} stream={stream} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function ActivityLaps({ laps, stream }: { laps: (AnalyzedLap | LapGroup)[]; stream?: HeartRateStream }) {
  const { minHR, maxHR } = getHRRange(stream?.heartrate || laps)
  let lapCounter = 0

  // Flatten lap groups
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
            useRawData={true}
          />
        )
      })}
    </div>
  )
}
