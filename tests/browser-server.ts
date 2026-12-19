import { createApp } from "../server/app.ts";
import { serveClient } from "../server/client.ts";
import { officeClock } from "../shared/schedule.ts";
import { testDatabase } from "./database.ts";

// Fix the clock only for the test process. Production always uses the server time.
const now = () => new Date("2026-12-19T04:47:00Z");
const { db, store, dispose } = await testDatabase();
await store.seed(officeClock(now()));
const app = createApp({ store, now, ping: () => db.command({ ping: 1 }) });
serveClient(app);
const server = app.listen(4179, "127.0.0.1");

function shutdown() {
  server.close(async () => {
    await dispose();
    process.exit(0);
  });
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
