import { NextResponse } from "next/server"
import { readFileSync } from "fs"
import { join } from "path"
import { getActivityToFolderMap } from "@/lib/mock-data-helper"

/**
 * Mock endpoint for Strava activity laps
 * Returns laps from testdata/{folder}/laps.json based on activity ID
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

    // Convert raw Strava API format to the format expected by the app
    const convertedLaps = laps.map((lap: any) => ({
      id: lap.id,
      name: lap.name,
      elapsed_time: lap.elapsed_time,
      moving_time: lap.moving_time,
      distance: lap.distance,
      average_speed: lap.average_speed,
      lap_index: lap.lap_index,
      start_index: lap.start_index,
      end_index: lap.end_index,
      average_heartrate: lap.average_heartrate,
      max_heartrate: lap.max_heartrate,
    }))

    return NextResponse.json(convertedLaps)
  } catch (error) {
    console.error("Mock laps error:", error)
    return NextResponse.json(
      { error: "Kunne ikke hente mock laps" },
      { status: 500 },
    )
  }
}
