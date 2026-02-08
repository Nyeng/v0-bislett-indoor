import { NextResponse } from "next/server"
import { getAthleteIdFromRequest } from "@/lib/local-dev-auth"
import { getSavedActivities, saveActivity, getCategories, getLabels } from "@/lib/saved-activities-service"

export async function GET() {
  try {
    const athleteId = await getAthleteIdFromRequest()
    if (athleteId == null) {
      return NextResponse.json({ error: "Not logged in" }, { status: 401 })
    }

    const [activities, categories, labels] = await Promise.all([
      getSavedActivities(athleteId),
      getCategories(athleteId),
      getLabels(athleteId),
    ])

    return NextResponse.json({ activities, categories, labels })
  } catch (error) {
    console.error("Error fetching saved activities:", error)
    return NextResponse.json({ error: "Could not fetch saved workouts" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const athleteId = await getAthleteIdFromRequest()
    if (athleteId == null) {
      return NextResponse.json({ error: "Not logged in" }, { status: 401 })
    }

    const body = await request.json()

    const saved = await saveActivity({
      strava_athlete_id: athleteId,
      strava_activity_id: body.strava_activity_id,
      name: body.name,
      sport_type: body.sport_type,
      start_date: body.start_date,
      elapsed_time: body.elapsed_time,
      moving_time: body.moving_time,
      distance_total: body.distance_total,
      category: body.category,
      labels: body.labels || [],
      streams: body.streams,
      laps: body.laps,
      description: body.description || null,
      private_note: body.private_note || null,
    })

    return NextResponse.json(saved)
  } catch (error) {
    console.error("Error saving activity:", error)
    return NextResponse.json({ error: "Could not save workout" }, { status: 500 })
  }
}
