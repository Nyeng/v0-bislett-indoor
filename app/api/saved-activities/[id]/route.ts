import { type NextRequest, NextResponse } from "next/server"
import { getAthleteIdFromRequest } from "@/lib/local-dev-auth"
import { getSavedActivityById, deleteSavedActivity } from "@/lib/saved-activities-service"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const athleteId = await getAthleteIdFromRequest()
    if (athleteId == null) {
      return NextResponse.json({ error: "Not logged in" }, { status: 401 })
    }

    const activity = await getSavedActivityById(id)
    if (!activity) {
      return NextResponse.json({ error: "Workout not found" }, { status: 404 })
    }

    if (activity.strava_athlete_id !== athleteId) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 })
    }

    return NextResponse.json(activity)
  } catch (error) {
    console.error("Error fetching saved activity:", error)
    return NextResponse.json({ error: "Could not fetch workout" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const athleteId = await getAthleteIdFromRequest()
    if (athleteId == null) {
      return NextResponse.json({ error: "Not logged in" }, { status: 401 })
    }

    const deleted = await deleteSavedActivity(id, athleteId)
    if (!deleted) {
      return NextResponse.json({ error: "Workout not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting saved activity:", error)
    return NextResponse.json({ error: "Could not delete workout" }, { status: 500 })
  }
}
