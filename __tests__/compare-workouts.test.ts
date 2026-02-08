/**
 * Unit tests for workout comparison: getWorkLaps, buildComparisonSeries.
 * Uses saved-activities-6x3min.json (two "6 x 3 min" workouts in same category).
 */

import { describe, it, expect } from "vitest"
import {
  getWorkLaps,
  buildComparisonSeries,
  COMPARISON_METRICS,
  type SavedActivityForCompare,
} from "@/lib/compare-workouts"
import type { AnalyzedLap } from "@/lib/bislett-laps-analyzer"
import { loadSavedActivitiesFromTestData } from "./test-helpers"

describe("compare-workouts", () => {
  describe("getWorkLaps", () => {
    it("filters out warmup, pause, and cooldown laps", () => {
      const laps: AnalyzedLap[] = [
        { isWarmup: true, isPause: false, isCooldown: false } as AnalyzedLap,
        { isWarmup: false, isPause: false, isCooldown: false } as AnalyzedLap,
        { isWarmup: false, isPause: true, isCooldown: false } as AnalyzedLap,
        { isWarmup: false, isPause: false, isCooldown: false } as AnalyzedLap,
        { isWarmup: false, isPause: false, isCooldown: true } as AnalyzedLap,
      ]
      const work = getWorkLaps(laps)
      expect(work).toHaveLength(2)
    })
  })

  describe("buildComparisonSeries", () => {
    it("returns two series for pace when given two activities from testdata", () => {
      const { activities } = loadSavedActivitiesFromTestData("saved-activities-6x3min.json")
      const forCompare: SavedActivityForCompare[] = activities.map((a: Record<string, unknown>) => ({
        id: a.id as string,
        name: (a.name as string) ?? null,
        start_date: a.start_date as string,
        laps: (a.laps as AnalyzedLap[] | null) ?? null,
      }))
      const result = buildComparisonSeries(forCompare, "pace")
      expect(result.series).toHaveLength(2)
      expect(result.lapLabels.length).toBeGreaterThan(0)
      result.series.forEach((s) => {
        expect(s.activityId).toBeDefined()
        expect(s.name).toBeDefined()
        expect(Array.isArray(s.data)).toBe(true)
        expect(s.data.length).toBe(result.lapLabels.length)
      })
    })

    it("uses overridePacePerKm when present for first activity work laps", () => {
      const { activities } = loadSavedActivitiesFromTestData("saved-activities-6x3min.json")
      const forCompare: SavedActivityForCompare[] = activities.map((a: Record<string, unknown>) => ({
        id: a.id as string,
        name: (a.name as string) ?? null,
        start_date: a.start_date as string,
        laps: (a.laps as AnalyzedLap[] | null) ?? null,
      }))
      const result = buildComparisonSeries(forCompare, "pace")
      const firstSeries = result.series[0]
      expect(firstSeries).toBeDefined()
      expect(firstSeries!.data[0]).toBe(205)
      expect(firstSeries!.data[1]).toBe(205)
      expect(firstSeries!.data[2]).toBe(203)
      expect(firstSeries!.data[3]).toBe(207)
    })

    it("aligns series to minimum work-lap count", () => {
      const { activities } = loadSavedActivitiesFromTestData("saved-activities-6x3min.json")
      const forCompare: SavedActivityForCompare[] = activities.map((a: Record<string, unknown>) => ({
        id: a.id as string,
        name: (a.name as string) ?? null,
        start_date: a.start_date as string,
        laps: (a.laps as AnalyzedLap[] | null) ?? null,
      }))
      const result = buildComparisonSeries(forCompare, "pace")
      const len = result.lapLabels.length
      result.series.forEach((s) => expect(s.data.length).toBe(len))
    })

    it("returns empty series for unknown metricId", () => {
      const { activities } = loadSavedActivitiesFromTestData("saved-activities-6x3min.json")
      const forCompare: SavedActivityForCompare[] = activities.map((a: Record<string, unknown>) => ({
        id: a.id as string,
        name: (a.name as string) ?? null,
        start_date: a.start_date as string,
        laps: (a.laps as AnalyzedLap[] | null) ?? null,
      }))
      const result = buildComparisonSeries(forCompare, "unknown")
      expect(result.series).toHaveLength(0)
      expect(result.lapLabels).toHaveLength(0)
    })
  })

  describe("COMPARISON_METRICS", () => {
    it("includes pace and heartrate metrics", () => {
      const ids = COMPARISON_METRICS.map((m) => m.id)
      expect(ids).toContain("pace")
      expect(ids).toContain("heartrate")
    })
  })
})
