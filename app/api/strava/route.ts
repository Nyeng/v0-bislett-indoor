import { type NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  const clientId = process.env.STRAVA_CLIENT_ID

  if (!clientId) {
    return NextResponse.json({ error: "Strava er ikke konfigurert" }, { status: 500 })
  }

  const searchParams = request.nextUrl.searchParams
  const redirectUri = searchParams.get("redirect_uri")

  if (!redirectUri) {
    return NextResponse.json({ error: "redirect_uri mangler" }, { status: 400 })
  }

  const scope = "activity:read_all"

  const authUrl = `https://www.strava.com/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${scope}`

  return NextResponse.json({ authUrl })
}
