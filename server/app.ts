import { createHash, randomBytes } from "node:crypto";
import { parseCookie } from "cookie";
import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import { MongoError } from "mongodb";
import { defaultSearch, officeClock } from "../shared/schedule.ts";
import type { BookingStore } from "./bookings.ts";
import { ApiError, checkBooking, checkDate, checkRevision } from "./validation.ts";

interface AppOptions {
  store: BookingStore;
  ping: () => Promise<unknown>;
  now?: () => Date;
  secureCookie?: boolean;
}

function browserOwner(req: Request, res: Response, secure: boolean) {
  let token = parseCookie(req.headers.cookie ?? "").roomfold;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    if (req.method !== "GET") {
      throw new ApiError(401, "NO_SESSION", "Enable cookies and reload before booking.");
    }
    token = randomBytes(32).toString("hex");
    res.cookie("roomfold", token, {
      httpOnly: true,
      sameSite: "strict",
      secure,
      path: "/api",
      maxAge: 90 * 86400_000,
    });
  }
  return createHash("sha256").update(token).digest("hex");
}

const fail: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ApiError) {
    res.status(error.status).json({ code: error.code, message: error.message });
  } else if (error.type === "entity.too.large") {
    res.status(413).json({ code: "TOO_LARGE", message: "Keep the request under 4 KB." });
  } else if (error.status >= 400 && error.status < 500) {
    res.status(error.status).json({ code: "BAD_REQUEST", message: "Send a valid JSON request." });
  } else if (error instanceof MongoError) {
    res
      .status(503)
      .json({ code: "UNAVAILABLE", message: "Database unavailable. Try again shortly." });
  } else {
    console.error("Unexpected request failure", error.name);
    res.status(500).json({ code: "UNEXPECTED", message: "Something went wrong. Try again." });
  }
};

export function createApp({
  store,
  ping,
  now = () => new Date(),
  secureCookie = false,
}: AppOptions) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "no-referrer");
    next();
  });
  const api = express.Router();
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.get("/health", async (_req, res) => {
    await ping();
    res.json({ ok: true });
  });
  api.use((req, res, next) => {
    if (["PUT", "POST"].includes(req.method) && !req.is("application/json")) {
      throw new ApiError(415, "JSON_REQUIRED", "Send the booking as JSON.");
    }
    res.locals.owner = browserOwner(req, res, secureCookie);
    next();
  });
  api.use(express.json({ limit: "4kb" }));

  api.get("/availability", async (req, res) => {
    const time = now();
    const clock = officeClock(time);
    const date =
      req.query.date === undefined ? defaultSearch(clock).date : checkDate(req.query.date, clock);
    const busy = await store.busyTimes(date, res.locals.owner);
    res.json({ date, busy, now: time.toISOString() });
  });

  api.get("/bookings", async (_req, res) => {
    const time = now();
    const bookings = await store.mine(res.locals.owner, officeClock(time));
    res.json({ bookings, now: time.toISOString() });
  });

  api.post("/bookings", async (req, res) => {
    const input = checkBooking(req.body, officeClock(now()));
    const booking = await store.create(res.locals.owner, input);
    res.status(201).set("ETag", `"${booking.revision}"`).json(booking);
  });

  api.put("/bookings/:id", async (req, res) => {
    const clock = officeClock(now());
    const revision = checkRevision(req.get("If-Match"));
    const input = checkBooking(req.body, clock);
    const booking = await store.change(res.locals.owner, req.params.id, revision, clock, input);
    res.set("ETag", `"${booking.revision}"`).json(booking);
  });

  api.delete("/bookings/:id", async (req, res) => {
    const revision = checkRevision(req.get("If-Match"));
    await store.change(res.locals.owner, req.params.id, revision, officeClock(now()), null);
    res.status(204).end();
  });

  api.use((_req, res) => {
    res.status(404).json({ code: "NOT_FOUND", message: "Unknown API route." });
  });
  app.use("/api", api, fail);
  return app;
}
