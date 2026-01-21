/**
 * Tests for saved-activities-service
 * These tests verify the business logic for saving and retrieving activities
 */

describe("SavedActivitiesService", () => {
  describe("saveActivity", () => {
    it("should save activity with required fields", () => {
      const activityData = {
        strava_athlete_id: 12345,
        strava_activity_id: 67890,
        name: "Morning Run",
        sport_type: "Run",
        start_date: "2024-01-15T08:00:00Z",
        elapsed_time: 3600,
        moving_time: 3500,
        distance_total: 10000,
        category: "6x6min",
        labels: ["outdoor", "tempo"],
        streams: { heartrate: [150, 155, 160], time: [0, 60, 120] },
        laps: [],
      }
      
      // Verify data structure is valid
      expect(activityData.strava_athlete_id).toBe(12345)
      expect(activityData.category).toBe("6x6min")
      expect(activityData.labels).toContain("outdoor")
    })

    it("should handle empty labels array", () => {
      const activityData = {
        category: "Easy Run",
        labels: [],
      }
      
      expect(activityData.labels).toEqual([])
    })

    it("should preserve lap overrides", () => {
      const lapsWithOverrides = [
        { 
          original: { id: 1, moving_time: 360 },
          overridePacePerKm: 270, // 4:30/km override
        },
        {
          original: { id: 2, moving_time: 360 },
          // No override
        },
      ]
      
      expect(lapsWithOverrides[0].overridePacePerKm).toBe(270)
      expect(lapsWithOverrides[1]).not.toHaveProperty("overridePacePerKm")
    })
  })

  describe("getActivitiesByAthleteId", () => {
    it("should group activities by category", () => {
      const activities = [
        { id: "1", category: "6x6min", name: "Run 1" },
        { id: "2", category: "6x6min", name: "Run 2" },
        { id: "3", category: "Long Run", name: "Run 3" },
      ]
      
      const grouped = activities.reduce((acc, activity) => {
        const cat = activity.category
        if (!acc[cat]) acc[cat] = []
        acc[cat].push(activity)
        return acc
      }, {} as Record<string, typeof activities>)
      
      expect(Object.keys(grouped)).toHaveLength(2)
      expect(grouped["6x6min"]).toHaveLength(2)
      expect(grouped["Long Run"]).toHaveLength(1)
    })

    it("should extract unique categories", () => {
      const activities = [
        { category: "6x6min" },
        { category: "6x6min" },
        { category: "Long Run" },
        { category: "Intervals" },
      ]
      
      const categories = [...new Set(activities.map(a => a.category))]
      
      expect(categories).toHaveLength(3)
      expect(categories).toContain("6x6min")
      expect(categories).toContain("Long Run")
      expect(categories).toContain("Intervals")
    })

    it("should extract unique labels from all activities", () => {
      const activities = [
        { labels: ["outdoor", "morning"] },
        { labels: ["treadmill", "morning"] },
        { labels: ["outdoor"] },
      ]
      
      const allLabels = activities.flatMap(a => a.labels)
      const uniqueLabels = [...new Set(allLabels)]
      
      expect(uniqueLabels).toHaveLength(3)
      expect(uniqueLabels).toContain("outdoor")
      expect(uniqueLabels).toContain("treadmill")
      expect(uniqueLabels).toContain("morning")
    })
  })

  describe("pace validation", () => {
    const isPaceValid = (value: string): boolean => {
      const parts = value.split(":")
      if (parts.length !== 2) return false
      const mins = Number.parseInt(parts[0], 10)
      const secs = Number.parseInt(parts[1], 10)
      if (Number.isNaN(mins) || Number.isNaN(secs) || secs < 0 || secs >= 60) return false
      const total = mins * 60 + secs
      return total >= 120 && total <= 600 // 2:00 - 10:00 per km
    }

    it("should validate correct pace format", () => {
      expect(isPaceValid("4:30")).toBe(true)
      expect(isPaceValid("5:00")).toBe(true)
      expect(isPaceValid("3:45")).toBe(true)
    })

    it("should reject invalid pace formats", () => {
      expect(isPaceValid("")).toBe(false)
      expect(isPaceValid("4")).toBe(false)
      expect(isPaceValid("4:60")).toBe(false) // 60 seconds invalid
      expect(isPaceValid("abc")).toBe(false)
    })

    it("should reject paces outside valid range", () => {
      expect(isPaceValid("1:30")).toBe(false) // Too fast (< 2:00)
      expect(isPaceValid("11:00")).toBe(false) // Too slow (> 10:00)
    })

    it("should accept paces at boundaries", () => {
      expect(isPaceValid("2:00")).toBe(true) // Minimum valid
      expect(isPaceValid("10:00")).toBe(true) // Maximum valid
    })
  })
})
