"use client"

import { useState, useEffect, useCallback } from "react"
import { clearActivitiesCache } from "@/lib/strava-utils"

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "expired"

export type AuthUser = {
  id: number
  name: string
  firstName: string
  avatar?: string
}

type UseStravaAuthReturn = {
  status: AuthStatus
  user: AuthUser | null
  isConnected: boolean
  isLoading: boolean
  error: string | null
  stravaAuthUrl: string | null
  connect: () => void
  disconnect: () => void
}

export function useStravaAuth(onConnected?: () => void): UseStravaAuthReturn {
  const [status, setStatus] = useState<AuthStatus>("loading")
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [stravaAuthUrl, setStravaAuthUrl] = useState<string | null>(null)

  // Check session on mount
  useEffect(() => {
    const checkSession = async () => {
      try {
        const response = await fetch("/api/strava/session")
        const data = await response.json()
        
        setStatus(data.status || (data.connected ? "authenticated" : "unauthenticated"))
        setIsConnected(data.connected)
        
        if (data.user) {
          setUser(data.user)
        }
        
        if (data.status === "expired") {
          setError(data.message || "Session utløpt, logg inn på nytt")
        }
        
        if (data.connected) {
          onConnected?.()
        }
      } catch {
        setStatus("unauthenticated")
        setIsConnected(false)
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
    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return

      if (event.data.type === "STRAVA_AUTH_SUCCESS") {
        // Fetch full session data to get user info
        try {
          const response = await fetch("/api/strava/session")
          const data = await response.json()
          if (data.user) {
            setUser(data.user)
          }
        } catch {
          // Continue even if user fetch fails
        }
        
        setStatus("authenticated")
        setIsConnected(true)
        setError(null)
        setIsLoading(false)
        onConnected?.()
      } else if (event.data.type === "STRAVA_AUTH_ERROR") {
        setStatus("unauthenticated")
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
      setStatus("unauthenticated")
      setIsConnected(false)
      setUser(null)
    } catch {
      console.error("Failed to disconnect")
    }
  }, [])

  return {
    status,
    user,
    isConnected,
    isLoading,
    error,
    stravaAuthUrl,
    connect,
    disconnect,
  }
}
