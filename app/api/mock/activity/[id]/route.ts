import { NextResponse } from "next/server"
import { readFileSync } from "fs"
import { join } from "path"

/**
 * Mock endpoint: get a single activity by ID.
 * Used when NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK is true (local testing with file-based data).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const activityId = Number.parseInt(id, 10)
    if (Number.isNaN(activityId) || activityId <= 0) {
      return NextResponse.json({ error: "Invalid activity ID" }, { status: 400 })
    }

    const testDataPath = join(process.cwd(), "__tests__", "testdata", "activities.json")
    const activities: { id: number; type?: string }[] = JSON.parse(readFileSync(testDataPath, "utf-8"))
    const activity = activities.find((a) => a.id === activityId)

    if (!activity) {
      return NextResponse.json(
        { error: "Activity not found in mock data. Use an ID from the mock activities list." },
        { status: 404 },
      )
    }

    if (activity.type !== "Run") {
      return NextResponse.json(
        { error: "This activity is not a running workout.", type: activity.type },
        { status: 400 },
      )
    }

    return NextResponse.json(activity)
  } catch (error) {
    console.error("Mock activity by id error:", error)
    return NextResponse.json({ error: "Could not fetch mock activity" }, { status: 500 })
  }
}
