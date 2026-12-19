import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

async function checkAccessibility(page: Page) {
  const report = await new AxeBuilder({ page }).analyze();
  expect(
    report.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })),
  ).toEqual([]);
}

test("room filters, accessible names and keyboard focus match the floor plan", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "4 rooms available" })).toBeVisible();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue("2026-12-19");
  await expect(page.getByLabel("Start time")).toHaveValue("630");
  await checkAccessibility(page);
  await page.getByLabel("Group size").selectOption("6");
  await page.getByRole("button", { name: "Amenities" }).click();
  await page.getByLabel("Whiteboard").check();
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("heading", { name: "2 rooms available" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Cedar, 4 seats, outside filters" }),
  ).toBeDisabled();
  const maple = page.getByRole("button", { name: /Maple .* Book$/ });
  await maple.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Meeting title")).toBeFocused();
  await checkAccessibility(page);
  await page.keyboard.press("Escape");
  await expect(maple).toBeFocused();
  await page.getByRole("button", { name: "Expand floor plan" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Aspen,/ })
    .click();
  await expect(
    page.getByRole("dialog").getByRole("combobox", { name: "Room", exact: true }),
  ).toHaveValue("aspen");
});

test("a booked room explains the conflict and the form rejects blank titles and excess guests", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Show 2 booked rooms" }).click();
  await page.getByRole("button", { name: /Birch .*Next at 11:30 AM/ }).click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Confirm booking" });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("button", { name: "Use next opening at 11:30 AM" }).click();
  await dialog.getByLabel("Group size").selectOption("7");
  await expect(dialog).toContainText("Birch seats 6");
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Group size").selectOption("6");
  await dialog.getByLabel("Meeting title").fill("    ");
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("Enter a meeting title");
});

test("a full floor suggests the earliest later opening that fits", async ({ page, request }) => {
  await request.get("/api/availability");
  const hold = await request.post("/api/bookings", {
    data: {
      title: "All hands",
      date: "2026-12-26",
      start: 630,
      duration: 90,
      roomId: "maple",
      people: 10,
    },
  });
  expect(hold.status()).toBe(201);
  await page.goto("/");
  await page.getByLabel("Group size").selectOption("10");
  await page.getByLabel("Date", { exact: true }).selectOption("2026-12-26");
  await expect(page.getByRole("heading", { name: "0 rooms available" })).toBeVisible();
  await page.getByRole("button", { name: "Try 12:00 PM" }).click();
  await expect(page.getByRole("heading", { name: "1 room available" })).toBeVisible();
  await expect(page.getByLabel("Start time")).toHaveValue("720");
});

test("on a narrow phone the list, map and long meeting title stay inside the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 710 });
  async function noOverflow() {
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "4 rooms available" })).toBeVisible();
  await noOverflow();
  await checkAccessibility(page);
  await page.getByLabel("Date", { exact: true }).selectOption("2026-12-25");
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await noOverflow();
  await page.getByRole("button", { name: "Fern, 2 seats, available" }).click();
  await page.getByLabel("Meeting title").fill("a".repeat(80));
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await page.getByRole("navigation").getByText("My bookings").click();
  await expect(page.getByRole("article")).toBeVisible();
  await noOverflow();
  await checkAccessibility(page);
});

test("returning from My bookings keeps the phone map and equipment filters", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Amenities" }).click();
  await page.getByLabel("Whiteboard").check();
  await page.getByRole("button", { name: "Apply filters" }).click();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await page.getByRole("navigation").getByText("My bookings").click();
  await expect(page.getByText("No upcoming bookings")).toBeVisible();
  await page.getByRole("navigation").getByText("Room finder").click();
  await expect(page.getByRole("button", { name: "Map", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: "Fern, 2 seats, outside filters" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Cedar, 4 seats, available" })).toBeEnabled();
});
