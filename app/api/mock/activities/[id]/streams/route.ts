import { NextResponse } from "next/server"
import { readFileSync } from "fs"
import { join } from "path"
import { getActivityToFolderMap } from "@/lib/mock-data-helper"

/**
 * MOCK: Strava activity streams from file (used when NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK=true).
 * Returns streams from testdata/{folder}/streams.json based on activity ID.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const activityId = Number.parseInt(id, 10)

    const activityToFolder = getActivityToFolderMap()
    const folder = activityToFolder[activityId]
    if (!folder) {
      return NextResponse.json(
        { heartrate: null, time: null },
        { status: 200 }, // Return empty streams instead of 404 to match real API behavior
      )
    }

    const streamsPath = join(process.cwd(), "__tests__", "testdata", folder, "streams.json")
    const streamData = JSON.parse(readFileSync(streamsPath, "utf-8"))

    // Return in the format expected by the app
    return NextResponse.json({
      heartrate: streamData.heartrate || null,
      time: streamData.time || null,
    })
  } catch (error) {
    console.error("Mock streams error:", error)
    // Return empty streams on error (matching real API behavior when streams don't exist)
    return NextResponse.json({ heartrate: null, time: null })
  }
}
