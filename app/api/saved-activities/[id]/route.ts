import { type NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { getTokenById } from "@/lib/strava-token-service"
import { getSavedActivityById, deleteSavedActivity } from "@/lib/saved-activities-service"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ error: "Not logged in" }, { status: 401 })
    }

    const token = await getTokenById(sessionId)
    if (!token) {
      return NextResponse.json({ error: "Invalid session" }, { status: 401 })
    }

    const activity = await getSavedActivityById(id)
    if (!activity) {
      return NextResponse.json({ error: "Workout not found" }, { status: 404 })
    }

    // Verify ownership
    if (activity.strava_athlete_id !== token.strava_athlete_id) {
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
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ error: "Not logged in" }, { status: 401 })
    }

    const token = await getTokenById(sessionId)
    if (!token) {
      return NextResponse.json({ error: "Ugyldig sesjon" }, { status: 401 })
    }

    const deleted = await deleteSavedActivity(id, token.strava_athlete_id)
    if (!deleted) {
      return NextResponse.json({ error: "Workout not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting saved activity:", error)
    return NextResponse.json({ error: "Could not delete workout" }, { status: 500 })
  }
}
