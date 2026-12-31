# Group trip planner

One page for planning a group trip in Region 7 (Cebu and Bohol): calendar, activities, budget, map and
places to stay. Plain HTML, CSS and JavaScript modules, with no build step.

## Run

```bash
npm start      # serves the folder; opening index.html from disk will not work
npm test       # logic tests, Node 20+
```

For GitHub Pages, serve the repository root.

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
| `js/logic.js` | Dates, clashes, budget, settling up, `.ics`, input cleaning. No DOM. |
| `js/store.js` | Storage adapters |
| `js/state.js` | Shared state and formatting helpers |
| `js/views.js` | HTML for each tab |
| `js/forms.js` | Dialog forms and place search |
| `js/stays.js` | Buildings, area prices and the estimator. No DOM. |
| `js/region.js` | The region, its landmarks and where the map opens |
| `js/geo.js` | Map data: place search, region checks, barangay names and sizes. No DOM. |
| `js/locate.js` | Reads a description into a spot and a radius; checks looked-up answers. No DOM. |
| `js/lookup.js` | Online lookups: Claude on claude.ai, Photon elsewhere |
| `js/map.js` | Leaflet map: coast, routes, pins, price tags, stickers |
| `js/art.js` | Original drawings: stickers, banner, homes |
| `js/motion.js` | DOM updates that keep nodes, list motion, counting numbers |
| `js/sheet.js` | Draggable panel |
| `js/app.js` | Events, saving, calendar dragging |
| `js/icons.js`, `js/sample.js` | Icons, sample trip |
| `data/` | Light coastline, 101 towns and 2,312 barangays, with boundaries |
| `vendor/` | Leaflet 1.9.4, topojson-client 3.1.0, Lucide licence |

## Look

An engraved sea chart beside a quiet hotel page: pearl, celadon, wine and brass; Ibarra Real Nova for headings and
Ysabeau Office for text; hairlines instead of boxes; one repeating shape, the arched window. Colours, type and
page widths are the tokens at the top of `css/styles.css`. Dark mode is the same idea on bottle green.

## Sharing between people

On claude.ai the trip is saved in the artifact's shared database. Hosted anywhere else, it is saved
**only in each person's browser**. To share it there, add an adapter in `js/store.js` (Supabase or
Firebase, for example) with the same members described at the top of that file, plus sign-in and
access rules.

## Map

Outside claude.ai, OpenStreetMap streets appear from zoom level 12; follow their
[tile usage policy](https://operations.osmfoundation.org/policies/tiles/). On claude.ai outside map
tiles are blocked, so only the shapes in `data/` draw. Distances are straight lines, and the curved
routes show the order of stops, not the road taken.

The planner covers Cebu and Bohol only: search lists their places, and pins must be on their land or within
about 12 km of it. To cover more, rebuild `data/` for the new provinces, then edit `js/region.js`.

## Estimating a location

Any place field accepts a description. Three steps, each optional:

1. **The words** (`js/locate.js`, offline). Finds known landmarks, buildings, towns and barangays in the text and reads
   the words around them: "10 min walk from", "2 km north of", "between A and B", "beside", *tapad sa*, *malapit sa*.
   Each clue is a circle; circles that agree are combined. Walking counts as 75 m a minute and riding as 400 m, in a
   straight line.
2. **Online** (`js/lookup.js`), only when someone taps "Look it up online".
   - On claude.ai the page asks Claude, with web search, through the artifact's `sample` capability. Outside sites
     cannot be called from there. It uses the plan of whoever taps it, and asks them first.
   - Anywhere else it calls [Photon](https://github.com/komoot/photon), a free OpenStreetMap geocoder. The public server
     is for light use with no promise of being up, so for more traffic run your own and change `GEOCODER`. To use Google
     Places or Mapbox, replace the `osm` function and keep the key on a server.
3. **A tap on the map**, which always wins.

Claude can get coordinates wrong even when the address is right, so `vet` compares each answer with the PSA boundary of the
barangay it names and falls back to the middle of that barangay when they disagree. Answers with no source get a wider
circle. `km` on a saved place is the radius of doubt; 0 means a person placed the pin.

## Stay prices

Airbnb and Booking.com have no open listing API, so nothing in the Stays tab is live. `js/stays.js` holds:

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
