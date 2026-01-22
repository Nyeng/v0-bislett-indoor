import { NextResponse } from "next/server"
import { readFileSync } from "fs"
import { join } from "path"

/**
 * Mock endpoint for Strava activities
 * Returns activities from testdata/activities.json
 */
export async function GET() {
  try {
    const testDataPath = join(process.cwd(), "__tests__", "testdata", "activities.json")
    const activities = JSON.parse(readFileSync(testDataPath, "utf-8"))

    // Filter to only Run activities (matching real API behavior)
    const runs = activities.filter(
      (a: { type?: string; sport_type?: string }) =>
        a.type === "Run" && (a.sport_type === "Run" || a.sport_type === "IndoorRun" || a.sport_type === "Treadmill"),
    )

    return NextResponse.json(runs)
  } catch (error) {
    console.error("Mock activities error:", error)
    return NextResponse.json(
      { error: "Could not fetch mock activities" },
      { status: 500 },
    )
  }
}
