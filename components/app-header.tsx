"use client"

import { useStravaAuth } from "@/hooks/use-strava-auth"
import { Button } from "@/components/ui/button"
import { LogOut, Loader2, Activity } from "lucide-react"
import { useState, useEffect, useRef } from "react"

const MOCK_REVEAL_CLICK_TARGET = 3
const MOCK_REVEAL_RESET_MS = 1500

function StravaLogo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.599h4.172L10.379 0l-7.002 13.828h4.169" />
    </svg>
  )
}

export const REVEAL_MOCK_EVENT = "that-workout-reveal-mock"

export function AppHeader() {
  const { isConnected, isLoading, disconnect, connect, stravaAuthUrl } = useStravaAuth()
  const [mounted, setMounted] = useState(false)
  const clickCountRef = useRef(0)
  const resetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  const handleLogoClick = () => {
    if (resetTimeoutRef.current) {
      clearTimeout(resetTimeoutRef.current)
      resetTimeoutRef.current = null
    }
    clickCountRef.current += 1
    if (clickCountRef.current >= MOCK_REVEAL_CLICK_TARGET) {
      clickCountRef.current = 0
      window.dispatchEvent(new CustomEvent(REVEAL_MOCK_EVENT))
    } else {
      resetTimeoutRef.current = setTimeout(() => {
        clickCountRef.current = 0
        resetTimeoutRef.current = null
      }, MOCK_REVEAL_RESET_MS)
    }
  }

  useEffect(() => {
    return () => {
      if (resetTimeoutRef.current) clearTimeout(resetTimeoutRef.current)
    }
  }, [])

  // Don't render until mounted to avoid hydration mismatch
  if (!mounted) {
    return (
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-14 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded bg-primary/20 animate-pulse" />
            <div className="h-4 w-24 rounded bg-muted animate-pulse" />
          </div>
        </div>
      </header>
    )
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center justify-between px-4">
        {/* Logo/Brand - 3 clicks reveals mock workouts option in dashboard */}
        <button
          type="button"
          onClick={handleLogoClick}
          className="flex items-center gap-2 rounded-md transition-opacity hover:opacity-80 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          aria-label="App logo"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10">
            <Activity className="h-4 w-4 text-primary" />
          </div>
          <span className="text-sm font-semibold">That Workout</span>
        </button>

        {/* Auth Status */}
        <div className="flex items-center gap-2 sm:gap-3">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="hidden sm:inline">Checking...</span>
            </div>
          ) : isConnected ? (
            <>
              <div className="flex items-center gap-2 rounded-lg bg-primary/10 px-2 py-1.5 sm:px-3">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#fc4c02]/20 sm:h-7 sm:w-7">
                  <StravaLogo className="h-3.5 w-3.5 text-[#fc4c02] sm:h-4 sm:w-4" />
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-medium text-foreground">Connected</p>
                  <p className="text-[10px] text-muted-foreground">Strava</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={disconnect}
                className="h-8 w-8 p-0 sm:w-auto sm:gap-1.5 sm:px-3"
                title="Disconnect from Strava"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Log out</span>
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              onClick={connect}
              disabled={!stravaAuthUrl}
              className="h-8 gap-1.5 bg-[#fc4c02] px-2 text-white hover:bg-[#e34402] sm:px-3"
            >
              <StravaLogo className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">Connect Strava</span>
              <span className="sm:hidden">Connect</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
