"use client"

import { useState, useEffect, useCallback } from "react"
import { clearActivitiesCache } from "@/lib/strava-utils"

type UseStravaAuthReturn = {
  isConnected: boolean
  isLoading: boolean
  error: string | null
  stravaAuthUrl: string | null
  connect: () => void
  disconnect: () => void
  getToken: () => string | null
  refreshToken: () => Promise<string | null>
}

export function useStravaAuth(onConnected?: (token: string) => void): UseStravaAuthReturn {
  const [isConnected, setIsConnected] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stravaAuthUrl, setStravaAuthUrl] = useState<string | null>(null)

  const getToken = useCallback(() => {
    return sessionStorage.getItem("strava_access_token")
  }, [])

  const disconnect = useCallback(() => {
    sessionStorage.removeItem("strava_access_token")
    localStorage.removeItem("strava_refresh_token")
    localStorage.removeItem("strava_expires_at")
    clearActivitiesCache()
    setIsConnected(false)
  }, [])

  const refreshAccessToken = useCallback(async (refreshTokenValue?: string): Promise<string | null> => {
    const tokenToUse = refreshTokenValue || localStorage.getItem("strava_refresh_token")
    if (!tokenToUse) {
      disconnect()
      return null
    }

    try {
      const response = await fetch("/api/strava/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: tokenToUse }),
      })

      if (!response.ok) {
        throw new Error("Kunne ikke fornye token")
      }

      const data = await response.json()
      sessionStorage.setItem("strava_access_token", data.access_token)
      if (data.refresh_token) {
        localStorage.setItem("strava_refresh_token", data.refresh_token)
      }
      if (data.expires_at) {
        localStorage.setItem("strava_expires_at", data.expires_at.toString())
      }
      setIsConnected(true)
      onConnected?.(data.access_token)
      return data.access_token
    } catch {
      disconnect()
      return null
    }
  }, [onConnected, disconnect])

  const generateAuthUrl = useCallback(async () => {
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
  }, [])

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
        setTimeout(() => {
          setIsLoading(false)
        }, 500)
      }
    }, 500)
  }, [stravaAuthUrl])

  // Handle auth callback messages
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "STRAVA_AUTH_SUCCESS") {
        const { access_token, refresh_token, expires_at } = event.data
        sessionStorage.setItem("strava_access_token", access_token)
        if (refresh_token) {
          localStorage.setItem("strava_refresh_token", refresh_token)
        }
        if (expires_at) {
          localStorage.setItem("strava_expires_at", expires_at.toString())
        }
        setIsConnected(true)
        setIsLoading(false)
        onConnected?.(access_token)
      } else if (event.data?.type === "STRAVA_AUTH_ERROR") {
        setError(event.data.error || "Autentisering feilet")
        setIsLoading(false)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [onConnected])

  // Check existing auth on mount
  useEffect(() => {
    const checkAuth = async () => {
      const token = sessionStorage.getItem("strava_access_token")
      const refreshToken = localStorage.getItem("strava_refresh_token")
      const expiresAt = localStorage.getItem("strava_expires_at")

      const isExpired = expiresAt && Date.now() / 1000 > Number.parseInt(expiresAt) - 300

      if (token && !isExpired) {
        setIsConnected(true)
        onConnected?.(token)
      } else if (refreshToken) {
        await refreshAccessToken(refreshToken)
      } else {
        generateAuthUrl()
      }
    }
    checkAuth()
  }, [onConnected, refreshAccessToken, generateAuthUrl])

  return {
    isConnected,
    isLoading,
    error,
    stravaAuthUrl,
    connect,
    disconnect,
    getToken,
    refreshToken: refreshAccessToken,
  }
}
