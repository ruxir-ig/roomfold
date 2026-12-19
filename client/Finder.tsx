import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  List,
  Map as MapIcon,
  SearchX,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { useState } from "react";
import { type Amenity, amenities, type BusyTime, rooms, type Search } from "../shared/office.ts";
import {
  type Clock,
  defaultSearch,
  isFree,
  nextOpening,
  officeClock,
  startTimes,
} from "../shared/schedule.ts";
import { useSchedule } from "./api.ts";
import type { Selection } from "./BookingDialog.tsx";
import { Dialog, LoadState, SearchFields } from "./controls.tsx";
import { FloorPlan, type RoomResult } from "./FloorPlan.tsx";
import { timeLabel, timeRange } from "./format.ts";
import { RoomArt } from "./RoomArt.tsx";

function classify(
  search: Search,
  busy: BusyTime[],
  required: Amenity[],
  clock: Clock,
): RoomResult[] {
  return rooms.map((room) => {
    if (room.capacity < search.people || required.some((item) => !room.amenities.includes(item))) {
      return { ...room, status: "filtered" };
    }
    if (!isFree(room.id, search, busy)) {
      return { ...room, status: "booked", next: nextOpening(room.id, search, busy, clock) };
    }
    return { ...room, status: "available" };
  });
}

function AmenitiesFilter({
  selected,
  onApply,
}: {
  selected: Amenity[];
  onApply: (items: Amenity[]) => void;
}) {
  const [draft, setDraft] = useState(selected);
  return (
    <Dialog title="Room amenities" onClose={() => onApply(selected)}>
      <p className="muted">Show rooms with all the equipment you select.</p>
      <div className="filter-options">
        {amenities.map((item) => (
          <label key={item}>
            <input
              type="checkbox"
              checked={draft.includes(item)}
              onChange={(event) =>
                setDraft(event.target.checked ? [...draft, item] : draft.filter((i) => i !== item))
              }
            />
            {item}
          </label>
        ))}
      </div>
      <div className="dialog-actions">
        <button type="button" className="text-button" onClick={() => setDraft([])}>
          Clear all
        </button>
        <button type="button" className="primary" onClick={() => onApply(draft)}>
          <Check size={17} /> Apply filters
        </button>
      </div>
    </Dialog>
  );
}

export interface FinderState {
  selected?: Search;
  required: Amenity[];
  showMap: boolean;
}

interface FinderProps {
  change: number;
  filters: FinderState;
  onChange: (next: FinderState) => void;
  onBook: (selection: Selection) => void;
}

