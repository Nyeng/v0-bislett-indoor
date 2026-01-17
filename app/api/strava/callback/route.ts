import { type NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  const { code } = await request.json()

  const clientId = process.env.STRAVA_CLIENT_ID
  const clientSecret = process.env.STRAVA_CLIENT_SECRET

  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: "Strava er ikke konfigurert" }, { status: 500 })
  }

  try {
    const response = await fetch("https://www.strava.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      console.error("Strava token error:", error)
      return NextResponse.json({ error: "Kunne ikke få tilgang til Strava" }, { status: 400 })
    }

    const data = await response.json()

    return NextResponse.json({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at,
    })
  } catch (error) {
    console.error("Strava callback error:", error)
    return NextResponse.json({ error: "Noe gikk galt" }, { status: 500 })
  }
}
