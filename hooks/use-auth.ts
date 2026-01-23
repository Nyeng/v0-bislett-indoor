"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"

export type AuthStatus = "loading" | "authenticated" | "unauthenticated"

export type AuthUser = {
  athlete_id: number
  athlete_name: string
  athlete_avatar?: string
}

export type UseAuthReturn = {
  status: AuthStatus
  user: AuthUser | null
  error: string | null
  refresh: () => Promise<void>
  logout: () => Promise<void>
}

export function useAuth(): UseAuthReturn {
  const [status, setStatus] = useState<AuthStatus>("loading")
  const [user, setUser] = useState<AuthUser | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const checkSession = useCallback(async () => {
    try {
      setStatus("loading")
      setError(null)
      
      const response = await fetch("/api/strava/session")
      const data = await response.json()

      if (data.connected && data.user) {
        setUser(data.user)
        setStatus("authenticated")
      } else {
        setUser(null)
        setStatus("unauthenticated")
        if (data.error) {
          setError(data.error)
        }
      }
    } catch (err) {
      setUser(null)
      setStatus("unauthenticated")
      setError("Kunne ikke sjekke innloggingsstatus")
    }
  }, [])

  useEffect(() => {
    checkSession()

    // Listen for auth success messages (from OAuth callback)
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return

      if (event.data.type === "STRAVA_AUTH_SUCCESS") {
        // Refresh session after successful auth
        // Small delay to ensure cookie is set
        setTimeout(() => {
          checkSession()
          // Also refresh router to update server components
          router.refresh()
        }, 500)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [checkSession, router])

  const logout = useCallback(async () => {
    try {
      await fetch("/api/strava/session", { method: "DELETE" })
      setUser(null)
      setStatus("unauthenticated")
      setError(null)
      router.refresh()
    } catch (err) {
      setError("Kunne ikke logge ut")
    }
  }, [router])

  return {
    status,
    user,
    error,
    refresh: checkSession,
    logout,
  }
}
