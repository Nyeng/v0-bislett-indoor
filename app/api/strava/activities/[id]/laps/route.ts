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

    const response = await fetch(`https://www.strava.com/api/v3/activities/${id}/laps`, {
      headers: { Authorization: `Bearer ${token}` },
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
