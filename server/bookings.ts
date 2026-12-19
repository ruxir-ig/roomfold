import { type Db, MongoServerError, ObjectId, type UpdateFilter, type WithId } from "mongodb";
import type { Booking, BookingInput, BusyTime } from "../shared/office.ts";
import { type Clock, defaultSearch, occupiedSlots } from "../shared/schedule.ts";
import { ApiError } from "./validation.ts";

interface Document extends BookingInput {
  owner: string;
  active: boolean;
  slots: number[];
  revision: number;
}

function asBooking(doc: WithId<Document>): Booking {
  const { _id, roomId, title, date, start, duration, people, revision } = doc;
  return { id: _id.toHexString(), roomId, title, date, start, duration, people, revision };
}

function handleConflict(error: unknown): never {
  if (error instanceof MongoServerError && error.code === 11000) {
    throw new ApiError(409, "ROOM_BUSY", "Someone booked this time. Choose another slot or room.");
  }
  throw error;
}

export function bookingStore(db: Db) {
  const bookings = db.collection<Document>("bookings");

  async function prepare() {
    // Each occupied half hour becomes a unique key. The write itself claims every
    // slot, so two requests cannot both win after reading the same free time.
    await bookings.createIndex(
      { date: 1, roomId: 1, slots: 1 },
      {
        name: "one_meeting_per_slot",
        unique: true,
        partialFilterExpression: { active: true },
      },
    );
    await bookings.createIndex({ owner: 1, active: 1, date: 1, start: 1 });
  }

  async function busyTimes(date: string, owner: string): Promise<BusyTime[]> {
    const rows = await bookings
      .find(
        { date, active: true },
        {
          projection: { roomId: 1, start: 1, duration: 1, owner: 1 },
          sort: { start: 1, roomId: 1 },
        },
      )
      .toArray();
    return rows.map((row) => ({
      roomId: row.roomId,
      start: row.start,
      duration: row.duration,
      ...(owner === row.owner ? { ownId: row._id.toHexString() } : {}),
    }));
  }

  async function mine(owner: string, clock: Clock) {
    const rows = await bookings
      .find({ owner, active: true, date: { $gte: clock.today } })
      .sort({ date: 1, start: 1, _id: 1 })
      .toArray();
    return rows
      .filter((row) => row.date > clock.today || row.start >= clock.earliest)
      .map(asBooking);
  }

  async function create(owner: string, input: BookingInput) {
    const row = {
      ...input,
      owner,
      active: true,
      revision: 1,
      slots: occupiedSlots(input.start, input.duration),
    };
    const result = await bookings.insertOne(row).catch(handleConflict);
    return asBooking({ ...row, _id: result.insertedId });
  }

  async function change(
    owner: string,
    id: string,
    revision: number,
    clock: Clock,
    input: BookingInput | null,
  ) {
    const missing = new ApiError(404, "NOT_FOUND", "Booking not found in this browser.");
    if (!ObjectId.isValid(id)) throw missing;
    const target = { _id: new ObjectId(id), owner, active: true };
    const update: UpdateFilter<Document> = {
      $set: input
        ? { ...input, slots: occupiedSlots(input.start, input.duration) }
        : { active: false },
      $inc: { revision: 1 },
    };
    // Check the old revision and time in the same operation that changes the booking.
    const result = await bookings
      .findOneAndUpdate(
        {
          ...target,
          revision,
          $or: [
            { date: { $gt: clock.today } },
            { date: clock.today, start: { $gte: clock.earliest } },
          ],
        },
        update,
        { returnDocument: "after" },
      )
      .catch(handleConflict);
    if (result) return asBooking(result);

    const current = await bookings.findOne(target);
    if (!current) throw missing;
    if (current.revision !== revision) {
      throw new ApiError(
        412,
        "STALE",
        "This booking changed elsewhere. Reopen it to see the latest version.",
      );
    }
    throw new ApiError(409, "STARTED", "This meeting has already started.");
  }

  async function seed(clock: Clock) {
    if (await bookings.findOne({}, { projection: { _id: 1 } })) return;
    const search = defaultSearch(clock);
    for (const roomId of ["birch", "willow"]) {
      try {
        await create("demo", { ...search, title: "Sample meeting", roomId });
      } catch (error) {
        if (!(error instanceof ApiError && error.code === "ROOM_BUSY")) throw error;
      }
    }
  }

  return { prepare, busyTimes, mine, create, change, seed };
}

export type BookingStore = ReturnType<typeof bookingStore>;
