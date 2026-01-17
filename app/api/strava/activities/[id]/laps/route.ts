import { type NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const authHeader = request.headers.get("Authorization")
  const token = authHeader?.replace("Bearer ", "")

  if (!token) {
    return NextResponse.json({ error: "Mangler autorisasjon" }, { status: 401 })
  }

  try {
    const response = await fetch(`https://www.strava.com/api/v3/activities/${id}/laps`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      if (response.status === 401) {
        return NextResponse.json({ error: "Token utløpt" }, { status: 401 })
      }
      throw new Error("Kunne ikke hente laps")
    }

    const laps = await response.json()
    return NextResponse.json(laps)
  } catch (error) {
    console.error("Strava laps error:", error)
    return NextResponse.json({ error: "Kunne ikke hente laps" }, { status: 500 })
  }
}
