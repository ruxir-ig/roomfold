import { z } from "zod";
import { type BookingInput, maxPeople, rooms, titleLimit } from "../shared/office.ts";
import { type Clock, durations, startTimes } from "../shared/schedule.ts";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function checkDate(value: unknown, clock: Clock): string {
  const date = z.iso.date().safeParse(value);
  if (!date.success || date.data < clock.today || date.data > clock.lastDate) {
    throw new ApiError(400, "INVALID_DATE", "Choose a date within the 30-day booking window.");
  }
  return date.data;
}

const input = z.strictObject({
  title: z
    .string()
    .trim()
    .min(1)
    .max(titleLimit)
    .regex(/^[^\p{Cc}]+$/u),
  roomId: z.string(),
  date: z.string(),
  start: z.int(),
  duration: z.int(),
  people: z.int().min(1).max(maxPeople),
});

export function checkBooking(body: unknown, clock: Clock): BookingInput {
  const parsed = input.safeParse(body);
  if (!parsed.success) {
    const isTitle = parsed.error.issues.some((issue) => issue.path[0] === "title");
    throw new ApiError(
      400,
      "INVALID_INPUT",
      isTitle
        ? `Enter a meeting title of 1 to ${titleLimit} characters on one line.`
        : "Check the room, time and number of people.",
    );
  }
  const booking = parsed.data;
  const room = rooms.find((item) => item.id === booking.roomId);
  if (!room) throw new ApiError(400, "UNKNOWN_ROOM", "Choose a room on this floor.");
  if (booking.people > room.capacity) {
    throw new ApiError(400, "CAPACITY", `${room.name} seats up to ${room.capacity} people.`);
  }
  checkDate(booking.date, clock);
  if (
    !durations.includes(booking.duration) ||
    !startTimes(booking.date, booking.duration, clock).includes(booking.start)
  ) {
    throw new ApiError(
      400,
      "INVALID_TIME",
      "Choose a future half-hour slot between 8 am and 8 pm IST.",
    );
  }
  return booking;
}

export function checkRevision(header?: string) {
  if (!header)
    throw new ApiError(428, "MISSING_REVISION", "Send the booking revision in If-Match.");
  if (!/^"[1-9]\d{0,8}"$/.test(header)) {
    throw new ApiError(400, "INVALID_REVISION", "Use the quoted revision number in If-Match.");
  }
  return Number(header.slice(1, -1));
}
