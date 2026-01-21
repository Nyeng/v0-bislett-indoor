import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { getValidAccessToken } from "@/lib/strava-token-service"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const activityId = Number.parseInt(id, 10)
  if (Number.isNaN(activityId) || activityId <= 0) {
    return NextResponse.json({ error: "Ugyldig aktivitets-ID. Må være et positivt tall." }, { status: 400 })
  }

  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ error: "Ikke innlogget" }, { status: 401 })
    }

    const token = await getValidAccessToken(sessionId)
    if (!token) {
      return NextResponse.json({ error: "Token utløpt" }, { status: 401 })
    }

    const response = await fetch(`https://www.strava.com/api/v3/activities/${activityId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    if (!response.ok) {
      if (response.status === 401) {
        return NextResponse.json({ error: "Token utløpt" }, { status: 401 })
      }
      if (response.status === 404) {
        return NextResponse.json({ error: "Aktiviteten ble ikke funnet. Sjekk at ID-en er korrekt." }, { status: 404 })
      }
      return NextResponse.json({ error: "Kunne ikke hente aktivitet" }, { status: response.status })
    }

    const activity = await response.json()

    if (activity.type !== "Run") {
      return NextResponse.json({ error: "Denne aktiviteten er ikke en løpeøkt.", type: activity.type }, { status: 400 })
    }

    return NextResponse.json(activity)
  } catch (error) {
    console.error("Strava activity fetch error:", error)
    return NextResponse.json({ error: "Kunne ikke hente aktivitet" }, { status: 500 })
  }
}
