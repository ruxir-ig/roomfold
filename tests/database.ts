import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { bookingStore } from "../server/bookings.ts";

// Always select a fresh database, even when the connection URI contains a database name.
export async function testDatabase() {
  const client = new MongoClient(process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27018", {
    serverSelectionTimeoutMS: 4000,
  });
  const db = client.db(`roomfold_test_${randomUUID()}`);
  const store = bookingStore(db);
  async function dispose() {
    try {
      await db.dropDatabase();
    } finally {
      await client.close();
    }
  }
  await client.connect();
  await store.prepare();
  return { db, store, dispose };
}
