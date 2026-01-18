// Unit tests for Bislett laps analyzer
// Run with: npx vitest lib/bislett-laps-analyzer.test.ts

import { describe, it, expect } from "vitest"
import {
  analyzeLaps,
  findBaselineRoundTime,
  estimateRounds,
  isPauseLap,
  isCooldownLap,
  isWarmupLap,
  getWorkLapsForBaseline,
  ROUND_DISTANCE,
  type StravaLap,
} from "./bislett-laps-analyzer"

// Test data from real Strava activity
const testLaps: StravaLap[] = [
  { id: 1, name: "Lap 1", elapsed_time: 820, moving_time: 809, distance: 2039.4, average_speed: 2.52, lap_index: 1, start_index: 0, end_index: 79 },
  { id: 2, name: "Lap 2", elapsed_time: 123, moving_time: 123, distance: 434.9, average_speed: 3.54, lap_index: 2, start_index: 80, end_index: 91 },
  { id: 3, name: "Lap 3", elapsed_time: 123, moving_time: 123, distance: 474.2, average_speed: 3.86, lap_index: 3, start_index: 92, end_index: 103 },
  { id: 4, name: "Lap 4", elapsed_time: 247, moving_time: 247, distance: 914.9, average_speed: 3.7, lap_index: 4, start_index: 104, end_index: 127 }, // Forgot to lap - 2 rounds
  { id: 5, name: "Lap 5", elapsed_time: 123, moving_time: 122, distance: 471.4, average_speed: 3.86, lap_index: 5, start_index: 128, end_index: 139 },
  { id: 6, name: "Lap 6", elapsed_time: 123, moving_time: 123, distance: 462.1, average_speed: 3.76, lap_index: 6, start_index: 140, end_index: 151 },
  { id: 7, name: "Lap 7", elapsed_time: 121, moving_time: 121, distance: 416.9, average_speed: 3.45, lap_index: 7, start_index: 152, end_index: 163 },
  { id: 8, name: "Lap 8", elapsed_time: 147, moving_time: 109, distance: 78.7, average_speed: 0.72, lap_index: 8, start_index: 164, end_index: 174 }, // Pause
  { id: 9, name: "Lap 9", elapsed_time: 228, moving_time: 228, distance: 960.9, average_speed: 4.21, lap_index: 9, start_index: 175, end_index: 197 }, // 2 rounds
  { id: 10, name: "Lap 10", elapsed_time: 114, moving_time: 73, distance: 46.2, average_speed: 0.63, lap_index: 10, start_index: 198, end_index: 204 }, // Pause
  { id: 11, name: "Lap 11", elapsed_time: 234, moving_time: 234, distance: 925.0, average_speed: 3.95, lap_index: 11, start_index: 205, end_index: 227 }, // 2 rounds
  { id: 12, name: "Lap 12", elapsed_time: 105, moving_time: 78, distance: 32.1, average_speed: 0.41, lap_index: 12, start_index: 228, end_index: 235 }, // Pause
  { id: 13, name: "Lap 13", elapsed_time: 232, moving_time: 232, distance: 917.7, average_speed: 3.96, lap_index: 13, start_index: 236, end_index: 258 }, // 2 rounds
  { id: 14, name: "Lap 14", elapsed_time: 103, moving_time: 91, distance: 59.3, average_speed: 0.65, lap_index: 14, start_index: 259, end_index: 267 }, // Pause
  { id: 15, name: "Lap 15", elapsed_time: 225, moving_time: 225, distance: 881.3, average_speed: 3.92, lap_index: 15, start_index: 268, end_index: 289 }, // 2 rounds
  { id: 16, name: "Lap 16", elapsed_time: 235, moving_time: 231, distance: 563.1, average_speed: 2.44, lap_index: 16, start_index: 290, end_index: 312 }, // Cooldown
]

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
    expect(analyzed[1].bislett_distance).toBe(ROUND_DISTANCE)

    // Double round = 1093m
    expect(analyzed[3].bislett_distance).toBe(ROUND_DISTANCE * 2)
    expect(analyzed[8].bislett_distance).toBe(ROUND_DISTANCE * 2)
  })

  it("should set bislett_distance to 0 for warmup, pause, cooldown", () => {
    const analyzed = analyzeLaps(testLaps)

    expect(analyzed[0].bislett_distance).toBe(0) // Warmup
    expect(analyzed[7].bislett_distance).toBe(0) // Pause
    expect(analyzed[15].bislett_distance).toBe(0) // Cooldown
  })
})
