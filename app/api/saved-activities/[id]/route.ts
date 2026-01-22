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
      return NextResponse.json({ error: "Ikke innlogget" }, { status: 401 })
    }

    const token = await getTokenById(sessionId)
    if (!token) {
      return NextResponse.json({ error: "Ugyldig sesjon" }, { status: 401 })
    }

    const activity = await getSavedActivityById(id)
    if (!activity) {
      return NextResponse.json({ error: "Økt ikke funnet" }, { status: 404 })
    }

    // Verify ownership
    if (activity.strava_athlete_id !== token.strava_athlete_id) {
      return NextResponse.json({ error: "Ingen tilgang" }, { status: 403 })
    }

    const response = NextResponse.json(activity)
    // Cache individual activity lookups
    response.headers.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
    return response
  } catch (error) {
    console.error("Error fetching saved activity:", error)
    return NextResponse.json({ error: "Kunne ikke hente økt" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ error: "Ikke innlogget" }, { status: 401 })
    }

    const token = await getTokenById(sessionId)
    if (!token) {
      return NextResponse.json({ error: "Ugyldig sesjon" }, { status: 401 })
    }

    const deleted = await deleteSavedActivity(id, token.strava_athlete_id)
    if (!deleted) {
      return NextResponse.json({ error: "Økt ikke funnet" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting saved activity:", error)
    return NextResponse.json({ error: "Kunne ikke slette økt" }, { status: 500 })
  }
}
