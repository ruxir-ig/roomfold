# Roomfold

[![Checks](https://github.com/ruxir-ig/roomfold/actions/workflows/checks.yml/badge.svg)](https://github.com/ruxir-ig/roomfold/actions/workflows/checks.yml) [![Architecture diagram](https://gitdiagram.com/diagram-badge.svg)](https://gitdiagram.com/ruxir-ig/roomfold?utm_source=readme&utm_medium=badge)

Find and reserve a meeting room on a shared office floor. Roomfold checks whether the room fits the group **for the entire meeting**. If two people choose overlapping times in the same room, MongoDB accepts one reservation and the other person can move their draft to the next opening.

[Watch the 34-second demo](https://github.com/ruxir-ig/roomfold/raw/refs/heads/main/docs/roomfold-demo.mp4) · [Mobile map](docs/images/mobile.png) · [Next opening](docs/images/next-opening.png) · [My bookings](docs/images/bookings.png)

![Roomfold shows four available rooms and two booked rooms on the Pune office floor plan.](docs/images/finder.png)

## Run with Docker

Use Docker with the Compose plugin. No database account or API key is required.

```sh
git clone https://github.com/ruxir-ig/roomfold.git --depth=1
cd roomfold
docker compose up --build --wait
```

Open [Roomfold](http://localhost:4080) or check [API health](http://localhost:4080/api/health). Compose starts the app on port 4080 and MongoDB on port 27018. Both host ports bind to loopback.

An empty database starts with two sample reservations. They use the first suggested meeting time and expire from the upcoming view as time passes. The screenshots and video use a fixed sample day.

Run `docker compose stop` to stop the services. The named volume keeps your data.

## Try the workflow

1. Choose a date, start time, duration and group size. Filter for a display, video calls or a whiteboard.
2. Pick a room from the list or the map. A lock marks a booked room. Select it to check the next opening that fits.
3. Enter a title and select **Confirm booking**. Reload the page and open **My bookings**.
4. Change the room or time with **Edit**. Use **Cancel** and confirm to free the slot.

To try a race, open the same free slot in a regular window and a private window. Keep both forms open and submit one first. The second browser either sees the refreshed schedule or receives a conflict when it submits. Only the winning browser can see the saved title or edit the meeting.

## Architecture

[![Architecture diagram of ruxir-ig/roomfold](https://gitdiagram.com/ruxir-ig/roomfold/diagram.png)](https://gitdiagram.com/ruxir-ig/roomfold?utm_source=readme&utm_medium=picture)

## How it works

The React client and Express API share TypeScript definitions for the rooms and the office clock. Vite builds the client. Node.js runs the API and serves the production files from the same origin. The API validates JSON with Zod and stores bookings through the MongoDB Node.js driver.

| Location         | Responsibility                                                          |
| ---------------- | ----------------------------------------------------------------------- |
| [client](client) | Room filters, interactive SVG floor plan, forms and browser requests    |
| [shared](shared) | Room capacities, amenities, 30-minute slots and date calculations       |
| [server](server) | Session cookies, validation, HTTP responses and atomic database writes  |
| [tests](tests)   | Schedule rules, real MongoDB integration tests and Playwright workflows |

A one-hour meeting at 10 AM occupies the slots starting at 10 and 10:30. A unique index covers the date, room and each active slot. A meeting at 11 can follow immediately. An overlapping write fails without releasing the original reservation.

Read the [design decisions](docs/architecture.md) and [API reference](docs/api.md).

## Develop locally

Use Node.js 24.12 or newer, npm, and MongoDB 8. Run the commands from the repository root. If the full Compose app is running, stop the app container first with `docker compose stop app`.

```sh
docker compose up -d --wait mongo
npm ci --ignore-scripts
npm run dev
```

Open [localhost:4080](http://localhost:4080). The API and Vite share one port. For the production build, stop the development process, run `npm run build` and then `npm start`.

The defaults work without an environment file. To use another database, copy [.env.example](.env.example) to `.env` and set `MONGODB_URI` with a database name. Set `DEMO_DATA=false` before the first start for an empty calendar. Compose uses its own connection to the `mongo` service.

## Test

With MongoDB running and npm dependencies installed, run the same checks as [CI](.github/workflows/checks.yml).

```sh
npx playwright install --with-deps --only-shell chromium firefox
npm run check
npm run test:e2e -- --browser=firefox
```

On a machine that already has browser system libraries, omit `--with-deps`. The browser tests use the built client on port 4179. Each suite creates and removes its own randomly named test database. To change the test server, export `TEST_MONGODB_URI` in your shell.

| Command                                 | Coverage                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| `npm run test:unit`                     | Scheduling rules without MongoDB                                                |
| `npm test`                              | Six scheduling tests and seven HTTP tests with MongoDB                          |
| `npm run check`                         | Biome, TypeScript, production build, the Node tests and nine Chromium scenarios |
| `npm run test:e2e -- --browser=firefox` | The same nine scenarios in Firefox                                              |

## AI development experience

Code0 suggested the design and implementation changes below and ran the development checks. My own verification was a review of the code and tests, plus confirming with my agent that the local suite and CI were green. The [Code0 evaluation note](docs/code0-review.pdf) records the hands-on checks on Roomfold.

| Task                      | Code0 suggested or ran                                                                          | What I verified                                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Model availability        | Defined half-open time intervals and the slot representation; added the schedule tests.         | Reviewed [the schedule rules](shared/schedule.ts) and [their tests](tests/schedule.test.ts).                                           |
| Prevent double bookings   | Implemented the unique MongoDB index and conflict response; ran the 12-request API test.        | Reviewed [the slot index](server/bookings.ts) and [the API test](tests/api.test.ts), then confirmed the local suite and CI were green. |
| Protect edits             | Added browser ownership and revision checks; exercised a stale edit.                            | Reviewed the revision check in [the API](server/app.ts) and the matching API test, then confirmed the suite stayed green.              |
| Recover from a conflict   | Connected the next-opening action to the booking form; ran the Playwright scenario.             | Reviewed [the form](client/BookingDialog.tsx) and [the browser test](tests/browser/booking.spec.ts), then confirmed CI was green.      |
| Debug development startup | Traced repeated Node restarts to temporary Vite configuration files; changed the config loader. | Reviewed [the native config loader](server/main.ts) and confirmed the local check and CI passed.                                       |

## Scope and limitations

- The demo models six rooms on one Pune office floor. Hours are 8 AM to 8 PM IST every day. Meetings last 30 to 120 minutes in half-hour steps. The booking window covers today and the next 29 days.
- A browser cookie controls access for up to 90 days. A different device or cleared cookie loses access. Anyone using the same browser profile shares access.
- Only upcoming bookings can be changed. Cancellation releases the slots but retains the document. There is no automatic purge.
- The finder refreshes every 30 seconds while visible and when the window regains focus. A database constraint decides conflicting writes between refreshes.
- This is a local demo. A shared deployment needs staff sign-in, database access controls, HTTPS, abuse limits and a data retention policy.

The floor plan and room illustrations are SVG components. [Instrument Sans](public/fonts/OFL.txt) is bundled under the SIL Open Font License. Interface icons come from [Lucide](https://lucide.dev/license).
