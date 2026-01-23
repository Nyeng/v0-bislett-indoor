import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { getTokenById, isTokenExpired, getValidAccessToken } from "@/lib/strava-token-service"

export async function GET() {
  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ connected: false })
    }

    const token = await getTokenById(sessionId)
    if (!token) {
      return NextResponse.json({ connected: false })
    }

    // Check if token is expired and try to refresh
    const accessToken = await getValidAccessToken(sessionId)
    if (!accessToken) {
      return NextResponse.json({ 
        connected: false,
        error: "Session utløpt, logg inn på nytt"
      })
    }

    // Fetch athlete info from Strava to get name and avatar
    try {
      const athleteResponse = await fetch("https://www.strava.com/api/v3/athlete", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      })

      if (athleteResponse.ok) {
        const athlete = await athleteResponse.json()
        return NextResponse.json({
          connected: true,
          user: {
            athlete_id: token.strava_athlete_id,
            athlete_name: `${athlete.firstname} ${athlete.lastname}`.trim(),
            athlete_avatar: athlete.profile_medium || athlete.profile,
          },
          expires_soon: isTokenExpired(token.expires_at),
        })
      }
    } catch (err) {
      console.error("Error fetching athlete info:", err)
      // Fallback to basic info if Strava API fails
    }

    // Fallback response with just athlete ID
    return NextResponse.json({
      connected: true,
      user: {
        athlete_id: token.strava_athlete_id,
        athlete_name: `Athlete ${token.strava_athlete_id}`,
      },
      expires_soon: isTokenExpired(token.expires_at),
    })
  } catch (error) {
    console.error("Session check error:", error)
    return NextResponse.json({ 
      connected: false,
      error: "Kunne ikke sjekke innloggingsstatus"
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
