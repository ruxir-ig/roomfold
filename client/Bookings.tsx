import { CalendarDays, CalendarPlus, MapPin, MonitorSmartphone, Pencil, Users } from "lucide-react";
import { useState } from "react";
import { type Booking, rooms } from "../shared/office.ts";
import { officeClock } from "../shared/schedule.ts";
import { cancelBooking, errorMessage, useBookings } from "./api.ts";
import type { Selection } from "./BookingDialog.tsx";
import { Dialog, LoadState } from "./controls.tsx";
import { dateLabel, peopleLabel, timeRange } from "./format.ts";
import { RoomArt } from "./RoomArt.tsx";

function CancelDialog({
  booking,
  onClose,
  onCancelled,
}: {
  booking: Booking;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const room = rooms.find((item) => item.id === booking.roomId);
  async function cancel() {
    setPending(true);
    try {
      await cancelBooking(booking);
      onCancelled();
    } catch (reason) {
      setError(errorMessage(reason));
      setPending(false);
    }
  }
  return (
    <Dialog title="Cancel this booking?" onClose={onClose} locked={pending}>
      <div className="cancel-description">
        <strong>{booking.title}</strong>
        <p>
          {room?.name} · {dateLabel(booking.date)} · {timeRange(booking)} IST
        </p>
        <p>Anyone can book this slot once you cancel.</p>
      </div>
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" className="secondary" disabled={pending} onClick={onClose}>
          Keep booking
        </button>
        <button type="button" className="danger" disabled={pending} onClick={cancel}>
          {pending ? "Cancelling…" : "Cancel booking"}
        </button>
      </div>
    </Dialog>
  );
}

export function Bookings({
  change,
  onEdit,
  onCancelled,
}: {
  change: number;
  onEdit: (selection: Selection) => void;
  onCancelled: () => void;
}) {
  const { data, error, refresh } = useBookings(change);
  const [cancelling, setCancelling] = useState<Booking>();
  const clock = data && officeClock(new Date(data.now));

  return (
    <section className="bookings" id="bookings">
      <div className="section-heading">
        <h1>My bookings</h1>
        <a className="primary" href="#find">
          <CalendarPlus size={17} /> Find a room
        </a>
      </div>
      <p className="ownership">
        <MonitorSmartphone size={18} /> Upcoming meetings booked in this browser. All times are in
        IST.
      </p>
      {!data || !clock ? (
        <LoadState error={error} onRetry={refresh} />
      ) : data.bookings.length === 0 ? (
        <div className="empty">
          <CalendarDays size={34} />
          <h2>No upcoming bookings</h2>
          <p>Your next room reservation will appear here.</p>
          <a href="#find" className="text-button">
            Find an available room
          </a>
        </div>
      ) : (
        <div className="booking-list">
          {data.bookings.map((booking) => {
            const room = rooms.find((item) => item.id === booking.roomId);
            return (
              <article key={booking.id} aria-label={booking.title}>
                <div className="meeting-time">
                  <strong>{dateLabel(booking.date, clock.today)}</strong>
                  <span>{timeRange(booking)}</span>
                </div>
                <RoomArt roomId={booking.roomId} />
                <div className="meeting-info">
                  <h2>{booking.title}</h2>
                  <p>
                    <MapPin size={15} />
                    {room?.name}, Floor 3 <Users size={15} />
                    {peopleLabel(booking.people)}
                  </p>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      onEdit({
                        roomId: booking.roomId,
                        original: booking,
                        search: booking,
                        clock,
                      })
                    }
                  >
                    <Pencil size={15} /> Edit
                  </button>
                  <button
                    type="button"
                    className="text-button cancel-link"
                    onClick={() => setCancelling(booking)}
                  >
                    Cancel
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {cancelling && (
        <CancelDialog
          booking={cancelling}
          onClose={() => {
            setCancelling(undefined);
            refresh();
          }}
          onCancelled={() => {
            setCancelling(undefined);
            onCancelled();
          }}
        />
      )}
    </section>
  );
}
