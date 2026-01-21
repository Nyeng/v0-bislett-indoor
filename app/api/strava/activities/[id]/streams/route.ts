import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { getValidAccessToken } from "@/lib/strava-token-service"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get("strava_session")?.value

    if (!sessionId) {
      return NextResponse.json({ error: "Ikke innlogget" }, { status: 401 })
    }

    const token = await getValidAccessToken(sessionId)
    if (!token) {
      return NextResponse.json({ error: "Token utløpt" }, { status: 401 })
    }

    const response = await fetch(
      `https://www.strava.com/api/v3/activities/${id}/streams?keys=heartrate,time&key_by_type=true&resolution=high&series_type=time`,
      { headers: { Authorization: `Bearer ${token}` } },
    )

    if (!response.ok) {
      if (response.status === 401) {
        return NextResponse.json({ error: "Token utløpt" }, { status: 401 })
      }
      if (response.status === 404) {
        return NextResponse.json({ heartrate: null, time: null })
      }
      return NextResponse.json({ error: "Kunne ikke hente streams" }, { status: response.status })
    }

    const data = await response.json()

    let heartrate: number[] | null = null
    let time: number[] | null = null

    if (Array.isArray(data)) {
      for (const stream of data) {
        if (stream.type === "heartrate") heartrate = stream.data
        else if (stream.type === "time") time = stream.data
      }
    } else {
      heartrate = data.heartrate?.data || null
      time = data.time?.data || null
    }

    return NextResponse.json({ heartrate, time })
  } catch (error) {
    console.error("Strava streams error:", error)
    return NextResponse.json({ error: "Kunne ikke hente streams" }, { status: 500 })
  }
}
