import { type NextRequest, NextResponse } from "next/server"
import { upsertToken } from "@/lib/strava-token-service"
import { cookies } from "next/headers"

export async function POST(request: NextRequest) {
  const { code } = await request.json()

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
        code,
        grant_type: "authorization_code",
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      console.error("Strava token error:", error)
      return NextResponse.json({ error: "Could not access Strava" }, { status: 400 })
    }

    const data = await response.json()

    // Store token in database
    const storedToken = await upsertToken(
      data.athlete.id,
      data.access_token,
      data.refresh_token,
      data.expires_at
    )

    // Set session cookie with token ID (not the actual tokens)
    const cookieStore = await cookies()
    cookieStore.set("strava_session", storedToken.id, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: "/",
    })

    return NextResponse.json({
      success: true,
      athlete_id: data.athlete.id,
      athlete_name: `${data.athlete.firstname} ${data.athlete.lastname}`,
    })
  } catch (error) {
    console.error("Strava callback error:", error)
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
  }
}
