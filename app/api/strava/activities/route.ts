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

    const runs = activities.filter(
      (a: { type?: string; sport_type?: string }) =>
        a.type === "Run" && (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
    )

    const matchedByName: typeof runs = []
    const needsDetailCheck: typeof runs = []

    for (const activity of runs.slice(0, 15)) {
      const nameMatch = activity.name?.toLowerCase().includes(REQUIRED_HASHTAG.toLowerCase())
      if (nameMatch) {
        matchedByName.push(activity)
      } else {
        needsDetailCheck.push(activity)
      }
    }

    const matchedByDescription: typeof runs = []

    // Only check first 5 activities for description to save API calls
    for (const activity of needsDetailCheck.slice(0, 5)) {
      try {
        const detailResponse = await fetch(`https://www.strava.com/api/v3/activities/${activity.id}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })
        if (detailResponse.ok) {
          const detail = await detailResponse.json()
          const descMatch = detail.description?.toLowerCase().includes(REQUIRED_HASHTAG.toLowerCase())
          if (descMatch) {
            matchedByDescription.push(detail)
          }
        }
      } catch {
        // Skip failed requests
      }
    }

    const allMatched = [
      ...matchedByName.map((a: { id: number }) => {
        // For name matches, we still need to fetch details for the full activity info
        return a
      }),
      ...matchedByDescription,
    ]

    const finalActivities = await Promise.all(
      matchedByName.slice(0, 10).map(async (activity: { id: number }) => {
        try {
          const detailResponse = await fetch(`https://www.strava.com/api/v3/activities/${activity.id}`, {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          })
          if (detailResponse.ok) {
            return detailResponse.json()
          }
        } catch {
          // Return basic info if detail fetch fails
        }
        return activity
      }),
    )

    // Combine and deduplicate
    const combined = [...finalActivities, ...matchedByDescription]
    const uniqueIds = new Set<number>()
    const uniqueActivities = combined.filter((a) => {
      if (!a || uniqueIds.has(a.id)) return false
      uniqueIds.add(a.id)
      return true
    })

    return NextResponse.json(uniqueActivities)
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
