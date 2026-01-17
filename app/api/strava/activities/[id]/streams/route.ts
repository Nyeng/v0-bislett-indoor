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
      `https://www.strava.com/api/v3/activities/${id}/streams?keys=heartrate,time&key_by_type=true`,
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
      // Noen aktiviteter har ikke heartrate data
      if (response.status === 404) {
        return NextResponse.json({ heartrate: null, time: null })
      }
      throw new Error("Kunne ikke hente streams")
    }

    const data = await response.json()

    return NextResponse.json({
      heartrate: data.heartrate?.data || null,
      time: data.time?.data || null,
    })
  } catch (error) {
    console.error("Strava streams error:", error)
    return NextResponse.json({ error: "Kunne ikke hente streams" }, { status: 500 })
  }
}
