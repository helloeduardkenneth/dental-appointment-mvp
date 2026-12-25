import { expect, test as setup } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const AUTH_DIR = path.join(__dirname, ".auth");
export const PATIENT_STATE = path.join(AUTH_DIR, "patient.json");
export const STAFF_STATE = path.join(AUTH_DIR, "staff.json");

function staffPassword(): string {
  const value =
    process.env.BRIGHTSHINE_STAFF_ACCESS?.trim() ||
    process.env.E2E_STAFF_PASSWORD?.trim() ||
    "";
  if (!value) {
    throw new Error(
      "Set BRIGHTSHINE_STAFF_ACCESS or E2E_STAFF_PASSWORD for staff E2E login. Do not hardcode production secrets."
    );
  }
  return value;
}

setup("authenticate patient and staff", async ({ page }) => {
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  const email = `e2e.patient.${Date.now()}@example.com`;
  await page.goto("/register");
  await page.locator("#name").fill("E2E Patient");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("E2ePatient123!");
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/book/);
  await page.context().storageState({ path: PATIENT_STATE });

  await page.context().clearCookies();
  await page.goto("/login?next=/dentist");
  await page.locator("#email").fill("dr.santos@dentalmvp.local");
  await page.locator("#password").fill(staffPassword());
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/dentist/);
  await expect(page.getByRole("heading", { name: "Daily Board" })).toBeVisible();
  await page.context().storageState({ path: STAFF_STATE });
});
