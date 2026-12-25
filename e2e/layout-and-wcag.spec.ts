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

test.describe("public routes pricing", () => {
  test("/ shows formatted PHP prices beside service duration", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dental Checkup" })).toBeVisible();
    await expect(page.getByText("₱800").first()).toBeVisible();
    await expect(page.getByText("₱1,500").first()).toBeVisible();
    await expect(page.getByText("₱1,800").first()).toBeVisible();
    await expect(page.getByText("₱2,000").first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await assertAxeClean(page);
  });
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

test.describe("patient routes service cards", () => {
  for (const viewport of VIEWPORTS) {
    test(`/book step 1 service cards expose radio selection at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto("/book");
      await expect(page.getByRole("heading", { name: "Choose a service" })).toBeVisible();
      await expect(page.getByText("Select one treatment to continue.")).toBeVisible();
      await assertNoHorizontalOverflow(page);

      const group = page.getByRole("radiogroup", { name: "Choose a service" });
      await expect(group).toBeVisible();
      const card = page.getByRole("radio", { name: /Dental Checkup/ });
      await expect(card).toHaveAttribute("aria-checked", "false");
      await expect(card).not.toHaveAttribute("aria-pressed");
      await card.click();
      await expect(card).toHaveAttribute("aria-checked", "true");
      await expect(card.getByText("₱800")).toBeVisible();
      await assertNoHorizontalOverflow(page);
      await assertAxeClean(page);
    });
  }
});

test.describe("patient routes invoices", () => {
  let invoiceHref = "";

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: "e2e/.auth/patient.json",
    });
    const page = await context.newPage();
    await bookPendingAppointment(page);
    await expect(page.getByText("₱800")).toBeVisible();
    await expect(page.getByText("Unpaid · Pay at clinic")).toBeVisible();
    const invoiceLink = page.getByRole("link", { name: "View Invoice" });
    await expect(invoiceLink).toBeVisible();
    invoiceHref = (await invoiceLink.getAttribute("href")) ?? "";
    await context.close();
  });

  for (const viewport of [
    { name: "reflow-320", width: 320, height: 568 },
    { name: "phone-390", width: 390, height: 844 },
    { name: "desktop-1280", width: 1280, height: 800 },
  ] as const) {
    test(`/invoices receipt stays printable and accessible at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(invoiceHref);
      await expect(page.getByRole("heading", { name: "INVOICE" })).toBeVisible();
      await expect(page.getByText(/INV-2026-/)).toBeVisible();
      await expect(page.locator("#main").getByText("Brightshine Dental", { exact: true })).toBeVisible();
      await expect(page.getByText("Makati City, Metro Manila · Asia/Manila")).toBeVisible();
      await expect(page.getByText("BILL TO")).toBeVisible();
      await expect(page.getByText("VISIT DETAILS")).toBeVisible();
      await expect(page.getByRole("table")).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Description" })).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Duration" })).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Qty" })).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Unit Price" })).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Amount" })).toBeVisible();
      await expect(page.getByText("Dental Checkup")).toBeVisible();
      await expect(page.getByText("₱800.00").first()).toBeVisible();
      await expect(page.getByText("Subtotal")).toBeVisible();
      await expect(page.getByText("Tax / Fees")).toBeVisible();
      await expect(page.getByText("₱0.00")).toBeVisible();
      await expect(page.getByText("Balance Due")).toBeVisible();
      await expect(page.getByText("Unpaid")).toBeVisible();
      await expect(page.getByText("Payment Information")).toBeVisible();
      await expect(
        page.getByText(
          "Pay at clinic reception — Cash, Credit/Debit Card, GCash, or Bank Transfer accepted."
        )
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Print / Save PDF" })).toBeVisible();

      const receipt = page.locator("[data-invoice-receipt]");
      await expect(receipt).toBeVisible();
      await expect(receipt).toHaveClass(/print:shadow-none/);
      await expect(receipt).toHaveClass(/print:rounded-none/);
      await expect(receipt).toHaveClass(/print:p-0/);
      await expect(receipt).toHaveClass(/print:max-w-none/);
      await expect(receipt).toHaveClass(/print:border-0/);

      await assertNoHorizontalOverflow(page);
      if (viewport.width < 1024) {
        await assertMobileAppHeader(page);
      }
      await assertAxeClean(page);
    });
  }

  test("invoice print mode hides chrome and keeps a white A4 commercial invoice", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(invoiceHref);
    await expect(page.getByRole("heading", { name: "INVOICE" })).toBeVisible();

    await page.emulateMedia({ media: "print" });

    const printed = await page.evaluate(() => {
      const body = window.getComputedStyle(document.body).backgroundColor;
      const html = window.getComputedStyle(document.documentElement).backgroundColor;
      const receipt = document.querySelector("[data-invoice-receipt]");
      const receiptBg = receipt ? window.getComputedStyle(receipt).backgroundColor : "";
      return { body, html, receiptBg };
    });
    expect(printed.body).toBe("rgb(255, 255, 255)");
    expect(printed.html).toBe("rgb(255, 255, 255)");
    expect(printed.receiptBg).toBe("rgb(255, 255, 255)");

    await expect(page.locator("header").first()).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Print / Save PDF" })).toBeHidden();

    await expect(page.getByRole("heading", { name: "INVOICE" })).toBeVisible();
    await expect(page.getByText("BILL TO")).toBeVisible();
    await expect(page.getByText("VISIT DETAILS")).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByText("Subtotal")).toBeVisible();
    await expect(page.getByText("Balance Due")).toBeVisible();
    await expect(page.getByText("Payment Information")).toBeVisible();
    await expect(page.locator("[data-invoice-receipt]")).toBeVisible();
  });

  test("patient appointments list shows the unpaid invoice link", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/appointments");
    await expect(page.getByRole("link", { name: "Invoice" }).first()).toBeVisible();
    await expect(page.getByText("Unpaid").first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await assertAxeClean(page);
  });
});

