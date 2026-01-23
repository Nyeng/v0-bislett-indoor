import {
  formatTime,
  formatDistance,
  formatPace,
  formatDate,
  parseActivityId,
  getHRRange,
  getHRDataForLap,
} from "@/lib/strava-utils"
import type { AnalyzedLap } from "@/lib/bislett-laps-analyzer"

describe("formatTime", () => {
  it("formats seconds to mm:ss for times under an hour", () => {
    expect(formatTime(0)).toBe("0:00")
    expect(formatTime(59)).toBe("0:59")
    expect(formatTime(60)).toBe("1:00")
    expect(formatTime(90)).toBe("1:30")
    expect(formatTime(3599)).toBe("59:59")
  })

  it("formats seconds to h:mm:ss for times over an hour", () => {
    expect(formatTime(3600)).toBe("1:00:00")
    expect(formatTime(3661)).toBe("1:01:01")
    expect(formatTime(7325)).toBe("2:02:05")
  })
})

describe("formatDistance", () => {
  it("formats meters to km with 2 decimals", () => {
    expect(formatDistance(0)).toBe("0.00")
    expect(formatDistance(1000)).toBe("1.00")
    expect(formatDistance(1500)).toBe("1.50")
    expect(formatDistance(12345)).toBe("12.35")
  })
})

describe("formatPace", () => {
  it("formats seconds per km to mm:ss", () => {
    expect(formatPace(300)).toBe("5:00")
    expect(formatPace(270)).toBe("4:30")
    expect(formatPace(359)).toBe("5:59")
  })
})

describe("formatDate", () => {
  it("formats ISO date string to Norwegian format", () => {
    // The output depends on locale, but should contain day and month
    const result = formatDate("2024-01-15T10:30:00Z")
    expect(result).toContain("15")
  })
})

describe("parseActivityId", () => {
  it("parses numeric activity ID", () => {
    expect(parseActivityId("12345678")).toBe(12345678)
    expect(parseActivityId("1")).toBe(1)
  })

  it("parses Strava URL with activity ID", () => {
    expect(parseActivityId("https://www.strava.com/activities/12345678")).toBe(12345678)
    expect(parseActivityId("strava.com/activities/12345678")).toBe(12345678)
    expect(parseActivityId("https://strava.com/activities/12345678/overview")).toBe(12345678)
  })

  it("returns null for invalid input", () => {
    expect(parseActivityId("")).toBeNull()
    expect(parseActivityId("abc")).toBeNull()
    expect(parseActivityId("https://google.com")).toBeNull()
  })
})

describe("getHRRange", () => {
  it("returns default range for empty input", () => {
    const result = getHRRange([])
    expect(result.minHR).toBe(100)
    expect(result.maxHR).toBe(200)
  })

  it("returns default range for null input", () => {
    const result = getHRRange(null)
    expect(result.minHR).toBe(100)
    expect(result.maxHR).toBe(200)
  })

  it("calculates range from raw heartrate array", () => {
    const hrData = [120, 150, 180, 160, 140]
    const result = getHRRange(hrData)
    expect(result.minHR).toBeLessThanOrEqual(120)
    expect(result.maxHR).toBe(180)
  })

  it("calculates range from analyzed laps", () => {
    const laps: AnalyzedLap[] = [
      {
        original: { id: 1, moving_time: 300, distance: 1000, start_index: 0, end_index: 100 },
        bislett_distance: 1000,
        avgHeartRate: 150,
        maxHeartRate: 160,
      } as AnalyzedLap,
      {
        original: { id: 2, moving_time: 300, distance: 1000, start_index: 101, end_index: 200 },
        bislett_distance: 1000,
        avgHeartRate: 155,
        maxHeartRate: 170,
      } as AnalyzedLap,
    ]
    const result = getHRRange(laps)
    expect(result.maxHR).toBe(170)
  })
})

describe("getHRDataForLap", () => {
  it("returns empty array when stream is undefined", () => {
    const lap = {
      original: { id: 1, moving_time: 300, distance: 1000, start_index: 0, end_index: 5 },
    } as AnalyzedLap
    const result = getHRDataForLap(lap, undefined)
    expect(result).toEqual([])
  })

  it("extracts HR data for lap based on indices", () => {
    const lap = {
      original: { id: 1, moving_time: 300, distance: 1000, start_index: 2, end_index: 5 },
    } as AnalyzedLap
    const stream = {
      heartrate: [100, 110, 120, 130, 140, 150, 160],
      time: [0, 10, 20, 30, 40, 50, 60],
    }
    const result = getHRDataForLap(lap, stream)
    expect(result).toEqual([120, 130, 140, 150])
  })

  it("filters out null values from HR data", () => {
    const lap = {
      original: { id: 1, moving_time: 300, distance: 1000, start_index: 0, end_index: 4 },
    } as AnalyzedLap
    const stream = {
      heartrate: [100, null, 120, null, 140] as (number | null)[],
      time: [0, 10, 20, 30, 40],
    }
    const result = getHRDataForLap(lap, stream)
    expect(result).toEqual([100, 120, 140])
  })
})
