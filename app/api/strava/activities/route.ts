import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { getValidAccessToken } from "@/lib/strava-token-service"

export const revalidate = 300 // Revalidate every 5 minutes

export async function GET() {
  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ error: "Ikke innlogget" }, { status: 401 })
    }

    const token = await getValidAccessToken(sessionId)
    if (!token) {
      return NextResponse.json({ error: "Token utløpt, vennligst logg inn på nytt" }, { status: 401 })
    }

    const response = await fetch("https://www.strava.com/api/v3/athlete/activities?per_page=15", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      const errorText = await response.text()
      if (response.status === 401) {
        return NextResponse.json({ error: "Token utløpt" }, { status: 401 })
      }
      return NextResponse.json(
        { error: "Kunne ikke hente aktiviteter", details: errorText },
        { status: response.status },
      )
    }

    const activities = await response.json()

    const runs = activities.filter(
      (a: { type?: string; sport_type?: string }) =>
        a.type === "Run" && (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
    )

    const response = NextResponse.json(runs)
    // Cache for 5 minutes, allow stale for 10 minutes
    response.headers.set('Cache-Control', 'private, s-maxage=300, stale-while-revalidate=600')
    return response
  } catch (error) {
    console.error("Strava activities error:", error)
    return NextResponse.json(
      { error: "Kunne ikke hente aktiviteter" },
      { status: 500 },
    )
  }
}
