import type { StravaLap } from "./bislett-laps-analyzer"

export const MOCK_STRAVA_LAPS: StravaLap[] = [
  { id: 60948477706, name: "Lap 1", elapsed_time: 809, moving_time: 707, distance: 1784.68, average_speed: 2.52, lap_index: 1, original_distance: 1784.68, start_index: 0, end_index: 79 },
  { id: 60948477723, name: "Lap 2", elapsed_time: 123, moving_time: 123, distance: 437.12, average_speed: 3.55, lap_index: 2, original_distance: 437.12, start_index: 80, end_index: 91 },
  { id: 60948477750, name: "Lap 3", elapsed_time: 123, moving_time: 123, distance: 452.54, average_speed: 3.68, lap_index: 3, original_distance: 452.54, start_index: 92, end_index: 103 },
  { id: 60948477775, name: "Lap 4", elapsed_time: 247, moving_time: 247, distance: 913.43, average_speed: 3.7, lap_index: 4, original_distance: 913.43, start_index: 104, end_index: 127 },
  { id: 60948477806, name: "Lap 5", elapsed_time: 122, moving_time: 122, distance: 458.31, average_speed: 3.76, lap_index: 5, original_distance: 458.31, start_index: 128, end_index: 139 },
  { id: 60948477835, name: "Lap 6", elapsed_time: 123, moving_time: 123, distance: 469.78, average_speed: 3.82, lap_index: 6, original_distance: 469.78, start_index: 140, end_index: 151 },
  { id: 60948477864, name: "Lap 7", elapsed_time: 121, moving_time: 121, distance: 458.13, average_speed: 3.79, lap_index: 7, original_distance: 458.13, start_index: 152, end_index: 163 },
  { id: 60948477898, name: "Lap 8", elapsed_time: 109, moving_time: 109, distance: 78.51, average_speed: 0.72, lap_index: 8, original_distance: 78.51, start_index: 164, end_index: 174 },
  { id: 60948477932, name: "Lap 9", elapsed_time: 228, moving_time: 228, distance: 924.8, average_speed: 4.06, lap_index: 9, original_distance: 924.8, start_index: 175, end_index: 197 },
  { id: 60948477965, name: "Lap 10", elapsed_time: 73, moving_time: 73, distance: 45.72, average_speed: 0.63, lap_index: 10, original_distance: 45.72, start_index: 198, end_index: 204 },
  { id: 60948477994, name: "Lap 11", elapsed_time: 234, moving_time: 234, distance: 907.05, average_speed: 3.88, lap_index: 11, original_distance: 907.05, start_index: 205, end_index: 227 },
  { id: 60948478019, name: "Lap 12", elapsed_time: 78, moving_time: 78, distance: 32.26, average_speed: 0.41, lap_index: 12, original_distance: 32.26, start_index: 228, end_index: 235 },
  { id: 60948478040, name: "Lap 13", elapsed_time: 232, moving_time: 232, distance: 913.94, average_speed: 3.94, lap_index: 13, original_distance: 913.94, start_index: 236, end_index: 258 },
  { id: 60948478066, name: "Lap 14", elapsed_time: 91, moving_time: 91, distance: 59.37, average_speed: 0.65, lap_index: 14, original_distance: 59.37, start_index: 259, end_index: 267 },
  { id: 60948478100, name: "Lap 15", elapsed_time: 225, moving_time: 225, distance: 943.29, average_speed: 4.19, lap_index: 15, original_distance: 943.29, start_index: 268, end_index: 289 },
  { id: 60948478135, name: "Lap 16", elapsed_time: 231, moving_time: 231, distance: 564.41, average_speed: 2.44, lap_index: 16, original_distance: 564.41, start_index: 290, end_index: 312 },
]

