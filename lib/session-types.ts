/**
 * Types for training sessions, categories, and labels
 */

export type SessionCategory = {
  id: string
  name: string // e.g., "6 x 6 min", "10 x 1 km", "Langtur"
  createdAt: string
}

export type SessionLabel = {
  id: string
  name: string // e.g., "Tredemølle", "Barnevogn", "Karbonsko"
  color?: string
}

export type SavedSession = {
  id: string
  stravaActivityId: number
  activityName: string
  categoryId: string
  category: SessionCategory
  labels: SessionLabel[]
  date: string
  totalDistance: number // meters
  totalTime: number // seconds
  avgPace: number // seconds per km
  avgHeartRate?: number
  maxHeartRate?: number
  laps: SessionLap[]
  notes?: string
  createdAt: string
}

export type SessionLap = {
  lapNumber: number
  time: number // seconds
  distance: number // meters
  pace: number // seconds per km
  avgHeartRate?: number
  maxHeartRate?: number
  isEstimated: boolean
}

// Mock data for development
export const MOCK_CATEGORIES: SessionCategory[] = [
  { id: "1", name: "6 x 6 min", createdAt: "2024-01-01" },
  { id: "2", name: "5 x 1 km", createdAt: "2024-01-01" },
  { id: "3", name: "10 x 400m", createdAt: "2024-01-01" },
  { id: "4", name: "Langtur", createdAt: "2024-01-01" },
  { id: "5", name: "Terskel", createdAt: "2024-01-01" },
]

export const MOCK_LABELS: SessionLabel[] = [
  { id: "1", name: "Tredemølle", color: "#3b82f6" },
  { id: "2", name: "Barnevogn", color: "#10b981" },
  { id: "3", name: "Karbonsko", color: "#f59e0b" },
  { id: "4", name: "Bislett innendørs", color: "#8b5cf6" },
  { id: "5", name: "Utendørs", color: "#06b6d4" },
  { id: "6", name: "Regn", color: "#6b7280" },
]

export const MOCK_SESSIONS: SavedSession[] = []
