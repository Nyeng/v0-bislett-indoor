"use client"

import { useEffect, useState } from "react"
import { RefreshCw, CheckCircle, XCircle } from "lucide-react"

export default function StravaCallbackPage() {
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    const code = urlParams.get("code")
    const errorParam = urlParams.get("error")

    if (errorParam) {
      setStatus("error")
      setError("Access denied")
      if (window.opener) {
        window.opener.postMessage({ type: "STRAVA_AUTH_ERROR", error: "Access denied" }, window.location.origin)
        setTimeout(() => window.close(), 1500)
      }
      return
    }

    if (!code) {
      setStatus("error")
      setError("No authorization code received")
      if (window.opener) {
        window.opener.postMessage({ type: "STRAVA_AUTH_ERROR", error: "No authorization code received" }, window.location.origin)
        setTimeout(() => window.close(), 1500)
      }
      return
    }

    const exchangeCode = async () => {
      try {
        const response = await fetch("/api/strava/callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        })

        if (!response.ok) {
          throw new Error("Could not connect to Strava")
        }

        const data = await response.json()

        if (!data.success) {
          throw new Error(data.error || "Unknown error")
        }

        setStatus("success")

        if (window.opener) {
          window.opener.postMessage({ type: "STRAVA_AUTH_SUCCESS" }, window.location.origin)
          setTimeout(() => window.close(), 1000)
        } else {
          // Not in popup, redirect to home
          setTimeout(() => {
            window.location.href = "/"
          }, 1000)
        }
      } catch (err) {
        setStatus("error")
        const errorMsg = err instanceof Error ? err.message : "Something went wrong"
        setError(errorMsg)
        if (window.opener) {
          window.opener.postMessage({ type: "STRAVA_AUTH_ERROR", error: errorMsg }, window.location.origin)
          setTimeout(() => window.close(), 1500)
        }
      }
    }

    exchangeCode()
  }, [])

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        {status === "loading" && (
          <div className="flex flex-col items-center gap-4">
            <RefreshCw className="h-12 w-12 animate-spin text-[#fc4c02]" />
            <p className="text-lg text-foreground">Connecting to Strava...</p>
          </div>
        )}
        {status === "success" && (
          <div className="flex flex-col items-center gap-4">
            <CheckCircle className="h-12 w-12 text-green-500" />
            <p className="text-lg text-foreground">Connected!</p>
            <p className="text-sm text-muted-foreground">This window will close automatically...</p>
          </div>
        )}
        {status === "error" && (
          <div className="flex flex-col items-center gap-4">
            <XCircle className="h-12 w-12 text-destructive" />
            <p className="text-lg text-foreground">Something went wrong</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <p className="text-xs text-muted-foreground">This window will close automatically...</p>
          </div>
        )}
      </div>
    </div>
  )
}
