import { type NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const authHeader = request.headers.get("Authorization")
  const token = authHeader?.replace("Bearer ", "")

  if (!token) {
    return NextResponse.json({ error: "Mangler autorisasjon" }, { status: 401 })
  }

  try {
    const response = await fetch(
      `https://www.strava.com/api/v3/activities/${id}/streams?keys=heartrate,time&key_by_type=true&resolution=high&series_type=time`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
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

    // Handle both array format and keyed format from Strava API
    let heartrate: number[] | null = null
    let time: number[] | null = null

    if (Array.isArray(data)) {
      // Array format: [{ type: "heartrate", data: [...] }, { type: "time", data: [...] }]
      for (const stream of data) {
        if (stream.type === "heartrate") {
          heartrate = stream.data
        } else if (stream.type === "time") {
          time = stream.data
        }
      }
    } else {
      // Keyed format: { heartrate: { data: [...] }, time: { data: [...] } }
      heartrate = data.heartrate?.data || null
      time = data.time?.data || null
    }

    return NextResponse.json({ heartrate, time })
  } catch (error) {
    console.error("Strava streams error:", error)
    return NextResponse.json({ error: "Kunne ikke hente streams" }, { status: 500 })
  }
}