export function Finder({ change, filters, onChange, onBook }: FinderProps) {
  const { selected, required, showMap } = filters;
  function onSearch(next: Search) {
    onChange({ ...filters, selected: next });
  }
  const { data, error, refresh } = useSchedule(selected?.date, change);
  const [highlighted, highlight] = useState<string>();
  const [filterOpen, setFilterOpen] = useState(false);
  const [showBooked, setShowBooked] = useState(false);
  const clock = officeClock(data ? new Date(data.now) : new Date());
  const search = selected ?? defaultSearch(clock);
  const valid = startTimes(search.date, search.duration, clock).includes(search.start);
  const results = classify(search, data?.busy ?? [], required, clock);
  const available = results.filter((room) => room.status === "available");
  const booked = results.filter((room) => room.status === "booked");
  const allBusy = available.length === 0 && booked.length > 0;
  const expanded = showBooked || allBusy;
  const next = booked
    .map((room) => room.next)
    .filter((time) => time !== undefined)
    .sort((a, b) => a - b)[0];

  function select(room: RoomResult) {
    highlight(undefined);
    onBook({ roomId: room.id, search, clock });
  }

  function reset() {
    onChange({ required: [], showMap });
    refresh();
  }

  function renderRoom(room: RoomResult) {
    const free = room.status === "available";
    return (
      <button
        type="button"
        key={room.id}
        className={`room-row ${room.id === highlighted ? "highlighted" : ""}`}
        onMouseEnter={() => highlight(room.id)}
        onMouseLeave={() => highlight(undefined)}
        onFocus={() => highlight(room.id)}
        onBlur={() => highlight(undefined)}
        onClick={() => select(room)}
      >
        <RoomArt roomId={room.id} />
        <span className="room-info">
          <span className="room-top">
            <strong>{room.name}</strong>
            <span>
              <Users size={14} />
              {room.capacity}
              <span className="sr-only"> seats</span>
            </span>
          </span>
          <span className="features">
            {free
              ? room.amenities.join(" · ")
              : room.next === undefined
                ? "No later openings"
                : `Next at ${timeLabel(room.next)}`}
          </span>
        </span>
        {free ? (
          <span className="book-action">Book</span>
        ) : (
          <>
            <span className="sr-only">Check booked room</span>
            <ArrowRight className="muted" size={18} />
          </>
        )}
      </button>
    );
  }

  return (
    <section className="finder" id="find">
      <div className="section-heading">
        <h1>Find a room</h1>
        <p className="time-zone">
          <Clock3 size={16} />
          India Standard Time
        </p>
      </div>
      <div className="filters">
        <SearchFields search={search} clock={clock} onChange={onSearch} />
        <button
          className={`filter-trigger ${required.length ? "applied" : ""}`}
          type="button"
          onClick={() => setFilterOpen(true)}
        >
          <SlidersHorizontal size={18} /> Amenities{" "}
          {required.length > 0 && <span>{required.length}</span>}
        </button>
      </div>
      {filterOpen && (
        <AmenitiesFilter
          selected={required}
          onApply={(items) => {
            onChange({ ...filters, required: items });
            setFilterOpen(false);
          }}
        />
      )}
      {!data ? (
        <LoadState error={error} onRetry={refresh} />
      ) : !valid ? (
        <div className="empty">
          <p>This time has passed.</p>
          <button className="text-button" type="button" onClick={reset}>
            Find the next slot
          </button>
        </div>
      ) : (
        <>
          <div className="view-switch">
            <button
              type="button"
              aria-pressed={!showMap}
              onClick={() => onChange({ ...filters, showMap: false })}
            >
              <List size={17} />
              List
            </button>
            <button
              type="button"
              aria-pressed={showMap}
              onClick={() => onChange({ ...filters, showMap: true })}
            >
              <MapIcon size={17} />
              Map
            </button>
          </div>
          <div className={`workspace ${showMap ? "map-view" : "list-view"}`}>
            <section className="room-list" aria-label="Room results">
              <header>
                <h2 aria-live="polite">
                  {available.length} {available.length === 1 ? "room" : "rooms"} available
                </h2>
                <span className="period">{timeRange(search)}</span>
              </header>
              {available.length === 0 && (
                <div className="no-results">
                  <SearchX size={30} />
                  <p>
                    {allBusy
                      ? "All matching rooms are booked for this time."
                      : "No room matches your group size and equipment."}
                  </p>
                  {next !== undefined ? (
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => onSearch({ ...search, start: next })}
                    >
                      Try {timeLabel(next)} <ArrowRight size={15} />
                    </button>
                  ) : (
                    <button className="text-button" type="button" onClick={reset}>
                      Reset filters
                    </button>
                  )}
                </div>
              )}
              {available.map(renderRoom)}
              {booked.length > 0 && (
                <div className="booked-list">
                  {!allBusy && (
                    <button
                      className="booked-toggle"
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setShowBooked(!expanded)}
                    >
                      {expanded ? "Hide" : "Show"} {booked.length} booked{" "}
                      {booked.length === 1 ? "room" : "rooms"} <ChevronDown size={16} />
                    </button>
                  )}
                  {expanded && booked.map(renderRoom)}
                </div>
              )}
            </section>
            <FloorPlan
              results={results}
              highlighted={highlighted}
              highlight={highlight}
              select={select}
            />
          </div>
        </>
      )}
    </section>
  );
}
