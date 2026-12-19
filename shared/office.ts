export const amenities = ["Display", "Video calls", "Whiteboard"] as const;
export type Amenity = (typeof amenities)[number];

export interface Room {
  id: string;
  name: string;
  capacity: number;
  amenities: Amenity[];
}

// The room IDs also identify the six shapes on the floor plan.
export const rooms: Room[] = [
  { id: "cedar", name: "Cedar", capacity: 4, amenities: ["Display", "Whiteboard"] },
  { id: "birch", name: "Birch", capacity: 6, amenities: ["Display", "Video calls"] },
  { id: "maple", name: "Maple", capacity: 10, amenities: ["Display", "Video calls", "Whiteboard"] },
  { id: "fern", name: "Fern", capacity: 2, amenities: ["Video calls"] },
  { id: "willow", name: "Willow", capacity: 4, amenities: ["Whiteboard", "Video calls"] },
  { id: "aspen", name: "Aspen", capacity: 8, amenities: ["Display", "Video calls", "Whiteboard"] },
];
export const maxPeople = Math.max(...rooms.map((room) => room.capacity));
export const titleLimit = 80;

export interface Search {
  date: string;
  start: number;
  duration: number;
  people: number;
}

export interface BookingInput extends Search {
  roomId: string;
  title: string;
}

export interface Booking extends BookingInput {
  id: string;
  revision: number;
}

// The public schedule contains no titles, attendee counts or owner tokens.
export interface BusyTime {
  roomId: string;
  start: number;
  duration: number;
  ownId?: string;
}

export interface Schedule {
  date: string;
  busy: BusyTime[];
  now: string;
}
