import { createServer } from "node:http";
import express from "express";
import { MongoClient } from "mongodb";
import { officeClock } from "../shared/schedule.ts";
import { createApp } from "./app.ts";
import { bookingStore } from "./bookings.ts";

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 4080);
const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27018/roomfold";
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
const db = client.db();
const store = bookingStore(db);

async function start() {
  await client.connect();
  await store.prepare();
  if (process.env.DEMO_DATA === "true") await store.seed(officeClock(new Date()));
  const app = createApp({
    store,
    ping: () => db.command({ ping: 1 }),
    secureCookie: process.env.SECURE_COOKIE === "true",
  });
  const server = createServer(app);
  if (process.argv.includes("--dev")) {
    const { createServer: createVite } = await import("vite");
    const vite = await createVite({ server: { middlewareMode: true, hmr: { server } } });
    app.use(vite.middlewares);
  } else {
    app.use((_req, res, next) => {
      res.set(
        "Content-Security-Policy",
        "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      );
      next();
    });
    app.use(express.static("dist"));
  }

  server.listen(port, host, () => console.log(`Roomfold is listening on http://${host}:${port}`));
  function stop() {
    server.close(async () => {
      await client.close();
      process.exit(0);
    });
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

start().catch(async (error) => {
  console.error("Cannot start Roomfold. Check MongoDB and the server configuration.", error.name);
  await client.close();
  process.exitCode = 1;
});