test.describe("patient routes dentist cards", () => {
  for (const viewport of VIEWPORTS) {
    test(`/book step 2 dentist cards stay horizontal at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await openDentistStep(page);
      await assertNoHorizontalOverflow(page);
      await assertHorizontalDentistCards(page);

      const group = page.getByRole("radiogroup", { name: "Choose your dentist" });
      await expect(group).toBeVisible();
      await expect(page.getByText("Select one dentist to continue.")).toBeVisible();

      const first = page.locator("[data-dentist-card]").first();
      await expect(first).toHaveAttribute("role", "radio");
      await expect(first).toHaveAttribute("aria-checked", "false");
      await expect(first).not.toHaveAttribute("aria-pressed");
      await first.click();
      await expect(first).toHaveAttribute("aria-checked", "true");

      await assertAxeClean(page);
    });
  }
});

async function bookPendingAppointment(page: Page): Promise<string> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/book");
  await page.getByRole("radio", { name: /Dental Checkup/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Choose your dentist" })).toBeVisible();
  await page.locator("[data-dentist-card]").first().click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /Choose a date/ })).toBeVisible();

  const dateInput = page.locator("#booking-date");
  let picked = false;
  for (let offset = 0; offset < 10; offset += 1) {
    await expect(
      page.getByText(/No available times|Morning|Afternoon|Evening/).first()
    ).toBeVisible();
    const slot = page.locator("button[aria-pressed]:not([disabled])").filter({ hasText: /(AM|PM)/ }).first();
    if ((await slot.count()) > 0) {
      await slot.click();
      picked = true;
      break;
    }
    const current = await dateInput.inputValue();
    const next = new Date(`${current}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    await dateInput.fill(next.toISOString().slice(0, 10));
  }
  expect(picked).toBe(true);

  await page.getByRole("button", { name: "Review & confirm" }).click();
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await page.waitForURL(/\/book\/confirmed\//);
  return page.url();
}

test.describe("patient routes confirmation", () => {
  let confirmationUrl = "";

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: "e2e/.auth/patient.json",
    });
    const page = await context.newPage();
    confirmationUrl = await bookPendingAppointment(page);
    await context.close();
  });

  for (const viewport of [
    { name: "reflow-320", width: 320, height: 568 },
    { name: "phone-390", width: 390, height: 844 },
  ] as const) {
    test(`/book/confirmed keeps a compact Pending pill and clear CTA at ${viewport.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(confirmationUrl);
      await expect(page.getByRole("heading", { name: "Appointment requested" })).toBeVisible();
      await assertNoHorizontalOverflow(page);

      const card = page.locator("[data-confirmation-card]");
      const badge = page.locator("[data-status-badge]").filter({ hasText: "Pending" });
      await expect(card).toBeVisible();
      await expect(badge).toBeVisible();
      const cardBox = await card.boundingBox();
      const badgeBox = await badge.boundingBox();
      expect(cardBox).toBeTruthy();
      expect(badgeBox).toBeTruthy();
      expect(badgeBox!.width).toBeLessThan(cardBox!.width * 0.5);

      const title = page.getByRole("heading", { name: "Appointment requested" });
      const titleBox = await title.boundingBox();
      const dateLine = page.locator("[data-confirmation-summary] p").nth(1);
      const dateBox = await dateLine.boundingBox();
      expect(titleBox?.height ?? 99).toBeLessThanOrEqual(36);
      expect(dateBox?.height ?? 99).toBeLessThanOrEqual(24);

      await expect(page.getByText("₱800")).toBeVisible();
      await expect(page.getByText("Unpaid · Pay at clinic")).toBeVisible();
      await expect(page.getByRole("link", { name: "View Invoice" })).toBeVisible();

      const cta = page.getByRole("link", { name: "View My Appointments" });
      const bottomNav = page.getByRole("navigation", { name: "Mobile navigation" });
      await cta.scrollIntoViewIfNeeded();
      await cta.evaluate((node) => node.scrollIntoView({ block: "end", inline: "nearest" }));
      const ctaBox = await cta.boundingBox();
      const navBox = await bottomNav.boundingBox();
      expect(ctaBox).toBeTruthy();
      expect(navBox).toBeTruthy();
      expect(ctaBox!.y + ctaBox!.height).toBeLessThanOrEqual(navBox!.y + 0.5);

      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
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

test.describe("staff routes invoices", () => {
  test("dentist can mark a confirmed unpaid visit as paid", async ({ page, playwright }) => {
    const origin = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
    const patient = await playwright.request.newContext({ baseURL: origin });
    const patientName = `Invoice ${Date.now().toString().slice(-6)}`;
    const email = `e2e.invoice.${Date.now()}@example.com`;
    const register = await patient.post("/api/v1/auth/register", {
      headers: { origin, "content-type": "application/json" },
      data: {
        name: patientName,
        email,
        password: "E2ePatient123!",
      },
    });
    expect(register.ok()).toBeTruthy();

    const services = await patient.get("/api/v1/services");
    const dentists = await patient.get("/api/v1/dentists");
    const serviceList = (await services.json()).data as Array<{ id: string; code: string; priceCentavos: number }>;
    const dentistList = (await dentists.json()).data as Array<{ id: string; displayName: string }>;
    const checkup = serviceList.find((service) => service.code === "CHECKUP");
    const santos = dentistList.find((dentist) => dentist.displayName === "Dr. Maria Santos");
    expect(checkup?.priceCentavos).toBe(80000);
    expect(santos).toBeTruthy();

    let booked: { id: string; startsAt: string; invoice?: { id: string } } | null = null;
    for (let offset = 1; offset <= 10 && !booked; offset += 1) {
      const day = new Date();
      day.setUTCDate(day.getUTCDate() + offset);
      const date = day.toISOString().slice(0, 10);
      const availability = await patient.get(
        `/api/v1/availability?dentistId=${santos!.id}&serviceId=${checkup!.id}&date=${date}`
      );
      if (!availability.ok()) continue;
      const slots = ((await availability.json()).data.slots ?? []) as Array<{
        startsAt: string;
        available: boolean;
      }>;
      const slot = slots.find((item) => item.available);
      if (!slot) continue;
      const created = await patient.post("/api/v1/appointments", {
        headers: { origin, "content-type": "application/json" },
        data: {
          dentistId: santos!.id,
          serviceId: checkup!.id,
          startsAt: slot.startsAt,
        },
      });
      if (created.ok()) {
        booked = (await created.json()).data;
      }
    }
    expect(booked?.invoice?.id).toBeTruthy();
    await patient.dispose();

    const clinicDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(booked!.startsAt));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/dentist?date=${clinicDate}&focus=${booked!.id}`);
    const visit = page.locator(`[data-appointment-id="${booked!.id}"]`);
    await expect(visit).toBeVisible();
    await visit.scrollIntoViewIfNeeded();
    await visit.getByRole("button", { name: "Confirm" }).click();
    await expect(visit.getByText("Unpaid")).toBeVisible();
    await expect(visit.getByRole("link", { name: "Invoice" })).toBeVisible();
    await visit.getByRole("button", { name: "Mark as Paid" }).click();
    await page.getByRole("radio", { name: "GCash" }).click();
    await page.getByRole("button", { name: "Confirm payment" }).click();
    await expect(visit.getByText("Paid · GCash")).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await assertAxeClean(page);

    await page.goto(`/invoices/${booked!.invoice!.id}`);
    await expect(page.getByRole("heading", { name: "INVOICE" })).toBeVisible();
    await expect(page.locator("#main").getByText("Paid", { exact: true })).toBeVisible();
    await expect(page.getByText("Amount Paid")).toBeVisible();
    await expect(page.getByText(/Paid on .+ by GCash/)).toBeVisible();
    await expect(page.getByText("₱800.00").first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await assertAxeClean(page);
  });
});
