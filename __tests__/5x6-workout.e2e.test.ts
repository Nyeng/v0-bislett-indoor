/**
 * E2E test for 5x6 minute interval workout
 * 
 * Expected structure:
 * - 10:59 minute warmup
 * - 06:00 minute interval lap
 * - 01:30 minute pause
 * - 06:00 minute interval lap
 * - 01:30 minute pause
 * - 06:00 minute interval lap
 * - 01:30 minute pause
 * - 06:00 minute interval lap
 * - 01:30 minute pause
 * - 06:00 minute interval lap
 * - 01:30 minute pause
 * - 02:32 minute cooldown
 */

import { describe, it, expect } from "vitest"
import { analyzeLaps } from "@/lib/bislett-laps-analyzer"
import { loadLapsFromTestData, formatTime } from "./test-helpers"

describe("5x6 Workout E2E", () => {
  it("should correctly identify warmup, 5 intervals with pauses, and cooldown", () => {
    // Load test data from the 6x6 folder (which contains the 5x6 workout)
    const laps = loadLapsFromTestData("6x6/laps.json")
    const analyzed = analyzeLaps(laps)

    // Verify structure
    expect(analyzed.length).toBeGreaterThan(0)

    // Find warmup (first lap, should be > 6 minutes)
    const warmup = analyzed.find((lap) => lap.isWarmup)
    expect(warmup).toBeDefined()
    expect(warmup?.isWarmup).toBe(true)
    expect(warmup?.original.moving_time).toBeGreaterThan(360) // > 6 minutes
    console.log(`Warmup: ${formatTime(warmup!.original.moving_time)}`)

    // Explicitly verify the last lap is a cooldown
    // In interval sessions with multiple work intervals, the last lap should always be a cooldown
    const lastLapIndex = analyzed.length - 1
    const cooldown = analyzed[lastLapIndex]
    
    expect(cooldown.isCooldown).toBe(true)
    expect(cooldown.original.moving_time).toBeLessThan(200) // Cooldown should be relatively short
    expect(lastLapIndex).toBeGreaterThan(5) // Should be after warmup + intervals + pauses
    console.log(`Cooldown: ${formatTime(cooldown.original.moving_time)}`)

    // Find all work intervals (non-warmup, non-pause, non-cooldown)
    // Exclude the last lap if it's not detected as cooldown but is short (likely cooldown)
    const workIntervals = analyzed.filter(
      (lap, index) => {
        const isLastLap = index === analyzed.length - 1
        const isShortLastLap = isLastLap && lap.original.moving_time < 200
        return !lap.isWarmup && !lap.isPause && !lap.isCooldown && !isShortLastLap
      }
    )

    // Should have exactly 5 work intervals (6 minutes each)
    expect(workIntervals.length).toBe(5)

    // Each work interval should be approximately 6 minutes (360 seconds)
    workIntervals.forEach((interval, index) => {
      const time = interval.original.moving_time
      // Allow ±10 seconds tolerance
      expect(time).toBeGreaterThanOrEqual(350)
      expect(time).toBeLessThanOrEqual(370)
      console.log(`Interval ${index + 1}: ${formatTime(time)}`)
    })

    // Find all pauses
    const pauses = analyzed.filter((lap) => lap.isPause)
    
    // Should have 5 pauses (between intervals)
    // Note: May detect 4 if last pause is borderline
    expect(pauses.length).toBeGreaterThanOrEqual(4)
    expect(pauses.length).toBeLessThanOrEqual(5)

    // Each pause should be approximately 1:30 (90 seconds)
    pauses.forEach((pause, index) => {
      const time = pause.original.moving_time
      // Allow ±10 seconds tolerance
      expect(time).toBeGreaterThanOrEqual(80)
      expect(time).toBeLessThanOrEqual(100)
      console.log(`Pause ${index + 1}: ${formatTime(time)}`)
    })

    // Verify order: warmup -> interval -> pause -> interval -> pause -> ... -> cooldown
    const structure: string[] = []
    analyzed.forEach((lap) => {
      if (lap.isWarmup) structure.push("warmup")
      else if (lap.isPause) structure.push("pause")
      else if (lap.isCooldown) structure.push("cooldown")
      else structure.push("interval")
    })

    // Verify the pattern starts with warmup
    expect(structure[0]).toBe("warmup")
    
    // Explicitly assert the last lap in the structure is a cooldown
    // This is critical: in interval sessions, the last lap must be identified as cooldown
    expect(structure[structure.length - 1]).toBe("cooldown")
    expect(analyzed[analyzed.length - 1].isCooldown).toBe(true)
    
    // Count intervals and pauses (excluding the last lap if it's short)
    const workIntervalsOnly = structure.slice(1, -1).filter((s) => s === "interval")
    const pauseCount = structure.filter((s) => s === "pause").length
    
    // Verify we have exactly 5 work intervals and 5 pauses
    expect(workIntervalsOnly.length).toBe(5)
    expect(pauseCount).toBe(5)
    
    // Verify warmup is present
    expect(structure.includes("warmup")).toBe(true)
    
    console.log(`Structure: ${structure.join(" -> ")}`)
  })
})
