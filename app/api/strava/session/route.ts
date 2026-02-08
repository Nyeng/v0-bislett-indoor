import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { getTokenById, isTokenExpired } from "@/lib/strava-token-service"
import { getLocalDevAthleteId } from "@/lib/local-dev-auth"

export async function GET() {
  try {
    // Local dev: bypass login and report connected with hardcoded athlete ID
    const localDevAthleteId = getLocalDevAthleteId()
    if (localDevAthleteId != null) {
      return NextResponse.json({
        connected: true,
        athlete_id: localDevAthleteId,
        expires_soon: false,
        local_dev: true,
      })
    }

    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ connected: false })
    }

    const token = await getTokenById(sessionId)
    if (!token) {
      return NextResponse.json({ connected: false })
    }

    return NextResponse.json({
      connected: true,
      athlete_id: token.strava_athlete_id,
      expires_soon: isTokenExpired(token.expires_at),
    })
  } catch (error) {
    console.error("Session check error:", error)
    return NextResponse.json({ connected: false })
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies()
    cookieStore.delete("strava_session")
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Session delete error:", error)
    return NextResponse.json({ error: "Could not log out" }, { status: 500 })
  }
}
