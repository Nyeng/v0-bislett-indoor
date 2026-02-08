/**
 * Local Strava mock mode: use file-based test data instead of live Strava API.
 * Used for testing with your own Strava data (e.g. Bislett 5k) against local PostgreSQL.
 *
 * Set NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK=true in .env.local to enable.
 * When enabled, activities/laps/streams are loaded from __tests__/testdata (e.g. bislett-5k).
 * Saving still goes to your real DB (you must be logged in to Strava for session/athlete id).
 */
export const USE_LOCAL_STRAVA_MOCK =
  typeof process.env.NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK !== "undefined" &&
  process.env.NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK === "true"

/** Base path for Strava API when not mocking */
const STRAVA_API = "/api/strava"
/** Base path for mock API when USE_LOCAL_STRAVA_MOCK is true */
const MOCK_API = "/api/mock"

export function activitiesUrl(): string {
  return USE_LOCAL_STRAVA_MOCK ? `${MOCK_API}/activities` : `${STRAVA_API}/activities`
}

export function activityLapsUrl(activityId: number): string {
  return USE_LOCAL_STRAVA_MOCK
    ? `${MOCK_API}/activities/${activityId}/laps`
    : `${STRAVA_API}/activities/${activityId}/laps`
}

export function activityStreamsUrl(activityId: number): string {
  return USE_LOCAL_STRAVA_MOCK
    ? `${MOCK_API}/activities/${activityId}/streams`
    : `${STRAVA_API}/activities/${activityId}/streams`
}

export function activityByIdUrl(activityId: number): string {
  return USE_LOCAL_STRAVA_MOCK
    ? `${MOCK_API}/activity/${activityId}`
    : `${STRAVA_API}/activity/${activityId}`
}
