import { useCallback, useEffect, useState } from "react";
import type { Booking, BookingInput, Schedule } from "../shared/office.ts";

export class RequestError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const timeout = AbortSignal.timeout(12000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const response = await fetch(`/api/${path}`, { ...options, signal });
  if (response.status === 204) return undefined as T;
  const result = await response.json();
  if (!response.ok) throw new RequestError(result.code, result.message);
  return result;
}

export function errorMessage(error: unknown) {
  return error instanceof RequestError
    ? error.message
    : "Couldn’t reach Roomfold. Check your connection and try again.";
}

export function saveBooking(input: BookingInput, original?: Booking) {
  return request<Booking>(original ? `bookings/${original.id}` : "bookings", {
    method: original ? "PUT" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(original ? { "If-Match": `"${original.revision}"` } : {}),
    },
    body: JSON.stringify(input),
  });
}

export function cancelBooking(booking: Booking) {
  return request<void>(`bookings/${booking.id}`, {
    method: "DELETE",
    headers: { "If-Match": `"${booking.revision}"` },
  });
}

interface Resource<T> {
  path: string;
  requestId: string;
  data?: T;
  error?: string;
}

// Only expose data for the current URL. Slower replies from yesterday's map
// must never make a room look available on the newly selected date.
function useResource<T>(path: string, change: number) {
  const [result, setResult] = useState<Resource<T>>();
  const [retry, setRetry] = useState(0);
  const refresh = useCallback(() => setRetry((count) => count + 1), []);
  const requestId = `${change}:${retry}`;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const data = await request<T>(path, { signal });
        if (!signal.aborted) setResult({ path, requestId, data });
      } catch (error) {
        if (!signal.aborted) setResult({ path, requestId, error: errorMessage(error) });
      }
    }
    load();
    const timer = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [path, requestId, refresh]);

  const current = result?.path === path ? result : undefined;
  return {
    data: current?.data,
    error: current?.requestId === requestId ? current.error : undefined,
    refresh,
  };
}

export function useSchedule(date?: string, change = 0) {
  return useResource<Schedule>(date ? `availability?date=${date}` : "availability", change);
}

export function useBookings(change: number) {
  return useResource<{ bookings: Booking[]; now: string }>("bookings", change);
}
