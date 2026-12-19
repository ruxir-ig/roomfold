import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { MongoNetworkError, ObjectId } from "mongodb";
import { createApp } from "../server/app.ts";
import { bookingStore } from "../server/bookings.ts";
import type { Booking, BookingInput } from "../shared/office.ts";
import { officeClock } from "../shared/schedule.ts";
import { testDatabase } from "./database.ts";

const { store, db, dispose } = await testDatabase();
let instant = new Date("2026-12-19T05:45:00Z");
let offline = false;
const app = createApp({
  store,
  now: () => instant,
  ping: () => {
    if (offline) throw new MongoNetworkError("sensitive host info");
    return db.command({ ping: 1 });
  },
});
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert.ok(address && typeof address !== "string");
const base = `http://127.0.0.1:${address.port}/api`;
const draft: BookingInput = {
  roomId: "cedar",
  date: "2026-12-20",
  start: 600,
  duration: 60,
  title: "Design review",
  people: 4,
};

async function newSession() {
  const result = await fetch(`${base}/availability`);
  assert.equal(result.status, 200);
  const cookie = result.headers.get("set-cookie");
  assert.match(cookie ?? "", /HttpOnly; SameSite=Strict/);
  assert.equal(result.headers.get("cache-control"), "no-store");
  await result.json();
  return cookie?.split(";")[0] ?? "";
}

let alice: string;
let bob: string;
before(async () => {
  [alice, bob] = await Promise.all([newSession(), newSession()]);
  assert.notEqual(alice, bob);
});
after(async () => {
  server.close();
  await once(server, "close");
  await dispose();
});

function request(cookie: string, method: string, path: string, body?: unknown, revision?: number) {
  const headers: Record<string, string> = { cookie };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (revision !== undefined) headers["If-Match"] = `"${revision}"`;
  return fetch(`${base}${path}`, { method, headers, body: JSON.stringify(body) });
}

async function create(cookie: string, fields: Partial<BookingInput> = {}): Promise<Booking> {
  const result = await request(cookie, "POST", "/bookings", { ...draft, ...fields });
  assert.equal(result.status, 201);
  assert.equal(result.headers.get("etag"), '"1"');
  return result.json();
}

test("health checks the database and withholds internal connection details", async () => {
  assert.deepEqual(await (await fetch(`${base}/health`)).json(), { ok: true });
  offline = true;
  const result = await fetch(`${base}/health`);
  offline = false;
  assert.equal(result.status, 503);
  assert.doesNotMatch(await result.text(), /sensitive/);
});

test("validate JSON, sessions, dates, slots, capacity and unexpected fields before writing", async () => {
  const count = await db.collection("bookings").countDocuments();
  const invalid = [
    { title: "  " },
    { title: "a".repeat(81) },
    { title: "line\nbreak" },
    { people: 0 },
    { people: 5 },
    { people: 2.5 },
    { date: "2026-12-18" },
    { date: "2027-01-18" },
    { date: "2026-12-32" },
    { date: "2026-12-19", start: 660 },
    { start: 615 },
    { duration: 0 },
    { duration: 150 },
    { start: 1170 },
    { roomId: "garden" },
    { roomId: { $ne: "" } },
    { owner: "somebody" },
    { slots: [] },
    { active: false },
  ];
  for (const patch of invalid) {
    const result = await request(alice, "POST", "/bookings", { ...draft, ...patch });
    assert.equal(result.status, 400, JSON.stringify(patch));
    assert.ok((await result.json()).message);
  }
  for (const query of ["date=bad", "date=2026-12-20&date=2026-12-21", "date=2027-01-18"]) {
    assert.equal((await request(alice, "GET", `/availability?${query}`)).status, 400);
  }
  const invalidJson = await fetch(`${base}/bookings`, {
    method: "POST",
    body: "{",
    headers: { cookie: alice, "Content-Type": "application/json" },
  });
  assert.equal(invalidJson.status, 400);
  assert.equal((await request(alice, "POST", "/bookings")).status, 415);
  assert.equal((await request("", "POST", "/bookings", draft)).status, 401);
  assert.equal(
    (await request(alice, "POST", "/bookings", { title: "x".repeat(5000) })).status,
    413,
  );
  assert.equal((await request(alice, "GET", "/unknown")).status, 404);
  assert.equal(await db.collection("bookings").countDocuments(), count);
});

