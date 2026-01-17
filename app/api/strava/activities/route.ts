import { type NextRequest, NextResponse } from "next/server"

const REQUIRED_HASHTAG = "#bi200"

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("Authorization")
  const token = authHeader?.replace("Bearer ", "")

  if (!token) {
    return NextResponse.json({ error: "Mangler autorisasjon" }, { status: 401 })
  }

  try {
    const response = await fetch("https://www.strava.com/api/v3/athlete/activities?per_page=20", {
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
        {
          error: "Kunne ikke hente aktiviteter",
          details: errorText,
          status: response.status,
        },
        { status: response.status },
      )
    }

    const activities = await response.json()

    // Only filter by type, let user choose which to import
    const runs = activities.filter(
      (a: { type?: string; sport_type?: string }) =>
        a.type === "Run" && (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
    )

    return NextResponse.json(runs)
  } catch (error) {
    console.error("Strava activities error:", error)
    return NextResponse.json(
      {
        error: "Kunne ikke hente aktiviteter",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    )
  }
}
