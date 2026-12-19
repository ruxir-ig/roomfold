# How Roomfold reserves a room

The office has six fixed rooms. Each one can host at most one meeting at a time. A person may open two tabs or choose a room just as someone else books it. The design treats those as two different problems.

## Follow a request

```mermaid
sequenceDiagram
    participant UI as React
    participant API as Express
    participant DB as MongoDB
    UI->>API: GET /api/availability for one day
    API->>DB: Find active bookings for that date
    DB-->>API: Occupied times
    API-->>UI: Time blocks and server clock
    UI->>UI: Filter rooms by seats, equipment and time
    UI->>API: POST /api/bookings with a browser cookie
    API->>API: Validate the input and derive half-hour slots
    API->>DB: Insert one document
    alt All slots are free
        DB-->>API: Inserted ID
        API-->>UI: 201 with booking and revision
    else At least one slot is taken
        DB-->>API: Duplicate index key
        API-->>UI: 409 ROOM_BUSY
        UI->>UI: Keep the title and refresh the schedule
    end
```

[Finder](../client/Finder.tsx) calculates the room list and the map together. [BookingDialog](../client/BookingDialog.tsx) requests the selected day's schedule again. If the date changes, [the request hook](../client/api.ts) aborts the old request and hides results for a different date.

The room catalog lives in [shared/office.ts](../shared/office.ts). The same IDs identify the floor plan shapes, validation rules and booking records. The booking collection holds the changing data. Editing the floor plan requires a code change.

## Two people want the same time

Roomfold stores the date as `YYYY-MM-DD` in Pune and times as minutes after local midnight. The [office clock](../shared/schedule.ts) uses UTC+05:30. The browser's time zone does not change the office day.

The API allows only half-hour boundaries. A booking owns the start of each half hour it occupies. Its end is exclusive.

| Request in Cedar on the same day | Slots in minutes | Result |
| --- | --- | --- |
| 10 AM to 11 AM | 600, 630 | The first reservation succeeds. |
| 10:30 AM to noon | 630, 660, 690 | Slot 630 conflicts. The whole request fails. |
| 11 AM to noon | 660, 690 | Neither slot belongs to the first meeting. |

[The store](../server/bookings.ts) creates a unique index on `{ date: 1, roomId: 1, slots: 1 }` for documents where `active` is true. MongoDB indexes each value in the slots array. A reservation claims all its slots in one write. Two clients can read the same empty schedule, but only one can claim a given slot.

Rescheduling updates that same document. If a new slot conflicts, MongoDB rejects the update and the previous times stay reserved. Cancellation sets `active` to false, so the document leaves the unique index. This fits one MongoDB instance without a multi-document transaction.

This design depends on fixed increments. A meeting starting at 10:10 would break the correspondence between shared slots and overlapping times. The [validator](../server/validation.ts) rejects it before writing. The [schedule test](../tests/schedule.test.ts) checks all supported time pairs against slot intersection.

See MongoDB's documentation on [multikey indexes](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-multikey/) and [single-document atomicity](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/).

## Two tabs change one meeting

A booking starts at revision 1. An edit or cancellation sends the last revision the browser saw in `If-Match`. The update checks the ID, owner, revision, active flag and original start time together. It increments the revision on success.

If two tabs edit revision 1, the first successful edit advances it to 2. The second receives HTTP 412. The user can close the dialog and reopen the current version. A competing room reservation instead produces HTTP 409 and a choice of other times.

## What other visitors see

A read of the schedule or booking list issues a random `HttpOnly`, `SameSite=Strict` cookie for the API. The database stores a SHA-256 digest of the token. Anyone with the cookie can manage the corresponding bookings. The demo does not establish a person's identity.

The shared schedule returns room IDs, times and durations. For the current browser's own reservations, it adds `ownId`. This lets the edit form disregard the original reservation when previewing its replacement. Other browsers receive neither the ID nor the title.

[HTTP tests](../tests/api.test.ts) check response fields and database records. [Browser tests](../tests/browser) check the actual form, including a stale edit and a competing reservation.
