/**
 * Unit tests for Bislett Laps Analyzer
 * Run with: npx vitest lib/bislett-laps-analyzer.test.ts
 * 
 * Tests cover:
 * - Warmup/pause/cooldown detection
 * - Round estimation with time-based analysis
 * - Baseline calculation for single-round times
 * - Full lap analysis with grouped results
 */

import { describe, it, expect } from "vitest"
import {
  analyzeLaps,
  findBaselineRoundTime,
  estimateRounds,
  isPauseLap,
  isCooldownLap,
  isWarmupLap,
  getWorkLapsForBaseline,
  CONFIG,
  type StravaLap,
} from "./bislett-laps-analyzer"
import { MOCK_STRAVA_LAPS } from "./mock-strava-data"

// Use real mock data from Strava API response
const testLaps = MOCK_STRAVA_LAPS

// Helper to create a test lap with minimal required fields
function createTestLap(overrides: Partial<StravaLap>): StravaLap {
  return {
    id: 1,
    name: "Test Lap",
    elapsed_time: 120,
    moving_time: 120,
    distance: 546.5,
    average_speed: 4.0,
    lap_index: 1,
    start_index: 0,
    end_index: 10,
    ...overrides,
  }
}

describe("isPauseLap", () => {
  it("should detect pause when average_speed is below threshold", () => {
    expect(isPauseLap(testLaps[7])).toBe(true) // Lap 8: avg_speed 0.72
    expect(isPauseLap(testLaps[9])).toBe(true) // Lap 10: avg_speed 0.63
    expect(isPauseLap(testLaps[11])).toBe(true) // Lap 12: avg_speed 0.41
    expect(isPauseLap(testLaps[13])).toBe(true) // Lap 14: avg_speed 0.65
  })

  it("should not detect pause for normal work laps", () => {
    expect(isPauseLap(testLaps[1])).toBe(false) // Lap 2: avg_speed 3.54
    expect(isPauseLap(testLaps[8])).toBe(false) // Lap 9: avg_speed 4.21
  })
})

describe("isWarmupLap", () => {
  it("should detect warmup when first lap is longer than 6 minutes", () => {
    expect(isWarmupLap(testLaps[0], 0)).toBe(true) // 809 seconds > 360
  })

  it("should not detect warmup for non-first laps", () => {
    expect(isWarmupLap(testLaps[0], 1)).toBe(false)
  })

  it("should not detect warmup for short first laps", () => {
    const shortFirstLap: StravaLap = { ...testLaps[1], lap_index: 1 }
    expect(isWarmupLap(shortFirstLap, 0)).toBe(false)
  })
})

describe("isCooldownLap", () => {
  it("should detect cooldown for last lap with moderate speed", () => {
    expect(isCooldownLap(testLaps[15], 15, 16)).toBe(true) // avg_speed 2.44
  })

  it("should not detect cooldown for non-last laps", () => {
    expect(isCooldownLap(testLaps[15], 14, 16)).toBe(false)
  })

  it("should not detect cooldown for fast last laps", () => {
    const fastLastLap: StravaLap = { ...testLaps[8], lap_index: 16 } // avg_speed 4.21
    expect(isCooldownLap(fastLastLap, 15, 16)).toBe(false)
  })
})

describe("getWorkLapsForBaseline", () => {
  it("should exclude warmup, pauses, and cooldown", () => {
    const workLaps = getWorkLapsForBaseline(testLaps)

    // Should exclude: Lap 1 (warmup), Lap 8/10/12/14 (pauses), Lap 16 (cooldown)
    expect(workLaps.length).toBe(10)

    // Should not include pauses
    expect(workLaps.some((l) => l.average_speed < 1.67)).toBe(false)

    // Should not include warmup (first lap with moving_time > 360)
    expect(workLaps.some((l) => l.id === 1)).toBe(false)

    // Should not include cooldown (last lap)
    expect(workLaps.some((l) => l.id === 16)).toBe(false)
  })
})

describe("findBaselineRoundTime", () => {
  it("should find baseline from shortest laps (single rounds)", () => {
    const workLaps = getWorkLapsForBaseline(testLaps)
    const baseline = findBaselineRoundTime(workLaps)

    // Single round laps are ~121-123 seconds
    expect(baseline).toBeGreaterThanOrEqual(120)
    expect(baseline).toBeLessThanOrEqual(125)
  })

  it("should return fallback for empty array", () => {
    expect(findBaselineRoundTime([])).toBe(120)
  })
})

describe("estimateRounds", () => {
  it("should estimate 1 round for single-round laps", () => {
    const baseline = 122
    const result = estimateRounds(testLaps[1], baseline) // 123 seconds
    expect(result.rounds).toBe(1)
  })

  it("should estimate 2 rounds for double-round laps", () => {
    const baseline = 122
    const result = estimateRounds(testLaps[3], baseline) // 247 seconds (Lap 4 - forgot to lap)
    expect(result.rounds).toBe(2)
  })

  it("should estimate 2 rounds for interval laps 9, 11, 13, 15", () => {
    const baseline = 122

    expect(estimateRounds(testLaps[8], baseline).rounds).toBe(2) // Lap 9: 228s
    expect(estimateRounds(testLaps[10], baseline).rounds).toBe(2) // Lap 11: 234s
    expect(estimateRounds(testLaps[12], baseline).rounds).toBe(2) // Lap 13: 232s
    expect(estimateRounds(testLaps[14], baseline).rounds).toBe(2) // Lap 15: 225s
  })
})

