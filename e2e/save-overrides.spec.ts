/**
 * E2E: Save workout with pace overrides (Bislett 5k testdata).
 * Verifies that when user enters override paces and saves, the POST body
 * includes overridePacePerKm on work laps (205, 205, 203, 207, 207 = 3:25, 3:25, 3:23, 3:27, 3:27).
 *
 * Requires: NEXT_PUBLIC_USE_LOCAL_STRAVA_MOCK=true, LOCAL_DEV_ATHLETE_ID=9888040 (set by playwright.config webServer.env).
 */

import { test, expect } from "@playwright/test"

const EXPECTED_OVERRIDES = [205, 205, 203, 207, 207] // seconds per km = 3:25, 3:25, 3:23, 3:27, 3:27

test("saved activity POST includes lap pace overrides", async ({ page, baseURL }) => {
  const payloadPromise = new Promise<{ laps: Array<Record<string, unknown>> }>((resolve) => {
    page.route("**/api/saved-activities", async (route) => {
      if (route.request().method() === "POST") {
        try {
          const body = route.request().postDataJSON()
          if (body?.laps) resolve(body)
        } catch {
          // ignore
        }
      }
      await route.continue()
    })
  })

  await page.goto("/")
  await page.waitForLoadState("domcontentloaded")

  // Open Add workout
  await page.getByRole("button", { name: /Add workout/i }).first().click()

  await expect(page.getByText("Bislett 5k", { exact: false })).toBeVisible({ timeout: 15000 })

  // Expand first activity (Bislett 5k)
  await page.getByText("Bislett 5k", { exact: false }).first().click()

  await expect(page.getByRole("button", { name: /Save workout/i })).toBeVisible({ timeout: 10000 })
  await page.getByRole("button", { name: /Save workout/i }).click()

  // Edit pace step: fill first 5 pace inputs
  const paceInputs = page.getByPlaceholder("4:30")
  await expect(paceInputs.first()).toBeVisible({ timeout: 5000 })
  await paceInputs.nth(0).fill("3:25")
  await paceInputs.nth(1).fill("3:25")
  await paceInputs.nth(2).fill("3:23")
  await paceInputs.nth(3).fill("3:27")
  await paceInputs.nth(4).fill("3:27")

  await page.getByRole("button", { name: /^Next$/i }).click()

  await expect(page.getByRole("heading", { name: /Category and labels/i })).toBeVisible({ timeout: 5000 })
  await page.getByPlaceholder(/Enter new category/).fill("Test")

  const responsePromise = page.waitForResponse(
    (resp) =>
      resp.url().includes("/api/saved-activities") &&
      resp.request().method() === "POST" &&
      resp.status() === 200,
    { timeout: 10000 },
  )
  await page.getByRole("button", { name: /Save/i }).click()

  const savedPayload = await payloadPromise
  const laps = savedPayload.laps as Array<{ isWarmup?: boolean; isPause?: boolean; isCooldown?: boolean; overridePacePerKm?: number }>
  const workLaps = laps.filter((l) => !l.isWarmup && !l.isPause && !l.isCooldown)

  expect(workLaps.length).toBeGreaterThanOrEqual(5)
  for (let i = 0; i < EXPECTED_OVERRIDES.length; i++) {
    expect(workLaps[i].overridePacePerKm, `work lap ${i + 1} should have overridePacePerKm ${EXPECTED_OVERRIDES[i]}`).toBe(EXPECTED_OVERRIDES[i])
  }

  const response = await responsePromise
  const saved = (await response.json()) as { id: string }
  expect(saved.id).toBeDefined()

  const deleteResp = await page.request.delete(`${baseURL}/api/saved-activities/${saved.id}`)
  expect(deleteResp.ok()).toBe(true)
})
