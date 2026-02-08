/**
 * E2E: Compare workouts view.
 * Mocks GET /api/saved-activities with saved-activities-6x3min.json (two activities
 * in category "6 x 3 min raceprepp"), expands category, clicks Compare workouts,
 * asserts compare view and chart are visible.
 */

import { test, expect } from "@playwright/test"
import * as path from "path"
import * as fs from "fs"

const TEST_DATA_PATH = path.join(__dirname, "..", "__tests__", "testdata", "saved-activities-6x3min.json")

test("compare view shows chart when Compare workouts is clicked", async ({ page }) => {
  const testData = JSON.parse(fs.readFileSync(TEST_DATA_PATH, "utf-8"))

  await page.route("**/api/saved-activities", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(testData),
      })
    } else {
      await route.continue()
    }
  })

  await page.goto("/")
  await page.waitForLoadState("domcontentloaded")

  await expect(page.getByText("Your workouts")).toBeVisible({ timeout: 10000 })

  const categoryRow = page.getByText("6 x 3 min raceprepp").first()
  await expect(categoryRow).toBeVisible()
  await categoryRow.click()

  await expect(page.getByRole("button", { name: /Compare workouts/i })).toBeVisible()
  await page.getByRole("button", { name: /Compare workouts/i }).click()

  await expect(page.getByRole("heading", { name: /Compare:\s*6 x 3 min raceprepp/i })).toBeVisible({ timeout: 5000 })
  await expect(page.locator("[data-slot='chart']")).toBeVisible()
})

test("compare view is usable on mobile: chart visible, workouts can be toggled", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })

  const testData = JSON.parse(fs.readFileSync(TEST_DATA_PATH, "utf-8"))

  await page.route("**/api/saved-activities", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(testData),
      })
    } else {
      await route.continue()
    }
  })

  await page.goto("/")
  await page.waitForLoadState("domcontentloaded")

  await expect(page.getByText("Your workouts")).toBeVisible({ timeout: 10000 })

  const categoryRow = page.getByText("6 x 3 min raceprepp").first()
  await expect(categoryRow).toBeVisible()
  await categoryRow.click()

  await expect(page.getByRole("button", { name: /Compare workouts/i })).toBeVisible()
  await page.getByRole("button", { name: /Compare workouts/i }).click()

  await expect(page.getByRole("heading", { name: /Compare:\s*6 x 3 min raceprepp/i })).toBeVisible({ timeout: 5000 })
  await expect(page.locator("[data-slot='chart']")).toBeVisible()

  const workoutGroup = page.getByRole("group", { name: /Workouts to compare/i })
  await expect(workoutGroup).toBeVisible()

  const checkboxes = workoutGroup.getByRole("checkbox")
  await expect(checkboxes).toHaveCount(2)

  const firstCheckbox = checkboxes.first()
  await expect(firstCheckbox).toBeChecked()
  await firstCheckbox.click()
  await expect(firstCheckbox).not.toBeChecked()

  await firstCheckbox.click()
  await expect(firstCheckbox).toBeChecked()
})
