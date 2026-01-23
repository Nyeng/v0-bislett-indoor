import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { getTokenById, isTokenExpired, getValidAccessToken } from "@/lib/strava-token-service"

export async function GET() {
  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ 
        status: "unauthenticated",
        connected: false 
      })
    }

    const token = await getTokenById(sessionId)
    if (!token) {
      return NextResponse.json({ 
        status: "unauthenticated",
        connected: false 
      })
    }

    // Check if token is expired and can't be refreshed
    if (isTokenExpired(token.expires_at)) {
      const validToken = await getValidAccessToken(sessionId)
      if (!validToken) {
        // Token refresh failed, session is expired
        return NextResponse.json({ 
          status: "expired",
          connected: false,
          message: "Session utløpt, logg inn på nytt"
        })
      }
    }

    // Fetch athlete info from Strava
    let user = null
    try {
      const accessToken = await getValidAccessToken(sessionId)
      if (accessToken) {
        const athleteResponse = await fetch("https://www.strava.com/api/v3/athlete", {
          headers: { Authorization: `Bearer ${accessToken}` }
        })
        if (athleteResponse.ok) {
          const athlete = await athleteResponse.json()
          user = {
            id: athlete.id,
            name: `${athlete.firstname} ${athlete.lastname}`,
            firstName: athlete.firstname,
            avatar: athlete.profile_medium || athlete.profile,
          }
        }
      }
    } catch {
      // Continue without user info if fetch fails
    }

    return NextResponse.json({
      status: "authenticated",
      connected: true,
      athlete_id: token.strava_athlete_id,
      user,
    })
  } catch (error) {
    console.error("Session check error:", error)
    return NextResponse.json({ 
      status: "unauthenticated",
      connected: false 
    })
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies()
    cookieStore.delete("strava_session")
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Session delete error:", error)
    return NextResponse.json({ error: "Kunne ikke logge ut" }, { status: 500 })
  }
}
