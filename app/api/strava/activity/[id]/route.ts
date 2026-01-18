import { type NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const authHeader = request.headers.get("Authorization")
  const token = authHeader?.replace("Bearer ", "")

  if (!token) {
    return NextResponse.json({ error: "Mangler autorisasjon" }, { status: 401 })
  }

  // Validate that id is a number
  const activityId = Number.parseInt(id, 10)
  if (Number.isNaN(activityId) || activityId <= 0) {
    return NextResponse.json({ error: "Ugyldig aktivitets-ID. Må være et positivt tall." }, { status: 400 })
  }

  try {
    const response = await fetch(`https://www.strava.com/api/v3/activities/${activityId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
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

    // Verify it's a run activity
    if (activity.type !== "Run") {
      return NextResponse.json({ 
        error: "Denne aktiviteten er ikke en løpeøkt.", 
        type: activity.type 
      }, { status: 400 })
    }

    return NextResponse.json(activity)
  } catch (error) {
    console.error("Strava activity fetch error:", error)
    return NextResponse.json({ error: "Kunne ikke hente aktivitet" }, { status: 500 })
  }
}
