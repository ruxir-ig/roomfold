import type { BusyTime, Search } from "./office.ts";

export const open = 8 * 60;
export const close = 20 * 60;
export const step = 30;
export const durations = [30, 60, 90, 120];
export const bookingDays = 30;
const minutesPerDay = 24 * 60;
const minute = 60_000;

// One office in Pune. Its wall clock is always UTC+05:30, even for overseas visitors.
export function officeClock(now: Date) {
  const local = new Date(now.getTime() + 330 * minute);
  const today = local.toISOString().slice(0, 10);
  const midnight = Date.parse(today);
  const earliest = Math.ceil((local.getTime() - midnight) / (step * minute)) * step;
  return { today, earliest, lastDate: addDays(today, bookingDays - 1) };
}

export type Clock = ReturnType<typeof officeClock>;

export function addDays(date: string, days: number) {
  return new Date(Date.parse(date) + days * minutesPerDay * minute).toISOString().slice(0, 10);
}

export function defaultSearch(clock: Clock): Search {
  const start = Math.max(open, clock.earliest);
  const fitsToday = start + 60 <= close;
  return {
    date: fitsToday ? clock.today : addDays(clock.today, 1),
    start: fitsToday ? start : 9 * 60,
    duration: 60,
    people: 2,
  };
}

export function startTimes(date: string, duration: number, clock: Clock) {
  if (date < clock.today || date > clock.lastDate) return [];
  const first = date === clock.today ? Math.max(open, clock.earliest) : open;
  const times: number[] = [];
  for (let time = first; time + duration <= close; time += step) times.push(time);
  return times;
}

export function occupiedSlots(start: number, duration: number) {
  return Array.from({ length: duration / step }, (_, i) => start + step * i);
}

// Intervals include their start and exclude their end, so adjacent meetings fit.
export function overlaps(a: Pick<Search, "start" | "duration">, b: BusyTime) {
  return a.start < b.start + b.duration && b.start < a.start + a.duration;
}

export function isFree(
  roomId: string,
  period: Pick<Search, "start" | "duration">,
  busy: BusyTime[],
) {
  return !busy.some((item) => item.roomId === roomId && overlaps(period, item));
}

export function nextOpening(roomId: string, search: Search, busy: BusyTime[], clock: Clock) {
  return startTimes(search.date, search.duration, clock).find(
    (start) => start > search.start && isFree(roomId, { ...search, start }, busy),
  );
}
