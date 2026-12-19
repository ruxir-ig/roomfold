import { ArrowRight, Check, DoorOpen, TriangleAlert } from "lucide-react";
import { type FormEvent, useState } from "react";
import { type Booking, rooms, type Search, titleLimit } from "../shared/office.ts";
import { type Clock, isFree, nextOpening, officeClock, startTimes } from "../shared/schedule.ts";
import { errorMessage, RequestError, saveBooking, useSchedule } from "./api.ts";
import { Dialog, SearchFields } from "./controls.tsx";
import { timeLabel, timeRange } from "./format.ts";

export interface Selection {
  roomId: string;
  search: Search;
  clock: Clock;
  original?: Booking;
}

export function BookingDialog({
  selection,
  onClose,
  onSaved,
}: {
  selection: Selection;
  onClose: () => void;
  onSaved: (booking: Booking) => void;
}) {
  const { original } = selection;
  const [title, setTitle] = useState(original?.title ?? "");
  const [roomId, setRoomId] = useState(selection.roomId);
  const [search, setSearch] = useState<Search>(selection.search);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const schedule = useSchedule(search.date);
  const room = rooms.find((item) => item.id === roomId);
  const clock = schedule.data ? officeClock(new Date(schedule.data.now)) : selection.clock;
  const busy = (schedule.data?.busy ?? []).filter(
    (time) => !original || time.ownId !== original.id,
  );
  const full = room && search.people > room.capacity;
  const taken = !isFree(roomId, search, busy);
  const validTime = startTimes(search.date, search.duration, clock).includes(search.start);
  const available = Boolean(schedule.data && validTime && !full && !taken && !stale);
  const next = taken ? nextOpening(roomId, search, busy, clock) : undefined;

  function changeTime(nextSearch: Search) {
    setSearch(nextSearch);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!available || saving) return;
    if (!title.trim()) {
      setError("Enter a meeting title.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const { date, start, duration, people } = search;
      const saved = await saveBooking({ date, start, duration, people, roomId, title }, original);
      onSaved(saved);
    } catch (reason) {
      setError(
        reason instanceof RequestError
          ? errorMessage(reason)
          : "Couldn’t confirm the save. Check My bookings before trying again.",
      );
      if (
        reason instanceof RequestError &&
        ["STALE", "NOT_FOUND", "STARTED"].includes(reason.code)
      ) {
        setStale(true);
      }
      schedule.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title={original ? "Edit booking" : "Book a room"} onClose={onClose} locked={saving}>
      <form onSubmit={submit}>
        <fieldset disabled={saving || stale}>
          <label className="form-field">
            Meeting title
            <input
              name="title"
              maxLength={titleLimit}
              required
              placeholder="e.g. Design review"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setError("");
              }}
            />
          </label>
          <label className="form-field">
            Room
            <select
              value={roomId}
              onChange={(event) => {
                setRoomId(event.target.value);
                setError("");
              }}
            >
              {rooms.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.capacity} seats
                  {schedule.data && !isFree(item.id, search, busy) ? " · Booked" : ""}
                </option>
              ))}
            </select>
          </label>
          <p className="amenities-line">
            <DoorOpen size={16} />
            {room?.amenities.join("  ·  ")}
          </p>
          <div className="dialog-fields">
            <SearchFields search={search} clock={clock} onChange={changeTime} />
          </div>
          <div className="availability" aria-live="polite">
            {schedule.error ? (
              <p className="warning">
                {schedule.error}{" "}
                <button type="button" className="text-button" onClick={schedule.refresh}>
                  Retry
                </button>
              </p>
            ) : !schedule.data ? (
              <p>Checking availability…</p>
            ) : full ? (
              <p className="warning">
                {room.name} seats {room.capacity}. Choose a larger room or a smaller group.
              </p>
            ) : !validTime ? (
              <p className="warning">This time has passed. Choose a new start time or date.</p>
            ) : taken ? (
              <div className="conflict">
                <p>
                  <TriangleAlert size={17} /> {room?.name} is booked during this time.
                </p>
                {next !== undefined ? (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => changeTime({ ...search, start: next })}
                  >
                    Use next opening at {timeLabel(next)} <ArrowRight size={15} />
                  </button>
                ) : (
                  <p>Try another room or date.</p>
                )}
              </div>
            ) : (
              <p className="available">
                <Check size={17} /> Available · {timeRange(search)} IST
              </p>
            )}
          </div>
        </fieldset>
        {!original && (
          <p className="session-note">You can manage this booking only in this browser.</p>
        )}
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={onClose} disabled={saving}>
            {stale ? "Close" : "Cancel"}
          </button>
          <button type="submit" className="primary" disabled={!available || saving}>
            {saving ? "Saving…" : original ? "Save changes" : "Confirm booking"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
