import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const VIEWPORTS = [
  { name: "reflow-320", width: 320, height: 568 },
  { name: "phone-375", width: 375, height: 812 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
] as const;

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const PUBLIC_ROUTES = ["/", "/login", "/register"] as const;
const PATIENT_ROUTES = ["/book", "/appointments"] as const;
const STAFF_ROUTES = ["/dentist", "/dentist/time-blocks"] as const;

async function assertNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);

  const viewport = page.viewportSize();
  if (!viewport) throw new Error("Missing viewport");

  const boxes = await page.locator("h1, h2, p, ol, [data-layout-card], header, nav").evaluateAll(
    (nodes) =>
      nodes
        .filter((node) => {
          const style = window.getComputedStyle(node);
          const rect = node.getBoundingClientRect();
          return (
            style.visibility !== "hidden" &&
            style.display !== "none" &&
            rect.width > 0 &&
            rect.height > 0
          );
        })
        .map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            tag: node.tagName,
            text: (node.textContent ?? "").trim().slice(0, 80),
            left: rect.left,
            right: rect.right,
          };
        })
  );

  for (const box of boxes) {
    expect(box.left, `${box.tag} "${box.text}" left`).toBeGreaterThanOrEqual(-0.5);
    expect(box.right, `${box.tag} "${box.text}" right`).toBeLessThanOrEqual(viewport.width + 0.5);
  }
}

async function assertAxeClean(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function assertMobileAppHeader(page: Page) {
  const header = page.locator("header").first();
  await expect(header).toBeVisible();
  const box = await header.boundingBox();
  expect(box?.height ?? 999).toBeLessThanOrEqual(72);

  await expect(header.getByText("Brightshine Dental")).toBeVisible();
  await expect(header.getByText("Manila", { exact: true })).toHaveCount(0);
  await expect(header.getByRole("button", { name: "Log out" })).toHaveCount(0);

  const menu = page.getByRole("button", { name: "Open navigation menu" });
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  const menuBox = await menu.boundingBox();
  expect(menuBox?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(menuBox?.height ?? 0).toBeGreaterThanOrEqual(44);

  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  const drawer = page.getByRole("dialog").or(page.locator("#mobile-nav-drawer, #staff-nav-drawer"));
  await expect(drawer.first()).toBeVisible();
  await expect(drawer.first().getByText("Asia/Manila (UTC+8)", { exact: true })).toBeVisible();
  await expect(drawer.first().getByRole("button", { name: "Log out" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
}

test.describe("public routes", () => {
  for (const route of PUBLIC_ROUTES) {
    for (const viewport of VIEWPORTS) {
      test(`${route} has no overflow and passes axe at ${viewport.name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(route);
        await expect(page.locator("h1")).toHaveCount(1);
        await assertNoHorizontalOverflow(page);
        await assertAxeClean(page);
      });
    }
  }
});

test.describe("patient routes", () => {
  for (const route of PATIENT_ROUTES) {
    for (const viewport of VIEWPORTS) {
      test(`${route} has no overflow and passes axe at ${viewport.name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(route);
        await expect(page.locator("h1")).toHaveCount(1);
        await assertNoHorizontalOverflow(page);
        if (viewport.width < 1024) {
          await assertMobileAppHeader(page);
        }
        if (route === "/book") {
          const subtitle = page.getByText("Select your treatment, dentist, and preferred Manila time slot.");
          await expect(subtitle).toBeVisible();
          const subtitleBox = await subtitle.boundingBox();
          expect(subtitleBox).toBeTruthy();
          expect((subtitleBox?.x ?? 0) + (subtitleBox?.width ?? 0)).toBeLessThanOrEqual(viewport.width + 0.5);
          if (viewport.width < 640) {
            await expect(page.getByText(/Step 1 of 4/)).toBeVisible();
          }
        }
        await assertAxeClean(page);
      });
    }
  }
});

async function openDentistStep(page: Page) {
  await page.goto("/book");
  await page.getByRole("radio", { name: /Dental Checkup/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Choose your dentist" })).toBeVisible();
}

async function assertHorizontalDentistCards(page: Page) {
  const cards = page.locator("[data-dentist-card]");
  await expect(cards.first()).toBeVisible();
  const count = await cards.count();
  expect(count).toBeGreaterThan(0);

  for (let index = 0; index < count; index += 1) {
    const card = cards.nth(index);
    const portrait = card.locator("[data-dentist-portrait]");
    const details = card.locator("[data-dentist-details]");
    const image = portrait.locator("img");
    await expect(image).toBeVisible();

    const cardBox = await card.boundingBox();
    const portraitBox = await portrait.boundingBox();
    const imageBox = await image.boundingBox();
    const detailsBox = await details.boundingBox();
    expect(cardBox).toBeTruthy();
    expect(portraitBox).toBeTruthy();
    expect(imageBox).toBeTruthy();
    expect(detailsBox).toBeTruthy();

    expect(imageBox!.x + imageBox!.width).toBeLessThanOrEqual(detailsBox!.x + 0.5);
    expect(Math.abs(portraitBox!.x - cardBox!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(portraitBox!.y - cardBox!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(portraitBox!.y + portraitBox!.height - (cardBox!.y + cardBox!.height))).toBeLessThanOrEqual(1);
    expect(Math.abs(imageBox!.x - cardBox!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(imageBox!.y - cardBox!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(imageBox!.y + imageBox!.height - (cardBox!.y + cardBox!.height))).toBeLessThanOrEqual(1);

    const viewport = page.viewportSize();
    if (!viewport) throw new Error("Missing viewport");
    expect(cardBox!.x).toBeGreaterThanOrEqual(-0.5);
    expect(cardBox!.x + cardBox!.width).toBeLessThanOrEqual(viewport.width + 0.5);
  }
}

test.describe("patient routes dentist cards", () => {
  for (const viewport of VIEWPORTS) {
    test(`/book step 2 dentist cards stay horizontal at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await openDentistStep(page);
      await assertNoHorizontalOverflow(page);
      await assertHorizontalDentistCards(page);

      const first = page.locator("[data-dentist-card]").first();
      await expect(first).toHaveAttribute("aria-pressed", "false");
      await first.click();
      await expect(first).toHaveAttribute("aria-pressed", "true");
      await first.click();
      await expect(first).toHaveAttribute("aria-pressed", "false");

      await assertAxeClean(page);
    });
  }
});

test.describe("staff routes", () => {
  for (const route of STAFF_ROUTES) {
    for (const viewport of VIEWPORTS) {
      test(`${route} has no overflow and passes axe at ${viewport.name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(route);
        await expect(page.locator("h1")).toHaveCount(1);
        await assertNoHorizontalOverflow(page);
        if (viewport.width < 1024) {
          await assertMobileAppHeader(page);
        }
        await assertAxeClean(page);
      });
    }
  }
});