test("persist a trimmed title, expose only time blocks to other browsers and enforce ownership", async () => {
  const meeting = await create(alice, { title: "  Team huddle  " });
  const path = `/bookings/${meeting.id}`;
  assert.equal(meeting.title, "Team huddle");
  assert.equal("owner" in meeting, false);
  const saved = await db.collection("bookings").findOne({ _id: new ObjectId(meeting.id) });
  assert.deepEqual(saved?.slots, [600, 630]);
  assert.notEqual(saved?.owner, alice.split("=")[1]);
  const freshStore = bookingStore(db);
  assert.deepEqual(await freshStore.mine(saved?.owner, officeClock(instant)), [meeting]);
  const url = `/availability?date=${draft.date}`;
  const theirs = await (await request(bob, "GET", url)).json();
  assert.deepEqual(theirs.busy, [{ roomId: "cedar", start: 600, duration: 60 }]);
  const ours = await (await request(alice, "GET", url)).json();
  assert.equal(ours.busy[0].ownId, meeting.id);
  assert.deepEqual((await (await request(bob, "GET", "/bookings")).json()).bookings, []);
  assert.equal((await request(bob, "PUT", path, draft, 1)).status, 404);
  assert.equal((await request(bob, "DELETE", path, undefined, 1)).status, 404);
  assert.equal((await request(alice, "DELETE", "/bookings/nope", undefined, 1)).status, 404);
  assert.equal((await request(alice, "PUT", path, draft)).status, 428);
  assert.equal((await request(alice, "DELETE", path, undefined, 0)).status, 400);
});

test("12 simultaneous overlapping requests produce exactly one active booking", async () => {
  const same = { ...draft, date: "2026-12-21", duration: 90 };
  const responses = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      request(i % 2 ? alice : bob, "POST", "/bookings", { ...same, start: 600 + (i % 3) * 30 }),
    ),
  );
  assert.equal(responses.filter((result) => result.status === 201).length, 1);
  assert.equal(responses.filter((result) => result.status === 409).length, 11);
  assert.equal(
    await db.collection("bookings").countDocuments({ date: same.date, active: true }),
    1,
  );
});

test("adjacent times and other rooms fit, a conflicting edit leaves the old reservation intact", async () => {
  const date = "2026-12-22";
  const first = await create(alice, { date });
  await create(bob, { date, start: 660 });
  await create(bob, { date, roomId: "maple" });
  const result = await request(
    alice,
    "PUT",
    `/bookings/${first.id}`,
    { ...draft, date, start: 630 },
    1,
  );
  assert.equal(result.status, 409);
  assert.equal((await result.json()).code, "ROOM_BUSY");
  const saved = await db.collection("bookings").findOne({ _id: new ObjectId(first.id) });
  assert.equal(saved?.revision, 1);
  assert.deepEqual(saved?.slots, [600, 630]);
});

test("only one tab can edit a revision, then cancellation releases all slots", async () => {
  const date = "2026-12-23";
  const meeting = await create(alice, { date });
  const path = `/bookings/${meeting.id}`;
  const edits = await Promise.all(
    [720, 750].map((start) => request(alice, "PUT", path, { ...draft, date, start }, 1)),
  );
  assert.deepEqual(edits.map((r) => r.status).sort(), [200, 412]);
  const changed = await edits.find((r) => r.status === 200)?.json();
  assert.equal(changed.revision, 2);
  await create(bob, { date });
  assert.equal((await request(alice, "DELETE", path, undefined, 1)).status, 412);
  assert.equal((await request(alice, "DELETE", path, undefined, 2)).status, 204);
  assert.equal((await request(alice, "DELETE", path, undefined, 2)).status, 404);
  await create(bob, { date, start: changed.start });
});

test("a meeting that started cannot be moved or cancelled", async () => {
  const meeting = await create(alice, { date: "2026-12-19", start: 690 });
  const before = instant;
  instant = new Date("2026-12-19T06:00:00.001Z");
  try {
    const path = `/bookings/${meeting.id}`;
    assert.equal((await request(alice, "PUT", path, draft, 1)).status, 409);
    assert.equal((await request(alice, "DELETE", path, undefined, 1)).status, 409);
    const mine = await (await request(alice, "GET", "/bookings")).json();
    assert.ok(!mine.bookings.some((item: Booking) => item.id === meeting.id));
  } finally {
    instant = before;
  }
});