describe("analyzeLaps", () => {
  it("should correctly analyze all laps from test data", () => {
    const analyzed = analyzeLaps(testLaps)

    expect(analyzed.length).toBe(16)

    // Lap 1: Warmup
    expect(analyzed[0].isWarmup).toBe(true)
    expect(analyzed[0].note).toBe("Oppvarming")

    // Lap 2, 3, 5, 6, 7: Single rounds
    expect(analyzed[1].estimatedRounds).toBe(1)
    expect(analyzed[2].estimatedRounds).toBe(1)
    expect(analyzed[4].estimatedRounds).toBe(1)
    expect(analyzed[5].estimatedRounds).toBe(1)
    expect(analyzed[6].estimatedRounds).toBe(1)

    // Lap 4: Forgot to lap - should be 2 rounds
    expect(analyzed[3].estimatedRounds).toBe(2)

    // Lap 8, 10, 12, 14: Pauses
    expect(analyzed[7].isPause).toBe(true)
    expect(analyzed[9].isPause).toBe(true)
    expect(analyzed[11].isPause).toBe(true)
    expect(analyzed[13].isPause).toBe(true)

    // Lap 9, 11, 13, 15: 2-round intervals
    expect(analyzed[8].estimatedRounds).toBe(2)
    expect(analyzed[10].estimatedRounds).toBe(2)
    expect(analyzed[12].estimatedRounds).toBe(2)
    expect(analyzed[14].estimatedRounds).toBe(2)

    // Lap 16: Cooldown
    expect(analyzed[15].isCooldown).toBe(true)
    expect(analyzed[15].note).toBe("Nedjogg")
  })

  it("should calculate correct Bislett distance for work laps", () => {
    const analyzed = analyzeLaps(testLaps)

    // Single round = 546.5m
    expect(analyzed[1].bislett_distance).toBe(CONFIG.ROUND_DISTANCE)

    // Double round = 1093m
    expect(analyzed[3].bislett_distance).toBe(CONFIG.ROUND_DISTANCE * 2)
    expect(analyzed[8].bislett_distance).toBe(CONFIG.ROUND_DISTANCE * 2)
  })

  it("should set bislett_distance to 0 for warmup, pause, cooldown", () => {
    const analyzed = analyzeLaps(testLaps)

    expect(analyzed[0].bislett_distance).toBe(0) // Warmup
    expect(analyzed[7].bislett_distance).toBe(0) // Pause
    expect(analyzed[15].bislett_distance).toBe(0) // Cooldown
  })

  it("should handle empty laps array", () => {
    const analyzed = analyzeLaps([])
    expect(analyzed).toEqual([])
  })

  it("should preserve heartrate data", () => {
    const analyzed = analyzeLaps(testLaps)
    
    // Check that heartrate is preserved from source laps
    expect(analyzed[0].avgHeartRate).toBe(testLaps[0].average_heartrate)
    expect(analyzed[0].maxHeartRate).toBe(testLaps[0].max_heartrate)
  })

  it("should calculate valid pace and speed for work laps", () => {
    const analyzed = analyzeLaps(testLaps)
    
    // Work lap should have positive pace and speed
    const workLap = analyzed[1] // Lap 2 is a work lap
    expect(workLap.pacePerKm).toBeGreaterThan(0)
    expect(workLap.speedKmh).toBeGreaterThan(0)
    expect(workLap.pacePerKm).toBeLessThan(600) // Less than 10 min/km
    expect(workLap.speedKmh).toBeGreaterThan(5) // More than 5 km/h
  })
})

describe("createTestLap helper", () => {
  it("should create a lap with default values", () => {
    const lap = createTestLap({})
    expect(lap.id).toBe(1)
    expect(lap.moving_time).toBe(120)
    expect(lap.distance).toBe(546.5)
  })

  it("should override default values", () => {
    const lap = createTestLap({ moving_time: 240, average_speed: 2.0 })
    expect(lap.moving_time).toBe(240)
    expect(lap.average_speed).toBe(2.0)
  })
})

describe("edge cases", () => {
  it("should not label warmup when session has only one lap (need at least 3 for warmup/cooldown)", () => {
    const warmupOnly = [createTestLap({ 
      moving_time: 600, 
      average_speed: 2.5,
      lap_index: 1 
    })]
    const analyzed = analyzeLaps(warmupOnly)
    expect(analyzed[0].isWarmup).toBe(false)
  })

  it("should handle session without warmup", () => {
    const noWarmup = [
      createTestLap({ id: 1, moving_time: 120, average_speed: 4.0, lap_index: 1 }),
      createTestLap({ id: 2, moving_time: 120, average_speed: 4.0, lap_index: 2 }),
    ]
    const analyzed = analyzeLaps(noWarmup)
    expect(analyzed[0].isWarmup).toBe(false)
    expect(analyzed[0].estimatedRounds).toBe(1)
  })

  it("should handle all pauses", () => {
    const allPauses = [
      createTestLap({ id: 1, average_speed: 0.5, lap_index: 1 }),
      createTestLap({ id: 2, average_speed: 0.3, lap_index: 2 }),
    ]
    const analyzed = analyzeLaps(allPauses)
    expect(analyzed.every(l => l.isPause)).toBe(true)
  })
})
