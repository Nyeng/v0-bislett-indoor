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

  it("identifies warmup lap at the beginning", () => {
    const laps = [
      createLap({ id: 1, moving_time: 600, distance: 1500 }), // Slow warmup
      createLap({ id: 2, moving_time: 180, distance: 1000 }), // Fast interval
    ]
    const result = analyzeLaps(laps)
    
    expect(result[0].isWarmup).toBe(true)
    expect(result[1].isWarmup).toBe(false)
  })

  it("identifies pause laps (short duration, low distance)", () => {
    const laps = [
      createLap({ id: 1, moving_time: 360, distance: 1000 }), // Work lap
      createLap({ id: 2, moving_time: 90, distance: 50 }), // Pause
      createLap({ id: 3, moving_time: 360, distance: 1000 }), // Work lap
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
})
