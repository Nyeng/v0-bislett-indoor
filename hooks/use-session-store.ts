"use client"

import { useState, useCallback, useEffect } from "react"
import {
  type SessionCategory,
  type SessionLabel,
  type SavedSession,
  MOCK_CATEGORIES,
  MOCK_LABELS,
} from "@/lib/session-types"

const STORAGE_KEYS = {
  categories: "bislett_categories",
  labels: "bislett_labels",
  sessions: "bislett_sessions",
}

export function useSessionStore() {
  const [categories, setCategories] = useState<SessionCategory[]>([])
  const [labels, setLabels] = useState<SessionLabel[]>([])
  const [sessions, setSessions] = useState<SavedSession[]>([])
  const [isLoaded, setIsLoaded] = useState(false)

  // Load from localStorage on mount
  useEffect(() => {
    const storedCategories = localStorage.getItem(STORAGE_KEYS.categories)
    const storedLabels = localStorage.getItem(STORAGE_KEYS.labels)
    const storedSessions = localStorage.getItem(STORAGE_KEYS.sessions)

    setCategories(storedCategories ? JSON.parse(storedCategories) : MOCK_CATEGORIES)
    setLabels(storedLabels ? JSON.parse(storedLabels) : MOCK_LABELS)
    setSessions(storedSessions ? JSON.parse(storedSessions) : [])
    setIsLoaded(true)
  }, [])

  // Save to localStorage when data changes
  useEffect(() => {
    if (!isLoaded) return
    localStorage.setItem(STORAGE_KEYS.categories, JSON.stringify(categories))
  }, [categories, isLoaded])

  useEffect(() => {
    if (!isLoaded) return
    localStorage.setItem(STORAGE_KEYS.labels, JSON.stringify(labels))
  }, [labels, isLoaded])

  useEffect(() => {
    if (!isLoaded) return
    localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(sessions))
  }, [sessions, isLoaded])

  const addCategory = useCallback((name: string): SessionCategory => {
    const newCategory: SessionCategory = {
      id: crypto.randomUUID(),
      name: name.trim(),
      createdAt: new Date().toISOString(),
    }
    setCategories((prev) => [...prev, newCategory])
    return newCategory
  }, [])

  const addLabel = useCallback((name: string, color?: string): SessionLabel => {
    const newLabel: SessionLabel = {
      id: crypto.randomUUID(),
      name: name.trim(),
      color,
    }
    setLabels((prev) => [...prev, newLabel])
    return newLabel
  }, [])

  const addSession = useCallback((session: Omit<SavedSession, "id" | "createdAt">): SavedSession => {
    const newSession: SavedSession = {
      ...session,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    }
    setSessions((prev) => [newSession, ...prev])
    return newSession
  }, [])

  const removeSession = useCallback((id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id))
  }, [])

  const getSessionsByCategory = useCallback(
    (categoryId: string) => {
      return sessions.filter((s) => s.categoryId === categoryId)
    },
    [sessions],
  )

  const getSessionsByLabel = useCallback(
    (labelId: string) => {
      return sessions.filter((s) => s.labels.some((l) => l.id === labelId))
    },
    [sessions],
  )

  const isActivitySaved = useCallback(
    (stravaActivityId: number) => {
      return sessions.some((s) => s.stravaActivityId === stravaActivityId)
    },
    [sessions],
  )

  return {
    categories,
    labels,
    sessions,
    isLoaded,
    addCategory,
    addLabel,
    addSession,
    removeSession,
    getSessionsByCategory,
    getSessionsByLabel,
    isActivitySaved,
  }
}
