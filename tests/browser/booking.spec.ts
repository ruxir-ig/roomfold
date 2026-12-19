import { expect, type Page, test } from "@playwright/test";

async function chooseDate(page: Page, date: string) {
  const response = page.waitForResponse((res) => res.url().endsWith(`/availability?date=${date}`));
  await page.getByLabel("Date", { exact: true }).selectOption(date);
  await response;
  await expect(page.getByRole("heading", { name: "6 rooms available" })).toBeVisible();
}

test("book on the map, reload, edit, cancel and reclaim the time", async ({ page }) => {
  await page.goto("/");
  await chooseDate(page, "2026-12-22");
  await page.getByRole("button", { name: "Cedar, 4 seats, available" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Meeting title").fill("  Team sync  ");
  await dialog.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("status")).toContainText("Cedar booked");
  await expect(page.getByRole("button", { name: "Cedar, 4 seats, booked" })).toBeVisible();
  await page.getByRole("navigation").getByText("My bookings").click();
  await page.reload();
  const meeting = page.getByRole("article", { name: "Team sync" });
  await expect(meeting).toContainText("10:30 AM – 11:30 AM");
  await meeting.getByRole("button", { name: "Edit" }).click();
  await expect(dialog.getByText(/Available · 10:30 AM/)).toBeVisible();
  await dialog.getByRole("combobox", { name: "Room", exact: true }).selectOption("fern");
  await dialog.getByLabel("Start time").selectOption("870");
  await dialog.getByLabel("Duration").selectOption("90");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(meeting).toContainText("Fern");
  await expect(meeting).toContainText("2:30 PM – 4:00 PM");
  await meeting.getByRole("button", { name: "Cancel" }).click();
  await dialog.getByRole("button", { name: "Keep booking" }).click();
  await expect(meeting).toBeVisible();
  await meeting.getByRole("button", { name: "Cancel" }).click();
  await dialog.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByRole("heading", { name: "No upcoming bookings" })).toBeVisible();
  await page.getByRole("navigation").getByText("Room finder").click();
  await page.getByLabel("Start time").selectOption("870");
  await expect(page.getByRole("button", { name: "Fern, 2 seats, available" })).toBeVisible();
});

test("another browser wins the slot, the losing draft moves to the next opening", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await chooseDate(page, "2026-12-23");
  await page.getByRole("button", { name: /Cedar .* Book$/ }).click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Confirm booking" });
  await dialog.getByLabel("Meeting title").fill("Quarterly review");
  await expect(confirm).toBeEnabled();
  await request.get("/api/availability");
  const winner = await request.post("/api/bookings", {
    data: {
      roomId: "cedar",
      title: "Private meeting",
      date: "2026-12-23",
      start: 660,
      duration: 60,
      people: 2,
    },
  });
  expect(winner.status()).toBe(201);
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("Someone booked this time");
  await dialog.getByRole("button", { name: "Use next opening at 12:00 PM" }).click();
  await expect(dialog.getByLabel("Meeting title")).toHaveValue("Quarterly review");
  await confirm.click();
  await page.getByRole("navigation").getByText("My bookings").click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("12:00 PM – 1:00 PM");
  await expect(page.getByText("Private meeting")).toHaveCount(0);
});

test("an old edit cannot overwrite the same booking changed from another tab", async ({ page }) => {
  await page.goto("/");
  await chooseDate(page, "2026-12-24");
  await page.getByRole("button", { name: /Maple .* Book$/ }).click();
  await page.getByLabel("Meeting title").fill("Daily planning");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await page.getByRole("navigation").getByText("My bookings").click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const { bookings } = await (await page.request.get("/api/bookings")).json();
  const { id, revision, ...input } = bookings[0];
  const update = await page.request.put(`/api/bookings/${id}`, {
    headers: { "If-Match": `"${revision}"` },
    data: { ...input, title: "Updated from another tab" },
  });
  expect(update.status()).toBe(200);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert")).toContainText("changed elsewhere");
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("article")).toContainText("Updated from another tab");
});

test("a failed availability request shows a retry and never reports a free room", async ({
  page,
}) => {
  await page.route(
    "**/api/availability",
    (route) =>
      route.fulfill({
        status: 503,
        json: { code: "UNAVAILABLE", message: "Database unavailable. Try again shortly." },
      }),
    { times: 1 },
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Database unavailable");
  await expect(page.getByRole("button", { name: /Cedar/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "4 rooms available" })).toBeVisible();
});
