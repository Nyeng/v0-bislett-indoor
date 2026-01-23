import { type NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  const { refresh_token } = await request.json()

  const clientId = process.env.STRAVA_CLIENT_ID
  const clientSecret = process.env.STRAVA_CLIENT_SECRET

    if (!clientId || !clientSecret) {
      return NextResponse.json({ error: "Strava is not configured" }, { status: 500 })
    }

  try {
    const response = await fetch("https://www.strava.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token,
        grant_type: "refresh_token",
      }),
    })

    if (!response.ok) {
      return NextResponse.json({ error: "Could not refresh token" }, { status: 400 })
    }

    const data = await response.json()

    return NextResponse.json({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at,
    })
  } catch (error) {
    console.error("Strava refresh error:", error)
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
  }
}
