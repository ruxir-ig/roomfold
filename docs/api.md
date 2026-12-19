# Roomfold API

The web app and API share the same origin. All endpoints below use the `/api` prefix. JSON responses carry `Cache-Control: no-store`.

## Routes

| Method and path | Success | Behavior |
| --- | --- | --- |
| `GET /health` | 200 | Pings MongoDB and returns `{"ok":true}`. |
| `GET /availability?date=YYYY-MM-DD` | 200 | Returns `date`, the server instant `now` and an array of `busy` intervals. Without a date, the server chooses a day with time for a one-hour meeting. |
| `GET /bookings` | 200 | Lists the current browser's upcoming bookings in time order, plus `now`. |
| `POST /bookings` | 201 | Creates an active booking at revision 1. |
| `PUT /bookings/:id` | 200 | Replaces the six editable fields and returns the new revision. |
| `DELETE /bookings/:id` | 204 | Cancels the booking and releases its slots. The response has no body. |

Read availability or bookings first. Retain the returned `roomfold` cookie for subsequent requests. A missing cookie on a write returns 401. Send `Content-Type: application/json` for POST and PUT. The body limit is 4 KB.

## Create or replace a booking

The example represents a one-hour meeting at 10:30 AM IST. Replace the date with a day in the current booking window.

```json
{
  "title": "Design review",
  "roomId": "birch",
  "date": "2026-12-22",
  "start": 630,
  "duration": 60,
  "people": 6
}
```

| Field | Rule |
| --- | --- |
| `title` | One line, 1 to 80 characters after trimming. |
| `roomId` | An ID from the [room catalog](../shared/office.ts). |
| `date` | A real office date between today and 29 days ahead, inclusive. |
| `start` | Whole minutes after midnight IST on a half-hour boundary. The slot must still be bookable. |
| `duration` | 30, 60, 90 or 120 minutes. The entire interval must fit between 8 AM and 8 PM. |
| `people` | An integer from 1 to the room's capacity. |

The response includes those fields, a string `id` and a numeric `revision`. POST and PUT also return the quoted revision as an `ETag`. Send that value with PUT and DELETE, for example `If-Match: "1"`. Exclude `id` and `revision` from the request body. The server rejects extra fields.

## Errors

Every API error has a `code` and a human-readable `message`.

| Status | Meaning and recovery |
| --- | --- |
| 400 | Check the JSON, date, title, room, capacity, slot or revision format. |
| 401 | Enable cookies and read the schedule before submitting. |
| 404 | The route or booking is unavailable to this browser. |
| 409 | `ROOM_BUSY` means a slot conflicts. Refresh availability and choose a new time. `STARTED` means the original meeting already began. |
| 412 | `STALE` means another tab changed the booking. Reload it before editing. |
| 413 or 415 | Reduce the payload size or set the JSON content type. |
| 428 | Supply the last known revision in `If-Match`. |
| 500 or 503 | The server encountered an error or MongoDB is unavailable. Check the booking list before retrying a write. |

The [API tests](../tests/api.test.ts) run requests against an Express listener and inspect the resulting MongoDB documents.
