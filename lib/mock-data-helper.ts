/**
 * Helper to map activity IDs to test data folders
 * Automatically discovers available test data folders
 */

import { readdirSync, existsSync } from "fs"
import { join } from "path"

const TESTDATA_DIR = join(process.cwd(), "__tests__", "testdata")

/**
 * Get all available test data folders (excluding activities.json)
 */
export function getAvailableTestFolders(): string[] {
  try {
    const entries = readdirSync(TESTDATA_DIR, { withFileTypes: true })
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  } catch {
    return []
  }
}

/**
 * Check if a test data folder exists and has required files
 */
export function hasTestData(folder: string): boolean {
  const lapsPath = join(TESTDATA_DIR, folder, "laps.json")
  return existsSync(lapsPath)
}

/**
 * Get activity ID to folder mapping from activities.json
 * Looks for activities that have corresponding test data folders
 * Uses explicit mappings and fallback to name-based matching
 */
export function getActivityToFolderMap(): Record<number, string> {
  try {
    const activitiesPath = join(TESTDATA_DIR, "activities.json")
    const { readFileSync } = require("fs")
    const activities = JSON.parse(readFileSync(activitiesPath, "utf-8"))

    const folders = getAvailableTestFolders()
    const mapping: Record<number, string> = {}

    // Explicit mappings (add new ones here)
    const explicitMappings: Record<number, string> = {
      17004727464: "6x6", // "5 x 6 min" workout
      17309278103: "bislett-5k", // Bislett 5k - 17:28 (local mock for testing with own Strava data)
      17241977652: "6x3min-2026", // 6 x 3 min (Jan 2026) - compare-workouts testdata
      16106031018: "6x3min-2025", // 6 x 3 min (Oct 2025) - compare-workouts testdata
    }

    // Try to match activities to folders
    for (const activity of activities) {
      const activityId = activity.id
      
      // Check explicit mapping first
      if (explicitMappings[activityId]) {
        mapping[activityId] = explicitMappings[activityId]
        continue
      }

      const activityName = activity.name?.toLowerCase() || ""

      // Try to find matching folder by name
      for (const folder of folders) {
        if (hasTestData(folder)) {
          const folderLower = folder.toLowerCase()
          // Match if folder name appears in activity name
          // e.g., "5 x 6 min" matches "6x6" or "5x6"
          if (
            activityName.includes(folderLower) ||
            folderLower.includes(activityName.replace(/\s+/g, "").replace(/x/g, ""))
          ) {
            mapping[activityId] = folder
            break
          }
        }
      }
    }

    return mapping
  } catch {
    return {}
  }
}
