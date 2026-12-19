import {
  CalendarDays,
  ChevronDown,
  Clock3,
  type LucideIcon,
  RefreshCw,
  Timer,
  Users,
  X,
} from "lucide-react";
import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { maxPeople, type Search } from "../shared/office.ts";
import { addDays, bookingDays, type Clock, durations, startTimes } from "../shared/schedule.ts";
import { dateLabel, durationLabel, peopleLabel, timeLabel } from "./format.ts";

export function Dialog({
  title,
  children,
  onClose,
  locked = false,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  locked?: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const element = ref.current;
    element?.showModal();
    element?.querySelector("input")?.focus();
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      className={wide ? "wide" : ""}
      onCancel={(event) => {
        event.preventDefault();
        if (!locked) onClose();
      }}
    >
      <div className="dialog-head">
        <h2 id={heading}>{title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Close"
          onClick={onClose}
          disabled={locked}
        >
          <X size={21} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function LoadState({ error, onRetry }: { error?: string; onRetry: () => void }) {
  if (!error)
    return (
      <p role="status" className="load-state">
        Checking availability…
      </p>
    );
  return (
    <div className="load-state" role="alert">
      <p>{error}</p>
      <button type="button" className="secondary" onClick={onRetry}>
        <RefreshCw size={16} /> Try again
      </button>
    </div>
  );
}

function SelectField({
  label,
  icon: Icon,
  value,
  onChange,
  children,
}: {
  label: string;
  icon: LucideIcon;
  value: string | number;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="select-field">
      <Icon className="field-icon" size={20} />
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
      <ChevronDown className="field-chevron" size={17} />
    </label>
  );
}

export function SearchFields({
  search,
  clock,
  onChange,
}: {
  search: Search;
  clock: Clock;
  onChange: (next: Search) => void;
}) {
  const days = Array.from({ length: bookingDays }, (_, i) => addDays(clock.today, i));
  const times = startTimes(search.date, search.duration, clock);
  function update(changes: Partial<Search>) {
    const next = { ...search, ...changes };
    const starts = startTimes(next.date, next.duration, clock);
    if (!starts.includes(next.start)) {
      next.start = starts.find((time) => time > next.start) ?? starts.at(-1) ?? next.start;
    }
    onChange(next);
  }

  return (
    <>
      <SelectField
        label="Date"
        icon={CalendarDays}
        value={search.date}
        onChange={(date) => update({ date })}
      >
        {days.map((date) => (
          <option
            key={date}
            value={date}
            disabled={!startTimes(date, search.duration, clock).length}
          >
            {dateLabel(date, clock.today)}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Start time"
        icon={Clock3}
        value={search.start}
        onChange={(value) => update({ start: Number(value) })}
      >
        {!times.includes(search.start) && (
          <option value={search.start} disabled>
            Choose a time
          </option>
        )}
        {times.map((time) => (
          <option key={time} value={time}>
            {timeLabel(time)}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Duration"
        icon={Timer}
        value={search.duration}
        onChange={(value) => update({ duration: Number(value) })}
      >
        {durations.map((duration) => (
          <option
            key={duration}
            value={duration}
            disabled={!startTimes(search.date, duration, clock).length}
          >
            {durationLabel(duration)}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Group size"
        icon={Users}
        value={search.people}
        onChange={(value) => update({ people: Number(value) })}
      >
        {Array.from({ length: maxPeople }, (_, i) => i + 1).map((people) => (
          <option key={people} value={people}>
            {peopleLabel(people)}
          </option>
        ))}
      </SelectField>
    </>
  );
}
