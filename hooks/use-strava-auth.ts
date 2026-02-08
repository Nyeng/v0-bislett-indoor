"use client"

import { useState, useEffect, useCallback } from "react"
import { clearActivitiesCache } from "@/lib/strava-utils"

type UseStravaAuthReturn = {
  isConnected: boolean
  isLoading: boolean
  error: string | null
  stravaAuthUrl: string | null
  /** True when LOCAL_DEV_ATHLETE_ID is set (bypass login, hardcoded athlete for local dev) */
  isLocalDev: boolean
  connect: () => void
  disconnect: () => void
}

export function useStravaAuth(onConnected?: () => void): UseStravaAuthReturn {
  const [isConnected, setIsConnected] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [stravaAuthUrl, setStravaAuthUrl] = useState<string | null>(null)
  const [isLocalDev, setIsLocalDev] = useState(false)

  // Check session on mount
  useEffect(() => {
    const checkSession = async () => {
      try {
        const response = await fetch("/api/strava/session")
        const data = await response.json()
        setIsConnected(data.connected)
        setIsLocalDev(data.local_dev === true)
        if (data.connected) {
          onConnected?.()
        }
      } catch {
        setIsConnected(false)
        setIsLocalDev(false)
      } finally {
        setIsLoading(false)
      }
    }

    checkSession()
  }, [onConnected])

  // Build auth URL
  useEffect(() => {
    const generateAuthUrl = async () => {
      try {
        const redirectUri = `${window.location.origin}/strava/callback`
        const response = await fetch(`/api/strava?redirect_uri=${encodeURIComponent(redirectUri)}`)
        const data = await response.json()

        if (!data.error) {
          setStravaAuthUrl(data.authUrl)
        }
      } catch {
        // Ignore errors during pre-fetch
      }
    }

    generateAuthUrl()
  }, [])

  // Listen for popup messages
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return

      if (event.data.type === "STRAVA_AUTH_SUCCESS") {
        setIsConnected(true)
        setError(null)
        setIsLoading(false)
        onConnected?.()
      } else if (event.data.type === "STRAVA_AUTH_ERROR") {
        setError(event.data.error || "Autentisering feilet")
        setIsLoading(false)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [onConnected])

  const connect = useCallback(() => {
    if (!stravaAuthUrl) {
      setError("Auth URL ikke klar, prøv igjen")
      return
    }

    setIsLoading(true)
    setError(null)

    const width = 600
    const height = 700
    const left = window.screenX + (window.outerWidth - width) / 2
    const top = window.screenY + (window.outerHeight - height) / 2

    const popup = window.open(
      stravaAuthUrl,
      "strava-auth",
      `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no`,
    )

    if (!popup) {
      setError("Popup ble blokkert. Tillat popups for denne siden.")
      setIsLoading(false)
      return
    }

    const checkClosed = setInterval(() => {
      if (popup.closed) {
        clearInterval(checkClosed)
        setTimeout(() => setIsLoading(false), 500)
      }
    }, 500)
  }, [stravaAuthUrl])

  const disconnect = useCallback(async () => {
    try {
      await fetch("/api/strava/session", { method: "DELETE" })
      clearActivitiesCache()
      setIsConnected(false)
    } catch {
      console.error("Failed to disconnect")
    }
  }, [])

  return {
    isConnected,
    isLoading,
    error,
    stravaAuthUrl,
    isLocalDev,
    connect,
    disconnect,
  }
}
