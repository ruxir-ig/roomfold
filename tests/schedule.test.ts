import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  defaultSearch,
  isFree,
  nextOpening,
  occupiedSlots,
  officeClock,
  startTimes,
} from "../shared/schedule.ts";

const clock = officeClock(new Date("2026-12-19T05:30:00.001Z"));

test("IST crosses midnight and the year before UTC does", () => {
  const midnight = officeClock(new Date("2026-12-31T18:30:00.000Z"));
  assert.deepEqual(midnight, { today: "2027-01-01", earliest: 0, lastDate: "2027-01-30" });
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(defaultSearch(midnight).start, 480);
});

test("an exact boundary is valid, one millisecond later it is in the past", () => {
  const before = officeClock(new Date("2026-12-19T05:30:00.000Z"));
  assert.equal(defaultSearch(before).start, 660);
  assert.equal(clock.earliest, 690);
  assert.equal(startTimes(clock.today, 60, clock)[0], 690);
});

test("30-day window, half-hour increments and the 8 pm closing time", () => {
  assert.deepEqual(startTimes("2026-12-18", 30, clock), []);
  assert.deepEqual(startTimes(addDays(clock.today, 30), 60, clock), []);
  assert.equal(startTimes(clock.lastDate, 120, clock).at(-1), 1080);
  assert.equal(startTimes(clock.today, 30, clock).at(-1), 1170);
  assert.deepEqual(occupiedSlots(600, 90), [600, 630, 660]);
});

test("after the final hour, default to tomorrow while leaving shorter slots available", () => {
  const late = officeClock(new Date("2026-12-19T13:31:00Z"));
  assert.deepEqual(startTimes(late.today, 30, late), [1170]);
  assert.deepEqual(startTimes(late.today, 60, late), []);
  assert.deepEqual(defaultSearch(late), {
    date: "2026-12-20",
    start: 540,
    duration: 60,
    people: 2,
  });
});

test("the UI overlap check agrees with slot intersection for every supported interval", () => {
  const intervals = [30, 60, 90, 120].flatMap((duration) =>
    startTimes(clock.lastDate, duration, clock).map((start) => ({
      start,
      duration,
      roomId: "fern",
    })),
  );
  for (const a of intervals) {
    const slots = occupiedSlots(a.start, a.duration);
    for (const b of intervals) {
      const intersects = occupiedSlots(b.start, b.duration).some((slot) => slots.includes(slot));
      assert.equal(isFree("fern", a, [b]), !intersects);
      assert.equal(isFree("birch", a, [b]), true);
    }
  }
});

test("next opening fits the entire meeting around back-to-back bookings", () => {
  const search = defaultSearch(clock);
  const busy = [690, 750, 780].map((start) => ({ roomId: "cedar", start, duration: 30 }));
  assert.equal(nextOpening("cedar", search, busy, clock), 810);
  assert.equal(nextOpening("cedar", { ...search, start: 1140 }, busy, clock), undefined);
});
