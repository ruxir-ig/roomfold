import { Layers, Maximize2 } from "lucide-react";
import { useState } from "react";
import type { Room } from "../shared/office.ts";
import { Dialog } from "./controls.tsx";

export type RoomStatus = "available" | "booked" | "filtered";
export interface RoomResult extends Room {
  status: RoomStatus;
  next?: number;
}

interface PlanProps {
  results: RoomResult[];
  highlighted?: string;
  highlight: (id?: string) => void;
  select: (room: RoomResult) => void;
}

const areas: Record<string, { x: number; y: number; width: number; height: number }> = {
  cedar: { x: 36, y: 36, width: 226, height: 198 },
  birch: { x: 262, y: 36, width: 268, height: 198 },
  maple: { x: 530, y: 36, width: 354, height: 198 },
  fern: { x: 190, y: 318, width: 150, height: 190 },
  willow: { x: 340, y: 318, width: 226, height: 190 },
  aspen: { x: 566, y: 318, width: 318, height: 190 },
};

function Chair({ x, y, angle }: { x: number; y: number; angle: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} strokeWidth="1.7">
      <rect x="-13" y="-12" width="26" height="25" rx="6" />
      <path d="M-14 -5 V-9 Q-14 -15 -8 -15 H8 Q14 -15 14 -9 V-5" fill="none" strokeWidth="4.5" />
    </g>
  );
}

function Table({ seats }: { seats: number }) {
  const pairs = seats / 2 - 1;
  const round = seats <= 4;
  const width = round ? 70 : pairs * 52 + 8;
  const height = round ? 70 : 60;
  const edge = width / 2 + 13;
  const positions = Array.from({ length: pairs }, (_, i) => (i - (pairs - 1) / 2) * 49);
  return (
    <g className="table" strokeWidth="2">
      <Chair x={-edge} y={0} angle={-90} />
      <Chair x={edge} y={0} angle={90} />
      {positions.map((x) => (
        <g key={x}>
          <Chair x={x} y={-height / 2 - 12} angle={0} />
          <Chair x={x} y={height / 2 + 12} angle={180} />
        </g>
      ))}
      <rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx={round ? 35 : 16}
        fill="white"
      />
      {!round && (
        <rect
          className="cable-slot"
          x="-14"
          y="-3.5"
          width="28"
          height="7"
          rx="3.5"
          strokeWidth="1.5"
        />
      )}
    </g>
  );
}

function Plant({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="#579881" strokeWidth="1.2">
      <circle r="13" fill="white" />
      {[0, 72, 144, 216, 288].map((angle) => (
        <path
          key={angle}
          transform={`rotate(${angle})`}
          d="M0 1 Q-13 -10 -3 -19 Q8 -14 0 1Z"
          fill="#94d5ac"
        />
      ))}
      <circle r="4" fill="#4c9970" />
    </g>
  );
}

function Walls() {
  return (
    <g pointerEvents="none">
      <g className="walls" fill="none" strokeWidth="5" strokeLinejoin="round">
        <path d="M36 246 V36 H884 V508 H36 V306 M262 36 V234 M530 36 V234 M36 234 H199 M238 234 H283 M322 234 H551 M590 234 H884" />
        <path d="M36 318 H113 M155 318 H204 M243 318 H359 M398 318 H587 M626 318 H884 M190 318 V508 M340 318 V508 M566 318 V508" />
      </g>
      <g className="doors" strokeWidth="1.6" fill="none">
        <path d="M238 234 v-39 a39 39 0 0 0 -39 39 M283 234 v-39 a39 39 0 0 1 39 39 M551 234 v-39 a39 39 0 0 1 39 39" />
        <path d="M204 318 v39 a39 39 0 0 0 39 -39 M359 318 v39 a39 39 0 0 0 39 -39 M587 318 v39 a39 39 0 0 0 39 -39" />
        <path d="M36 246 h30 a30 30 0 0 1 -30 30 M36 306 h30 a30 30 0 0 0 -30 -30" />
      </g>
      <g className="windows" strokeWidth="1.7">
        {[84, 350, 632, 745].map((x) => (
          <rect key={x} x={x} y="32" width="95" height="8" rx="2" />
        ))}
        {[221, 402, 626, 733].map((x) => (
          <rect key={x} x={x} y="504" width="87" height="8" rx="2" />
        ))}
        {[83, 365].map((y) => (
          <rect key={y} x="880" y={y} width="8" height="81" rx="2" />
        ))}
      </g>
      <g className="fixtures" fill="none" strokeWidth="2">
        <path d="M58 383 h110 v100 h-110 z M113 383 v100" />
        {Array.from({ length: 9 }, (_, i) => 393 + 10 * i).map((y) => (
          <path key={y} d={`M58 ${y} h110`} />
        ))}
        <path d="M85 414 v80 h56 v-80 m-8 10 8 -10 8 10" strokeWidth="3" />
        <path d="M90 276 h23 m-9 -8 9 8 -9 8" strokeWidth="2.5" />
      </g>
      <g className="corridor-text" fontSize="16" textAnchor="middle">
        <text x="148" y="282">
          Entry
        </text>
        <text x="113" y="361">
          Stairs
        </text>
      </g>
      <g className="bench" strokeWidth="1.5">
        <rect x="377" y="245" width="146" height="33" rx="8" />
        <rect x="385" y="252" width="42" height="25" rx="5" />
        <rect x="429" y="252" width="42" height="25" rx="5" />
        <rect x="473" y="252" width="42" height="25" rx="5" />
        <rect x="814" y="249" width="44" height="52" rx="8" />
        <rect x="816" y="255" width="33" height="40" rx="6" />
        <circle cx="783" cy="275" r="17" fill="white" />
      </g>
      <Plant x={63} y={63} />
      <Plant x={501} y={64} />
      <Plant x={855} y={64} />
      <Plant x={347} y={263} />
      <Plant x={554} y={263} />
      <Plant x={539} y={481} />
      <Plant x={855} y={480} />
      <Plant x={62} y={345} />
    </g>
  );
}

