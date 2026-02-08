/**
 * Lap overrides save flow: ensure overrides are applied and persist in the payload.
 * Uses bislett-5k testdata; verifies applyPaceOverrides and that saved laps would show overridden paces.
 */

import { describe, it, expect } from "vitest"
import { analyzeLaps, applyPaceOverrides, type AnalyzedLap } from "@/lib/bislett-laps-analyzer"
import { loadLapsFromTestData } from "./test-helpers"

describe("Lap overrides save", () => {
  it("applyPaceOverrides sets overridePacePerKm on work laps from overrides map", () => {
    const laps = loadLapsFromTestData("bislett-5k/laps.json")
    const analyzed = analyzeLaps(laps)
    const overrides: Record<number, number> = {
      0: 205, // 3:25/km
      1: 205, // 3:25/km
      2: 203, // 3:23/km
      3: 207, // 3:27/km
      4: 207, // 3:27/km
    }
    const withOverrides = applyPaceOverrides(analyzed, overrides)
    const workLaps = withOverrides.filter(
      (l) => !l.isWarmup && !l.isPause && !l.isCooldown,
    ) as (AnalyzedLap & { overridePacePerKm?: number })[]
    expect(workLaps.length).toBeGreaterThanOrEqual(5)
    expect(workLaps[0].overridePacePerKm).toBe(205)
    expect(workLaps[1].overridePacePerKm).toBe(205)
    expect(workLaps[2].overridePacePerKm).toBe(203)
    expect(workLaps[3].overridePacePerKm).toBe(207)
    expect(workLaps[4].overridePacePerKm).toBe(207)
  })

  it("payload serialized for API contains overridePacePerKm on work laps", () => {
    const laps = loadLapsFromTestData("bislett-5k/laps.json")
    const analyzed = analyzeLaps(laps)
    const overrides: Record<number, number> = { 0: 205, 1: 205, 2: 203, 3: 207, 4: 207 }
    const lapsToSend = applyPaceOverrides(analyzed, overrides)
    const json = JSON.stringify(lapsToSend)
    const parsed = JSON.parse(json) as (AnalyzedLap & { overridePacePerKm?: number })[]
    const workLaps = parsed.filter(
      (l) => !l.isWarmup && !l.isPause && !l.isCooldown,
    )
    expect(workLaps[0].overridePacePerKm).toBe(205)
    expect(workLaps[1].overridePacePerKm).toBe(205)
    expect(workLaps[2].overridePacePerKm).toBe(203)
    expect(workLaps[3].overridePacePerKm).toBe(207)
    expect(workLaps[4].overridePacePerKm).toBe(207)
  })
})
