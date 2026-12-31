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

Host it anywhere that runs Node. A static export would lose the online place lookup. The build downloads two fonts from
Google and then serves them itself.

## What it does

- **Plan**: one colour per day across the day strip, list and map; tap an activity to fly to it, mark it booked, open it in Google Maps or log a payment
- **Calendar**: hours for every day side by side, with drag to move an activity to another time or day, plus a month view
- **Stays**: search any beach, building or barangay; see the usual nightly price there, known condos and
  apartments nearby with estimates, live Airbnb and Booking.com searches with your dates filled in, places the
  group found themselves (spot and price estimated when unknown), and votes
- **Our places**: add somewhere that is on no map (a relative's house, a small resort) by describing it. The pin and a
  circle showing how sure it is follow your words as you type; look it up online, or tap the map to correct it
- **Budget**: spent, planned and left; where the money goes; who paid what
- **Group**: who owes whom, the fewest payments to settle up, and a Paid button to record them
- **Export**: `.ics` for calendar apps, `.json` for backup and restore

Phones get a bottom sheet you can drag to three heights; wider screens dock it beside the map. All motion
turns off when the system asks for reduced motion.

## Layout

| Path | Holds |
|---|---|
| `app/` | Page shell, stylesheet, and the lookup route in `api/lookup` |
| `components/` | `Planner.tsx` is the root; `tabs/`, `forms/` and `map/` hold the screens, dialogs and Leaflet map |
| `hooks/` | Dragging: the phone panel and calendar activities |
| `lib/planner.ts`, `lib/actions.ts` | What is on screen, and everything a person can do |
| `lib/selectors.ts` | Answers worked out from the trip; no changes made |
| `lib/store/` | Where the trip is saved |
| `lib/dates.ts`, `plan.ts`, `money.ts`, `ics.ts`, `clean.ts` | Dates, clashes, budget and settling up, calendar files, input cleaning |
| `lib/stays.ts`, `stays-data.ts` | Buildings, area prices and the estimator |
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

The trip is saved **only in each person's browser**. A backup file moves it to another device. To share one trip, add a
store with the members in `lib/store/types.ts`, plus sign-in and access rules.

The version that shares trips on claude.ai is kept at the git tag `v0.6.0-static`.

## Map

OpenStreetMap streets appear from zoom level 12; follow their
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

## Stay prices

Airbnb and Booking.com have no open listing API, so nothing in the Stays tab is live. `lib/stays-data.ts` holds:

- 39 buildings that public pages showed for short stays, each with the price seen and its source
- typical prices for 22 areas, from AirROI and Airbtics
- a scale for unit sizes, from AirROI's Cebu City averages

All were read in December 2026. Update the numbers and `CHECKED` together. Building pins mark the street or
barangay, checked against PSA boundaries, not the exact door. Cards use drawings, never photos.

## Data credits

- Philippine boundaries: NAMRIA and PSA, through OCHA COD-AB (CC BY-IGO), simplified from
  [faeldon/philippines-json-maps](https://github.com/faeldon/philippines-json-maps) (MIT)
- Town positions: [GeoNames](https://www.geonames.org) (CC BY), through `all-the-cities`; barangay names: PSA
- Icons: [Lucide](https://lucide.dev) (ISC)
