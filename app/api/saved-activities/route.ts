import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { getTokenById } from "@/lib/strava-token-service"
import { getSavedActivitiesLightweight, saveActivity, getCategories, getLabels } from "@/lib/saved-activities-service"

export const revalidate = 60 // Revalidate every 60 seconds

export async function GET() {
  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ error: "Ikke innlogget" }, { status: 401 })
    }

    const token = await getTokenById(sessionId)
    if (!token) {
      return NextResponse.json({ error: "Ugyldig sesjon" }, { status: 401 })
    }

    // Use lightweight query - excludes heavy streams and laps JSONB fields
    // These are only loaded when viewing a specific activity
    const [activities, categories, labels] = await Promise.all([
      getSavedActivitiesLightweight(token.strava_athlete_id),
      getCategories(token.strava_athlete_id),
      getLabels(token.strava_athlete_id),
    ])

    const response = NextResponse.json({ activities, categories, labels })
    
    // Add cache headers for client-side caching
    response.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
    
    return response
  } catch (error) {
    console.error("Error fetching saved activities:", error)
    return NextResponse.json({ error: "Kunne ikke hente lagrede økter" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ error: "Ikke innlogget" }, { status: 401 })
    }

    const token = await getTokenById(sessionId)
    if (!token) {
      return NextResponse.json({ error: "Ugyldig sesjon" }, { status: 401 })
    }

    const body = await request.json()

    const saved = await saveActivity({
      strava_athlete_id: token.strava_athlete_id,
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
    return NextResponse.json({ error: "Kunne ikke lagre økt" }, { status: 500 })
  }
}
