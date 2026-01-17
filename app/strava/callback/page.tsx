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
        window.opener.postMessage({ type: "STRAVA_AUTH_ERROR", error: "Tilgang ble nektet" }, "*")
        setTimeout(() => window.close(), 1500)
      }
      return
    }

    if (!code) {
      setStatus("error")
      setError("Ingen autorisasjonskode mottatt")
      if (window.opener) {
        window.opener.postMessage({ type: "STRAVA_AUTH_ERROR", error: "Ingen autorisasjonskode mottatt" }, "*")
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

        setStatus("success")

        if (window.opener) {
          window.opener.postMessage(
            {
              type: "STRAVA_AUTH_SUCCESS",
              access_token: data.access_token,
              refresh_token: data.refresh_token,
              expires_at: data.expires_at,
            },
            "*",
          )
          setTimeout(() => window.close(), 1000)
        } else {
          sessionStorage.setItem("strava_access_token", data.access_token)
          if (data.refresh_token) {
            localStorage.setItem("strava_refresh_token", data.refresh_token)
          }
          if (data.expires_at) {
            localStorage.setItem("strava_expires_at", data.expires_at.toString())
          }
          setTimeout(() => {
            window.location.href = "/"
          }, 1000)
        }
      } catch (err) {
        setStatus("error")
        const errorMsg = err instanceof Error ? err.message : "Noe gikk galt"
        setError(errorMsg)
        if (window.opener) {
          window.opener.postMessage({ type: "STRAVA_AUTH_ERROR", error: errorMsg }, "*")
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