export const MOCK_STRAVA_ACTIVITY = {
  id: 17078661778,
  name: "Bislett Intervaller (Test)",
  type: "Run",
  sport_type: "IndoorRun",
  distance: 9443.48,
  moving_time: 3169,
  elapsed_time: 3169,
  start_date_local: "2026-01-17T10:00:01Z",
  average_speed: 2.98,
}

// Generate realistic heartrate data for mock testing
function generateMockHeartrate(): { heartrate: number[]; time: number[] } {
  const heartrate: number[] = []
  const time: number[] = []
  let currentTime = 0
  let currentHR = 100
  
  // Lap 1 - Warmup (0-809s) - gradual increase (indices 0-79)
  for (let i = 0; i < 80; i++) {
    currentHR = 100 + Math.floor(i * 0.7) + Math.floor(Math.random() * 5)
    heartrate.push(Math.min(currentHR, 165))
    time.push(currentTime)
    currentTime += 10
  }
  
  // Laps 2-7 - Work intervals (~12 points each) - high HR (indices 80-163)
  for (let lap = 0; lap < 6; lap++) {
    for (let i = 0; i < 12; i++) {
      currentHR = 170 + Math.floor(Math.random() * 15)
      heartrate.push(currentHR)
      time.push(currentTime)
      currentTime += 10
    }
  }
  
  // Lap 8 - Pause (indices 164-174)
  for (let i = 0; i < 11; i++) {
    currentHR = 140 - i * 3 + Math.floor(Math.random() * 5)
    heartrate.push(Math.max(currentHR, 120))
    time.push(currentTime)
    currentTime += 10
  }
  
  // Lap 9 - Work (indices 175-197)
  for (let i = 0; i < 23; i++) {
    currentHR = 165 + Math.floor(Math.random() * 20)
    heartrate.push(currentHR)
    time.push(currentTime)
    currentTime += 10
  }
  
  // Lap 10 - Pause (indices 198-204)
  for (let i = 0; i < 7; i++) {
    currentHR = 145 - i * 3 + Math.floor(Math.random() * 5)
    heartrate.push(Math.max(currentHR, 125))
    time.push(currentTime)
    currentTime += 10
  }
  
  // Lap 11 - Work (indices 205-227)
  for (let i = 0; i < 23; i++) {
    currentHR = 170 + Math.floor(Math.random() * 18)
    heartrate.push(currentHR)
    time.push(currentTime)
    currentTime += 10
  }
  
  // Lap 12 - Pause (indices 228-235)
  for (let i = 0; i < 8; i++) {
    currentHR = 150 - i * 3 + Math.floor(Math.random() * 5)
    heartrate.push(Math.max(currentHR, 130))
    time.push(currentTime)
    currentTime += 10
  }
  
  // Lap 13 - Work (indices 236-258)
  for (let i = 0; i < 23; i++) {
    currentHR = 172 + Math.floor(Math.random() * 16)
    heartrate.push(currentHR)
    time.push(currentTime)
    currentTime += 10
  }
  
  // Lap 14 - Pause (indices 259-267)
  for (let i = 0; i < 9; i++) {
    currentHR = 155 - i * 3 + Math.floor(Math.random() * 5)
    heartrate.push(Math.max(currentHR, 135))
    time.push(currentTime)
    currentTime += 10
  }
  
  // Lap 15 - Work (indices 268-289)
  for (let i = 0; i < 22; i++) {
    currentHR = 175 + Math.floor(Math.random() * 15)
    heartrate.push(Math.min(currentHR, 190))
    time.push(currentTime)
    currentTime += 10
  }
  
  // Lap 16 - Cooldown (indices 290-312)
  for (let i = 0; i < 23; i++) {
    currentHR = 165 - i * 2 + Math.floor(Math.random() * 5)
    heartrate.push(Math.max(currentHR, 130))
    time.push(currentTime)
    currentTime += 10
  }
  
  return { heartrate, time }
}

export const MOCK_HEARTRATE_STREAM = generateMockHeartrate()
