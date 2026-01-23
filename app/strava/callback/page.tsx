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
      setError("Tilgang ble nektet")
      if (window.opener) {
        window.opener.postMessage({ type: "STRAVA_AUTH_ERROR", error: "Tilgang ble nektet" }, window.location.origin)
        setTimeout(() => window.close(), 1500)
      }
      return
    }

    if (!code) {
      setStatus("error")
      setError("Ingen autorisasjonskode mottatt")
      if (window.opener) {
        window.opener.postMessage({ type: "STRAVA_AUTH_ERROR", error: "Ingen autorisasjonskode mottatt" }, window.location.origin)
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
          throw new Error("Kunne ikke koble til Strava")
        }

        const data = await response.json()

        if (!data.success) {
          throw new Error(data.error || "Ukjent feil")
        }

        setStatus("success")

        if (window.opener) {
          // Send success message with user info
          window.opener.postMessage({ 
            type: "STRAVA_AUTH_SUCCESS",
            user: {
              athlete_id: data.athlete_id,
              athlete_name: data.athlete_name,
            }
          }, window.location.origin)
          setTimeout(() => window.close(), 1000)
        } else {
          // Not in popup, redirect to home - the page will refresh auth state on load
          setTimeout(() => {
            window.location.href = "/"
          }, 1000)
        }
      } catch (err) {
        setStatus("error")
        const errorMsg = err instanceof Error ? err.message : "Noe gikk galt"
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
            <p className="text-lg text-foreground">Kobler til Strava...</p>
          </div>
        )}
        {status === "success" && (
          <div className="flex flex-col items-center gap-4">
            <CheckCircle className="h-12 w-12 text-green-500" />
            <p className="text-lg text-foreground">Tilkoblet!</p>
            <p className="text-sm text-muted-foreground">Dette vinduet lukkes automatisk...</p>
          </div>
        )}
        {status === "error" && (
          <div className="flex flex-col items-center gap-4">
            <XCircle className="h-12 w-12 text-destructive" />
            <p className="text-lg text-foreground">Noe gikk galt</p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <p className="text-xs text-muted-foreground">Vinduet lukkes automatisk...</p>
          </div>
        )}
      </div>
    </div>
  )
}
