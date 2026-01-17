import { type NextRequest, NextResponse } from "next/server"

const REQUIRED_HASHTAG = "#bi200"

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("Authorization")
  const token = authHeader?.replace("Bearer ", "")

  if (!token) {
    return NextResponse.json({ error: "Mangler autorisasjon" }, { status: 401 })
  }

  try {
    const response = await fetch("https://www.strava.com/api/v3/athlete/activities?per_page=50", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      if (response.status === 401) {
        return NextResponse.json({ error: "Token utløpt" }, { status: 401 })
      }
      throw new Error("Kunne ikke hente aktiviteter")
    }

    const activities = await response.json()

    const runs = activities.filter(
      (a: { type?: string; sport_type?: string }) =>
        a.type === "Run" && (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
    )

    const detailedActivities = await Promise.all(
      runs.slice(0, 30).map(async (activity: { id: number }) => {
        try {
          const detailResponse = await fetch(`https://www.strava.com/api/v3/activities/${activity.id}`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          })
          if (detailResponse.ok) {
            return await detailResponse.json()
          }
          return null
        } catch {
          return null
        }
      }),
    )

    const filteredActivities = detailedActivities.filter((activity) => {
      if (!activity) return false
      const nameMatch = activity.name?.toLowerCase().includes(REQUIRED_HASHTAG.toLowerCase())
      const descMatch = activity.description?.toLowerCase().includes(REQUIRED_HASHTAG.toLowerCase())
      return nameMatch || descMatch
    })

    return NextResponse.json(filteredActivities)
  } catch (error) {
    console.error("Strava activities error:", error)
    return NextResponse.json({ error: "Kunne ikke hente aktiviteter" }, { status: 500 })
  }
}
