# Group trip planner

One page for planning a group trip in Region 7 (Cebu and Bohol): calendar, activities, budget, map and
places to stay. Built with Next.js, React and TypeScript.

## Run

Needs Node 22 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # then: npm start
npm test           # logic, storage and lookup tests
npm run test:e2e   # browser tests; build first, and have Chrome installed
npm run lint
npm run typecheck
```

The build downloads two fonts from Google and then serves them itself.

### Set up sharing (Supabase)

Without this, everything works but trips stay in each person's browser.

1. Create a project at [supabase.com](https://supabase.com). Singapore is the closest region to Cebu.
2. Under Authentication > Users, add **one** user for the whole group, with "Auto confirm" on. Use a long password: it is what
   keeps strangers out. Do this before the next step.
3. In the SQL editor, run the file in `supabase/migrations/` once. It lets in the accounts that exist at that moment, and no others.
4. Under Authentication, in the sign-in settings, turn off new sign-ups. Nobody else needs an account.
5. Copy `.env.example` to `.env.local` and fill in the project URL, the publishable key and that user's email. Never put the
   password or the secret key there.

### Deploy (Vercel)

Import the repository, add the same three variables under Environment Variables, and deploy. The variables are built into the
page, so deploy again after changing them. A static export would lose the online place lookup.

## What it does

- **Plan**: one colour per day across the day strip, list and map; tap an activity to fly to it, mark it booked, open it in Google Maps or log a payment
- **Calendar**: hours for every day side by side. Drag an activity to another time or day, pull its bottom edge to change
  how long it takes, or drop one without a time onto an hour. There is a month view too
- **Scheduling help**: the activity form offers the day's free time and warns about overlaps; the day plan lets you fill a gap
  with one tap and points out when there may be too little time to travel (a rough guess from the distance)
- **Stays**: where the group sleeps, with dates, nights, cost for each person and directions. A location you added that sounds
  like a place to stay shows up by itself; one tap puts it in the plan and the budget
- **Map**: opens on the trip's own place, down to the streets. Other landmarks stay hidden until you turn on
  "Show other landmarks", which each device remembers
- **Our places**: add somewhere that is on no map (a relative's house, a small resort) by describing it. The pin and a
  circle showing how sure it is follow your words as you type; look it up online, or tap the map to correct it
- **Budget**: spent, planned and left; where the money goes; who paid what
- **Group**: who owes whom, the fewest payments to settle up, and a Paid button to record them
- **Export**: `.ics` for calendar apps, `.json` for backup and restore

Phones get a bottom sheet you can drag to three heights; wider screens dock it beside the map,
where its edge can be dragged and each tab remembers its width. All motion
turns off when the system asks for reduced motion.

## Layout

| Path | Holds |
|---|---|
| `app/` | Page shell, stylesheet, and the lookup route in `api/lookup` |
| `components/` | `Planner.tsx` is the root; `tabs/`, `forms/` and `map/` hold the screens, dialogs and Leaflet map |
| `components/Edge.tsx` | The edge that resizes the panel on wide screens |
| `hooks/` | Dragging: the phone panel and calendar activities |
| `lib/planner.ts`, `lib/actions.ts` | What is on screen, and everything a person can do |
| `lib/selectors.ts` | Answers worked out from the trip; no changes made |
| `lib/session.ts` | Which trip is open: this browser's or a shared one, and invite links |
| `lib/store/` | Where the trip is saved: `local.ts` in the browser, `shared.ts` in the database through `supabase.ts` |
| `supabase/migrations/` | The shared database: tables, access rules and the functions that save |
| `lib/dates.ts`, `plan.ts`, `money.ts`, `ics.ts`, `clean.ts` | Dates, clashes, budget and settling up, calendar files, input cleaning |
| `lib/buildings.ts` | Condos and apartments recognised in descriptions |
| `lib/geo.ts`, `region.ts` | Map data, region checks, landmarks |
| `lib/locate.ts`, `estimate.ts` | Reads a description into a spot and a radius |
| `lib/lookup.ts`, `photon.ts` | Online lookup: the browser's half and the server's half |
| `public/data/` | Light coastline, 101 towns and 2,312 barangays, with boundaries |
| `test/`, `e2e/` | Unit tests and browser tests |

The planner runs only in the browser, because the trip is stored there and the map needs a window. The server sends a
placeholder and answers lookups.

## Look

An engraved sea chart beside a quiet hotel page: pearl, celadon, wine and brass; Ibarra Real Nova for headings and
Ysabeau Office for text; hairlines instead of boxes; one repeating shape, the arched window. Colours, type and
page widths are the tokens at the top of `app/globals.css`. Dark mode is the same idea on bottle green.

## Sharing between people

A trip starts in one person's browser. **Invite the group** moves it to the shared database and makes a link; everyone who
opens the link sees and edits the same trip, live. A backup file also moves a trip between devices.

- **One login for everybody.** Opening a link asks for the group password, once per device. Anyone with both can see and change
  everything. The link's secret sits after the `#`, so it is never sent to the web server.
- **What the login can do.** Create, open and change trips, through the functions in the migration. It cannot delete a shared
  trip; to do that, delete its row in the `trips` table in the Supabase dashboard. "Leave" only takes a trip off one device.
- **If the password gets out**, change it in the dashboard. Devices already signed in stay signed in until their sessions are
  removed too. Anyone signed in could also change it, so share it only with people you trust.
- **At the same time.** Only what someone changed is sent, and votes are saved one by one. If two people edit the same item,
  the last save wins.
- **No signal.** The last copy seen still opens. Changes need a connection, and say so when they did not save.
- **Limits**: 200 shared trips, and 2,000 items in each.

The version that shares trips on claude.ai is kept at the git tag `v0.6.0-static`.

## Map

OpenStreetMap streets appear from zoom level 12 and replace the drawn islands, which stay when there is no connection; follow their
[tile usage policy](https://operations.osmfoundation.org/policies/tiles/). Distances are straight lines, and the curved
routes show the order of stops, not the road taken.

The planner covers Cebu and Bohol only: search lists their places, and pins must be on their land or within
about 12 km of it. To cover more, rebuild `public/data/` for the new provinces, then edit `lib/region.ts`.

## Estimating a location

Any place field accepts a description. Three steps, each optional:

1. **The words** (`lib/locate.ts`, offline). Finds known landmarks, buildings, towns and barangays in the text and reads
   the words around them: "10 min walk from", "2 km north of", "between A and B", "beside", *tapad sa*, *malapit sa*.
   Each clue is a circle; circles that agree are combined. Walking counts as 75 m a minute and riding as 400 m, in a
   straight line.
2. **Online**, only when someone taps "Look it up online". The browser asks `/api/lookup`, which asks
   [Photon](https://github.com/komoot/photon), a free OpenStreetMap geocoder. The route accepts short text only, and allows
   10 lookups a minute per visitor and 60 in total. Those counts are per server process, and visitors are told apart by
   `x-forwarded-for`, so run it behind a proxy that sets that header. The public Photon server is for light use with no promise
   of being up: for more traffic run your own and set `GEOCODER_URL`.
3. **A tap on the map**, which always wins.

`km` on a saved place is the radius of doubt; 0 means a person placed the pin.

## Data credits

- Philippine boundaries: NAMRIA and PSA, through OCHA COD-AB (CC BY-IGO), simplified from
  [faeldon/philippines-json-maps](https://github.com/faeldon/philippines-json-maps) (MIT)
- Town positions: [GeoNames](https://www.geonames.org) (CC BY), through `all-the-cities`; barangay names: PSA
- Icons: [Lucide](https://lucide.dev) (ISC)
