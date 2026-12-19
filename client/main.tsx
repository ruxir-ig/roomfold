import { CalendarCheck, CheckCircle2, CircleHelp, Map as MapIcon, MapPin, X } from "lucide-react";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Booking } from "../shared/office.ts";
import { rooms } from "../shared/office.ts";
import { BookingDialog, type Selection } from "./BookingDialog.tsx";
import { Bookings } from "./Bookings.tsx";
import { Dialog } from "./controls.tsx";
import { Finder, type FinderState } from "./Finder.tsx";
import { dateLabel, timeLabel } from "./format.ts";
import "./styles.css";

function Guide({ close }: { close: () => void }) {
  return (
    <Dialog title="Booking guide" onClose={close}>
      <div className="guide">
        <h3>Choose a time</h3>
        <p>
          Rooms are open daily from 8 AM to 8 PM in Pune. Book 30 minutes to 2 hours, up to 29 days
          ahead.
        </p>
        <h3>Pick a room</h3>
        <p>
          Set your group size and amenities. Choose a room from the list or floor plan. Select a
          booked room to see the next opening.
        </p>
        <h3>Manage your bookings</h3>
        <p>
          Use My bookings in this browser to edit or cancel before a meeting starts. Other browsers
          see only the occupied time.
        </p>
        <p>Clearing cookies removes access to your bookings. It won’t free the rooms.</p>
      </div>
      <div className="dialog-actions">
        <button type="button" className="primary" onClick={close}>
          Got it
        </button>
      </div>
    </Dialog>
  );
}

function App() {
  const [mine, setMine] = useState(window.location.hash === "#bookings");
  const [filters, setFilters] = useState<FinderState>({ required: [], showMap: false });
  const [selection, setSelection] = useState<Selection>();
  const [help, setHelp] = useState(false);
  const [notice, setNotice] = useState("");
  const [change, setChange] = useState(0);

  useEffect(() => {
    function navigate() {
      setMine(window.location.hash === "#bookings");
      setSelection(undefined);
      setHelp(false);
      setNotice("");
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  useEffect(() => {
    document.title = `${mine ? "My bookings" : "Find a room"} · Roomfold`;
  }, [mine]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 7500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function update(message: string) {
    setChange((n) => n + 1);
    setNotice(message);
    setSelection(undefined);
  }

  function saved(booking: Booking) {
    const room = rooms.find((item) => item.id === booking.roomId);
    const { date, start, duration, people } = booking;
    if (!mine) setFilters({ ...filters, selected: { date, start, duration, people } });
    update(
      `${room?.name} ${selection?.original ? "updated" : "booked"} · ${dateLabel(date)}, ${timeLabel(start)}`,
    );
  }

  return (
    <>
      <header className="site-header">
        <div className="shell site-bar">
          <a className="brand" href="#find">
            <img src="/roomfold.svg" width="33" height="33" alt="" />
            Roomfold
          </a>
          <nav aria-label="Main">
            <a aria-current={!mine ? "page" : undefined} href="#find">
              <MapIcon size={18} />
              Room finder
            </a>
            <a aria-current={mine ? "page" : undefined} href="#bookings">
              <CalendarCheck size={18} />
              My bookings
            </a>
          </nav>
          <div className="location">
            <MapPin size={17} />
            Pune office
          </div>
          <button
            className="icon-button help"
            aria-label="Booking guide"
            type="button"
            onClick={() => setHelp(true)}
          >
            <CircleHelp size={21} />
          </button>
        </div>
      </header>
      <main className="shell">
        {mine ? (
          <Bookings
            change={change}
            onEdit={setSelection}
            onCancelled={() => update("Booking cancelled. The room is available again.")}
          />
        ) : (
          <Finder change={change} filters={filters} onChange={setFilters} onBook={setSelection} />
        )}
      </main>
      {selection && (
        <BookingDialog
          selection={selection}
          onClose={() => {
            setSelection(undefined);
            setChange((n) => n + 1);
          }}
          onSaved={saved}
        />
      )}
      {help && <Guide close={() => setHelp(false)} />}
      {notice && (
        <div className="toast" role="status">
          <CheckCircle2 size={19} />
          <span>{notice}</span>
          {!mine && <a href="#bookings">My bookings</a>}
          <button
            type="button"
            className="icon-button"
            aria-label="Dismiss"
            onClick={() => setNotice("")}
          >
            <X size={17} />
          </button>
        </div>
      )}
    </>
  );
}

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