function MapDrawing({ results, highlighted, highlight, select }: PlanProps) {
  return (
    <div className="drawing">
      <svg viewBox="0 0 920 544" aria-label="Meeting rooms on floor 3">
        <title>Choose a room on the Pune office floor plan</title>
        <rect className="footprint" x="36" y="36" width="848" height="472" fill="white" />
        {results.map((room) => {
          const { x, y, width, height } = areas[room.id];
          const status = room.status === "filtered" ? "outside filters" : room.status;
          return (
            <g
              key={room.id}
              transform={`translate(${x} ${y})`}
              className={`plan-room ${room.status} ${highlighted === room.id ? "highlighted" : ""}`}
            >
              <rect className="room-floor" width={width} height={height} />
              <g transform={`translate(${width / 2} ${height / 2 - 16})`}>
                <Table seats={room.capacity} />
              </g>
              {room.amenities.includes("Display") && (
                <rect
                  className="screen"
                  x={width - 10}
                  y={height / 2 - 48}
                  width={6}
                  height="62"
                  rx="3"
                />
              )}
              {room.status === "booked" && (
                <g
                  transform={`translate(${width / 2 - 9} ${height / 2 - 26})`}
                  stroke="currentColor"
                  strokeWidth="2.4"
                  fill="white"
                  className="lock-icon"
                >
                  <path d="M4 9V5a5 5 0 0 1 10 0v4" />
                  <rect x="1" y="8" width="16" height="13" rx="3" />
                  <path d="M9 12v5" />
                </g>
              )}
              <text className="room-name" textAnchor="middle" x={width / 2} y={height - 22}>
                {room.name}
              </text>
              <foreignObject width={width} height={height}>
                <button
                  disabled={room.status === "filtered"}
                  type="button"
                  className="map-hit"
                  aria-label={`${room.name}, ${room.capacity} seats, ${status}`}
                  onMouseEnter={() => highlight(room.id)}
                  onMouseLeave={() => highlight()}
                  onFocus={() => highlight(room.id)}
                  onBlur={() => highlight()}
                  onClick={() => select(room)}
                />
              </foreignObject>
            </g>
          );
        })}
        <Walls />
      </svg>
    </div>
  );
}

function Legend() {
  return (
    <div className="legend">
      <span>
        <i className="available" />
        Available
      </span>
      <span>
        <i className="booked" />
        Booked
      </span>
      <span>
        <i className="filtered" />
        Filtered out
      </span>
    </div>
  );
}

export function FloorPlan(props: PlanProps) {
  const [wide, setWide] = useState(false);
  return (
    <section className="floor-plan" aria-label="Floor plan">
      <header>
        <h2>
          <Layers size={20} /> Floor 3
        </h2>
        <Legend />
        <button
          className="icon-button"
          type="button"
          aria-label="Expand floor plan"
          onClick={() => setWide(true)}
        >
          <Maximize2 size={18} />
        </button>
      </header>
      <MapDrawing {...props} />
      {wide && (
        <Dialog title="Pune office · Floor 3" onClose={() => setWide(false)} wide>
          <Legend />
          <MapDrawing
            {...props}
            select={(room) => {
              setWide(false);
              props.select(room);
            }}
          />
        </Dialog>
      )}
    </section>
  );
}
