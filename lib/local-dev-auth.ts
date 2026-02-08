import { cookies } from "next/headers"
import { getTokenById } from "./strava-token-service"

/**
 * Local development: when LOCAL_DEV_ATHLETE_ID is set, bypass Strava login and use that athlete.
 * Use with NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK for full local testing (file data + local DB).
 */
const LOCAL_DEV_ATHLETE_ID = process.env.LOCAL_DEV_ATHLETE_ID

export function isLocalDevAuthEnabled(): boolean {
  return Boolean(LOCAL_DEV_ATHLETE_ID && LOCAL_DEV_ATHLETE_ID.trim() !== "")
}

export function getLocalDevAthleteId(): number | null {
  if (!LOCAL_DEV_ATHLETE_ID) return null
  const id = Number(LOCAL_DEV_ATHLETE_ID)
  return Number.isNaN(id) ? null : id
}

/**
 * Resolve athlete ID for the current request: from session token, or from LOCAL_DEV_ATHLETE_ID when set.
 * Returns null if not authenticated.
 */
export async function getAthleteIdFromRequest(): Promise<number | null> {
  const cookieStore = await cookies()
  const sessionId = cookieStore.get("strava_session")?.value

  if (sessionId) {
    const token = await getTokenById(sessionId)
    if (token) return token.strava_athlete_id
  }

  const devId = getLocalDevAthleteId()
  if (devId != null) return devId

  return null
}
