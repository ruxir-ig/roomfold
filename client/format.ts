import type { Search } from "../shared/office.ts";
import { addDays } from "../shared/schedule.ts";

const weekday = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const shortDate = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function dateLabel(date: string, today?: string) {
  if (date === today) return `Today, ${shortDate.format(new Date(date))}`;
  if (today && date === addDays(today, 1)) return `Tomorrow, ${shortDate.format(new Date(date))}`;
  return weekday.format(new Date(date));
}

export function timeLabel(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

export function timeRange(period: Pick<Search, "start" | "duration">) {
  return `${timeLabel(period.start)} – ${timeLabel(period.start + period.duration)}`;
}

export function durationLabel(minutes: number) {
  if (minutes === 30) return "30 minutes";
  if (minutes === 90) return "1 hr 30 min";
  return minutes === 60 ? "1 hour" : "2 hours";
}

export function peopleLabel(people: number) {
  return people === 1 ? "1 person" : `${people} people`;
}
