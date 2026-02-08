import { NextResponse } from "next/server"
import { readFileSync } from "fs"
import { join } from "path"
import { getActivityToFolderMap } from "@/lib/mock-data-helper"

/**
 * MOCK: Strava activity laps from file (used when NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK=true).
 * Returns laps from testdata/{folder}/laps.json based on activity ID (see mock-data-helper mappings).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const activityId = Number.parseInt(id, 10)

    const activityToFolder = getActivityToFolderMap()
    const folder = activityToFolder[activityId]
    if (!folder) {
      return NextResponse.json(
        { error: `No test data found for activity ${activityId}. Add mapping in ACTIVITY_TO_FOLDER.` },
        { status: 404 },
      )
    }

    const lapsPath = join(process.cwd(), "__tests__", "testdata", folder, "laps.json")
    const laps = JSON.parse(readFileSync(lapsPath, "utf-8"))

    // Return full lap objects (same as Strava API) so analyzer and override logic get all fields
    return NextResponse.json(laps)
  } catch (error) {
    console.error("Mock laps error:", error)
    return NextResponse.json(
      { error: "Could not fetch mock laps" },
      { status: 500 },
    )
  }
}
