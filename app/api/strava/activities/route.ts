import { type NextRequest, NextResponse } from "next/server"

const REQUIRED_HASHTAG = "#bi200"

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("Authorization")
  const token = authHeader?.replace("Bearer ", "")

  if (!token) {
    return NextResponse.json({ error: "Mangler autorisasjon" }, { status: 401 })
  }

  try {
    console.log("[v0] Fetching Strava activities...")

    const response = await fetch("https://www.strava.com/api/v3/athlete/activities?per_page=50", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.log("[v0] Strava API error:", response.status, errorText)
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
    console.log("[v0] Got", activities.length, "total activities from Strava")

    const runs = activities.filter(
      (a: { type?: string; sport_type?: string }) =>
        a.type === "Run" && (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
    )
    console.log("[v0] Filtered to", runs.length, "run activities")

    const detailedActivities = await Promise.all(
      runs.slice(0, 30).map(async (activity: { id: number; name: string }) => {
        try {
          const detailResponse = await fetch(`https://www.strava.com/api/v3/activities/${activity.id}`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          })
          if (detailResponse.ok) {
            const detail = await detailResponse.json()
            console.log(
              "[v0] Activity:",
              activity.name,
              "| Description:",
              detail.description?.substring(0, 50) || "(none)",
            )
            return detail
          } else {
            console.log("[v0] Failed to fetch details for activity", activity.id, ":", detailResponse.status)
            return null
          }
        } catch (err) {
          console.log("[v0] Error fetching activity", activity.id, ":", err)
          return null
        }
      }),
    )

    const filteredActivities = detailedActivities.filter((activity) => {
      if (!activity) return false
      const nameMatch = activity.name?.toLowerCase().includes(REQUIRED_HASHTAG.toLowerCase())
      const descMatch = activity.description?.toLowerCase().includes(REQUIRED_HASHTAG.toLowerCase())
      const matched = nameMatch || descMatch
      if (matched) {
        console.log("[v0] MATCHED:", activity.name, "| nameMatch:", nameMatch, "| descMatch:", descMatch)
      }
      return matched
    })

    console.log("[v0] Final filtered activities:", filteredActivities.length)

    return NextResponse.json(filteredActivities)
  } catch (error) {
    console.error("[v0] Strava activities error:", error)
    return NextResponse.json(
      {
        error: "Kunne ikke hente aktiviteter",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    )
  }
}
