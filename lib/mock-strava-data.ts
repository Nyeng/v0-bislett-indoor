import type { StravaLap } from "./bislett-laps-analyzer"

// Mock Strava Activity
export const MOCK_STRAVA_ACTIVITY = {
  id: 17078661778,
  name: "8 runder + 4 x 2 runder #bi200",
  type: "Run",
  sport_type: "Run",
  start_date: "2026-01-17T09:00:01Z",
  start_date_local: "2026-01-17T10:00:01Z",
  distance: 9443.44,
  moving_time: 3069,
  elapsed_time: 3174,
  average_speed: 3.08,
  max_speed: 4.843,
  average_heartrate: 171.1,
  max_heartrate: 190,
}

// Mock Strava Laps - Real data with correct start_index/end_index from Strava API
export const MOCK_STRAVA_LAPS: StravaLap[] = [
  { id: 60948477706, name: "Lap 1", elapsed_time: 809, moving_time: 707, distance: 1784.68, average_speed: 2.52, lap_index: 1, start_index: 0, end_index: 133, average_heartrate: 147, max_heartrate: 165 },
  { id: 60948477723, name: "Lap 2", elapsed_time: 123, moving_time: 123, distance: 437.12, average_speed: 3.55, lap_index: 2, start_index: 134, end_index: 163, average_heartrate: 166.3, max_heartrate: 176 },
  { id: 60948477750, name: "Lap 3", elapsed_time: 123, moving_time: 123, distance: 452.54, average_speed: 3.68, lap_index: 3, start_index: 164, end_index: 188, average_heartrate: 175.3, max_heartrate: 179 },
  { id: 60948477775, name: "Lap 4", elapsed_time: 247, moving_time: 247, distance: 913.43, average_speed: 3.7, lap_index: 4, start_index: 189, end_index: 238, average_heartrate: 179.9, max_heartrate: 184 },
  { id: 60948477806, name: "Lap 5", elapsed_time: 122, moving_time: 122, distance: 458.31, average_speed: 3.76, lap_index: 5, start_index: 239, end_index: 265, average_heartrate: 182.9, max_heartrate: 187 },
  { id: 60948477835, name: "Lap 6", elapsed_time: 123, moving_time: 123, distance: 469.78, average_speed: 3.82, lap_index: 6, start_index: 266, end_index: 292, average_heartrate: 182.5, max_heartrate: 185 },
  { id: 60948477864, name: "Lap 7", elapsed_time: 121, moving_time: 121, distance: 458.13, average_speed: 3.79, lap_index: 7, start_index: 293, end_index: 320, average_heartrate: 184.7, max_heartrate: 188 },
  { id: 60948477898, name: "Lap 8", elapsed_time: 109, moving_time: 109, distance: 78.51, average_speed: 0.72, lap_index: 8, start_index: 321, end_index: 344, average_heartrate: 156.2, max_heartrate: 185 },
  { id: 60948477932, name: "Lap 9", elapsed_time: 228, moving_time: 228, distance: 924.8, average_speed: 4.06, lap_index: 9, start_index: 345, end_index: 399, average_heartrate: 182.6, max_heartrate: 190 },
  { id: 60948477965, name: "Lap 10", elapsed_time: 73, moving_time: 73, distance: 45.72, average_speed: 0.63, lap_index: 10, start_index: 400, end_index: 415, average_heartrate: 167.7, max_heartrate: 187 },
  { id: 60948477994, name: "Lap 11", elapsed_time: 234, moving_time: 234, distance: 907.05, average_speed: 3.88, lap_index: 11, start_index: 416, end_index: 464, average_heartrate: 181.3, max_heartrate: 189 },
  { id: 60948478019, name: "Lap 12", elapsed_time: 78, moving_time: 78, distance: 32.26, average_speed: 0.41, lap_index: 12, start_index: 465, end_index: 479, average_heartrate: 167.7, max_heartrate: 187 },
  { id: 60948478040, name: "Lap 13", elapsed_time: 232, moving_time: 232, distance: 913.94, average_speed: 3.94, lap_index: 13, start_index: 480, end_index: 531, average_heartrate: 182.4, max_heartrate: 189 },
  { id: 60948478066, name: "Lap 14", elapsed_time: 91, moving_time: 91, distance: 59.37, average_speed: 0.65, lap_index: 14, start_index: 532, end_index: 548, average_heartrate: 164.1, max_heartrate: 186 },
  { id: 60948478100, name: "Lap 15", elapsed_time: 225, moving_time: 225, distance: 943.29, average_speed: 4.19, lap_index: 15, start_index: 549, end_index: 603, average_heartrate: 182.5, max_heartrate: 190 },
  { id: 60948478135, name: "Lap 16", elapsed_time: 231, moving_time: 231, distance: 564.41, average_speed: 2.44, lap_index: 16, start_index: 604, end_index: 647, average_heartrate: 164.7, max_heartrate: 188 },
]

// Generate mock heartrate stream based on lap data with realistic variation
function generateMockHRStream(): { heartrate: number[]; time: number[] } {
  const heartrate: number[] = []
  const time: number[] = []
  let currentTime = 0

  for (const lap of MOCK_STRAVA_LAPS) {
    const numPoints = lap.end_index - lap.start_index + 1
    const avgHR = lap.average_heartrate || 150
    const maxHR = lap.max_heartrate || 180
    const minHR = Math.max(100, avgHR * 2 - maxHR) // Calculate min to balance around avg

    for (let i = 0; i < numPoints; i++) {
      const progress = i / numPoints
      let hr: number

      if (lap.average_speed < 1.0) {
        // Pause: HR drops from high to low
        hr = maxHR - (maxHR - minHR) * progress * 0.8
      } else if (lap.average_speed < 2.5) {
        // Warmup/cooldown: gradual change
        hr = minHR + (avgHR - minHR) * progress + Math.random() * (maxHR - avgHR) * 0.5
      } else {
        // Work interval: oscillate around avg with peaks reaching maxHR
        const wave = Math.sin(progress * Math.PI * 6)
        const peakChance = Math.random()
        if (peakChance > 0.85) {
          hr = maxHR - Math.random() * 3 // Occasional spikes to max
        } else {
          hr = avgHR + wave * (maxHR - avgHR) * 0.6 + (Math.random() - 0.5) * 6
        }
      }

      heartrate.push(Math.round(Math.min(maxHR, Math.max(minHR, hr))))
      time.push(currentTime)
      currentTime += Math.round(lap.elapsed_time / numPoints)
    }
  }

  return { heartrate, time }
}

export const MOCK_HEARTRATE_STREAM = generateMockHRStream()
