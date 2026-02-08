import { analyzeLaps, type StravaLap } from "@/lib/bislett-laps-analyzer"

describe("analyzeLaps", () => {
  const createLap = (overrides: Partial<StravaLap> = {}): StravaLap => ({
    id: 1,
    name: "Lap 1",
    elapsed_time: 360,
    moving_time: 360,
    distance: 1093, // ~2 Bislett rounds
    start_index: 0,
    end_index: 100,
    average_heartrate: 150,
    max_heartrate: 165,
    average_speed: 3.03,
    lap_index: 1,
    ...overrides,
  })

  it("analyzes a single work lap", () => {
    const laps = [createLap()]
    const result = analyzeLaps(laps)
    
    expect(result).toHaveLength(1)
    expect(result[0].isWarmup).toBe(false)
    expect(result[0].isPause).toBe(false)
    expect(result[0].isCooldown).toBe(false)
  })

  it("identifies warmup lap at the beginning (requires at least 3 laps)", () => {
    const laps = [
      createLap({ id: 1, moving_time: 600, distance: 1500 }), // Slow warmup
      createLap({ id: 2, moving_time: 180, distance: 1000 }), // Fast interval
      createLap({ id: 3, moving_time: 200, distance: 1100 }), // Another work lap
    ]
    const result = analyzeLaps(laps)
    
    expect(result[0].isWarmup).toBe(true)
    expect(result[1].isWarmup).toBe(false)
    expect(result[2].isWarmup).toBe(false)
  })

  it("identifies pause laps (short duration, low distance)", () => {
    const laps = [
      createLap({ id: 1, moving_time: 360, distance: 1000, average_speed: 1000 / 360 }), // Work lap
      createLap({ id: 2, moving_time: 90, distance: 50, average_speed: 50 / 90 }), // Pause
      createLap({ id: 3, moving_time: 360, distance: 1000, average_speed: 1000 / 360 }), // Work lap
    ]
    const result = analyzeLaps(laps)
    
    expect(result[0].isPause).toBe(false)
    expect(result[1].isPause).toBe(true)
    expect(result[2].isPause).toBe(false)
  })

  it("calculates Bislett distance based on round length", () => {
    const laps = [
      createLap({ moving_time: 360, distance: 1000 }),
    ]
    const result = analyzeLaps(laps)
    
    // Should estimate rounds and convert to Bislett distance
    expect(result[0].bislett_distance).toBeGreaterThan(0)
    expect(result[0].estimatedRounds).toBeGreaterThan(0)
  })

  it("calculates pace per km", () => {
    const laps = [
      createLap({ moving_time: 300, distance: 1000 }), // 5:00/km pace
    ]
    const result = analyzeLaps(laps)
    
    expect(result[0].pacePerKm).toBeGreaterThan(0)
    expect(result[0].speedKmh).toBeGreaterThan(0)
  })

  it("preserves original lap data", () => {
    const originalLap = createLap({ 
      id: 123, 
      name: "Test Lap",
      average_heartrate: 155 
    })
    const result = analyzeLaps([originalLap])
    
    expect(result[0].original.id).toBe(123)
    expect(result[0].original.name).toBe("Test Lap")
    expect(result[0].avgHeartRate).toBe(155)
  })

  it("handles empty lap array", () => {
    const result = analyzeLaps([])
    expect(result).toEqual([])
  })

  it("handles laps with missing heartrate data", () => {
    const laps = [
      createLap({ average_heartrate: undefined, max_heartrate: undefined }),
    ]
    const result = analyzeLaps(laps)
    
    expect(result[0].avgHeartRate).toBeUndefined()
    expect(result[0].maxHeartRate).toBeUndefined()
  })

  it("correctly identifies pauses in 45/15 interval workouts", () => {
    // Simulate a 45/15 interval: 45s work, 15s pause pattern
    const laps = [
      createLap({ id: 1, moving_time: 500, distance: 1700, average_speed: 3.4, lap_index: 1 }), // Warmup
      createLap({ id: 2, moving_time: 45, distance: 209, average_speed: 4.65, lap_index: 2 }), // Work
      createLap({ id: 3, moving_time: 15, distance: 10, average_speed: 0.68, lap_index: 3 }), // Pause (very low distance)
      createLap({ id: 4, moving_time: 45, distance: 206, average_speed: 4.58, lap_index: 4 }), // Work
      createLap({ id: 5, moving_time: 15, distance: 75, average_speed: 5.0, lap_index: 5 }), // NOT pause (still running)
      createLap({ id: 6, moving_time: 45, distance: 136, average_speed: 3.02, lap_index: 6 }), // Work (slow)
      createLap({ id: 7, moving_time: 15, distance: 31, average_speed: 2.06, lap_index: 7 }), // Pause
    ]
    const result = analyzeLaps(laps)
    
    // Lap 3 should be pause (10m in 15s = very low)
    expect(result[2].isPause).toBe(true)
    // Lap 5 should NOT be pause (75m in 15s = still running at good pace)
    expect(result[4].isPause).toBe(false)
    // Lap 7 should be pause (31m in 15s with low speed)
    expect(result[6].isPause).toBe(true)
  })

  it("uses workout context for relative pause detection", () => {
    // Workout with fast intervals - a "slow" lap relative to workout avg should be pause
    const laps = [
      createLap({ id: 1, moving_time: 60, distance: 300, average_speed: 5.0, lap_index: 1 }), // Fast work
      createLap({ id: 2, moving_time: 60, distance: 310, average_speed: 5.17, lap_index: 2 }), // Fast work
      createLap({ id: 3, moving_time: 60, distance: 100, average_speed: 1.67, lap_index: 3 }), // Slow - pause
      createLap({ id: 4, moving_time: 60, distance: 305, average_speed: 5.08, lap_index: 4 }), // Fast work
    ]
    const result = analyzeLaps(laps)
    
    expect(result[0].isPause).toBe(false)
    expect(result[1].isPause).toBe(false)
    expect(result[2].isPause).toBe(true)
    expect(result[3].isPause).toBe(false)
  })
})
