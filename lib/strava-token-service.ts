import { sql } from "./db"

export type StoredToken = {
  id: string
  strava_athlete_id: number
  access_token: string
  refresh_token: string
  expires_at: number
}

export async function getTokenByAthleteId(athleteId: number): Promise<StoredToken | null> {
  const result = await sql`
    SELECT id, strava_athlete_id, access_token, refresh_token, expires_at
    FROM strava_tokens
    WHERE strava_athlete_id = ${athleteId}
  `
  return result[0] as StoredToken | null
}

export async function getTokenById(id: string): Promise<StoredToken | null> {
  const result = await sql`
    SELECT id, strava_athlete_id, access_token, refresh_token, expires_at
    FROM strava_tokens
    WHERE id = ${id}
  `
  return result[0] as StoredToken | null
}

export async function upsertToken(
  athleteId: number,
  accessToken: string,
  refreshToken: string,
  expiresAt: number
): Promise<StoredToken> {
  const result = await sql`
    INSERT INTO strava_tokens (strava_athlete_id, access_token, refresh_token, expires_at)
    VALUES (${athleteId}, ${accessToken}, ${refreshToken}, ${expiresAt})
    ON CONFLICT (strava_athlete_id)
    DO UPDATE SET
      access_token = ${accessToken},
      refresh_token = ${refreshToken},
      expires_at = ${expiresAt},
      updated_at = NOW()
    RETURNING id, strava_athlete_id, access_token, refresh_token, expires_at
  `
  return result[0] as StoredToken
}

export async function deleteToken(athleteId: number): Promise<void> {
  await sql`
    DELETE FROM strava_tokens
    WHERE strava_athlete_id = ${athleteId}
  `
}

export function isTokenExpired(expiresAt: number): boolean {
  // Add 60 second buffer
  return Date.now() / 1000 > expiresAt - 60
}

export async function refreshStravaToken(refreshToken: string): Promise<{
  access_token: string
  refresh_token: string
  expires_at: number
} | null> {
  try {
    const response = await fetch("https://www.strava.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: process.env.STRAVA_CLIENT_ID,
        client_secret: process.env.STRAVA_CLIENT_SECRET,
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
    })

    if (!response.ok) {
      console.error("Failed to refresh Strava token:", await response.text())
      return null
    }

    return await response.json()
  } catch (error) {
    console.error("Error refreshing Strava token:", error)
    return null
  }
}

export async function updateTokenById(
  id: string,
  accessToken: string,
  refreshToken: string,
  expiresAt: number
): Promise<void> {
  await sql`
    UPDATE strava_tokens
    SET access_token = ${accessToken},
        refresh_token = ${refreshToken},
        expires_at = ${expiresAt},
        updated_at = NOW()
    WHERE id = ${id}
  `
}

export async function getValidAccessToken(sessionId: string): Promise<string | null> {
  const token = await getTokenById(sessionId)
  if (!token) return null

  if (!isTokenExpired(token.expires_at)) {
    return token.access_token
  }

  // Token expired, refresh it
  const refreshed = await refreshStravaToken(token.refresh_token)
  if (!refreshed) return null

  // Update the same token record by ID
  await updateTokenById(
    sessionId,
    refreshed.access_token,
    refreshed.refresh_token,
    refreshed.expires_at
  )

  return refreshed.access_token
}
