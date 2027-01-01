# Next.js migration plan

Written 31 December 2026 against version 0.6.0. File names below refer to that version, kept at the tag `v0.6.0-static`.

## Status

| Phase | State |
|---|---|
| 0. Baseline and bug fixes | Done |
| 1. Refactor in place | Folded into the port, instead of being done first on the old code |
| 2. Next.js shell | Done |
| 3. Screens | Done. Text, position, size and style matched the old site on 10 screens, on desktop, phone and desktop dark mode |
| 4. Map, forms and motion | Done; old files deleted |
| 5. Online lookup | Done |
| 5. Shared database, sign-in, live updates | Done with Supabase: one shared login, invite links and live updates, checked on the real project |

Decisions taken: the claude.ai version is frozen at the tag, trips are saved in the browser until
someone shares them through Supabase with an invite link, and the site is hosted on Vercel.

The cost: on a simulated slow phone (processor slowed 4 times, local server, median of 4 runs) the first screen takes about
2.6 s to appear, up from 1.8 s. Moving between tabs takes about as long as before.

Left behind with the claude.ai version: the shared trip, lookups by Claude and the check on its answers (`vet`), and
restoring a half-filled form after a reload.

## Summary

The app is about 2,000 dense lines of plain JavaScript, with no build step and no import cycles. The domain logic is
already separate from the page and is tested, so it can move almost unchanged. The work is in five files that mix
markup, events and state: `app.js`, `forms.js`, `views.js`, `map.js` and `sheet.js`.

Port in small steps, keep Leaflet and the stylesheet as they are, and render the planner only in the browser at first.
Do not redesign or change behaviour during the port.

Next.js by itself adds little here. The gain comes from what it makes possible: a shared trip outside claude.ai,
server-side lookups with a private key, and links to a trip. If none of those are wanted, refactoring the current app
is cheaper.

## Decisions needed first

| # | Decision | Recommendation | Why it matters |
|---|---|---|---|
| 1 | Does the claude.ai version live on? | Freeze it at a git tag | Its shared database, downloads, web lookup and draft-saving all come from `window.claude`, which a hosted Next.js site does not have |
| 2 | How do groups share a trip? | Ship browser-only storage first, then add a database with sign-in | Outside claude.ai, a trip is saved only in one person's browser |
| 3 | Where is it hosted? | A host that runs Node | A static export rules out server routes, so no private keys |

Phases 0 to 4 do not depend on decision 2. Phase 5 does.

## What moves, and how hard it is

"Server-safe" means the file loads in Node without a browser. This was tested by importing each one.

| File | Server-safe | Becomes | Effort |
|---|---|---|---|
| `logic.js`, `stays.js`, `locate.js`, `region.js`, `sample.js` | Yes | `lib/`, typed; split `logic.js` by topic | Low |
| `geo.js` | Loads, but needs a global `topojson` and relative `fetch` paths | `lib/geo.ts`, importing `topojson-client` and fetching `/data/...` | Low |
| `store.js` | Yes | `lib/store/`: one interface, one file per backend | Low |
| `icons.js`, `art.js` | Yes | React components | Low |
| `lookup.js` | No | Offline estimate in `lib/`; online lookup in a server route | Medium |
| `state.js` | Loads, but holds one global mutable object | Store hook plus pure selectors | Medium |
| `views.js` | Yes | One component per tab | Medium |
| `map.js` | No | Same Leaflet code inside one client component | Medium |
| `motion.js`, `sheet.js` | No | Hooks; React replaces `morph` | Medium |
| `forms.js` | No | One component per dialog, plus a place field | High |
| `app.js` | No | Split up: actions, handlers, hooks | High |
| `css/styles.css` | n/a | `app/globals.css`, unchanged | Low |

## Target layout

```
app/          layout.tsx (fonts, metadata), page.tsx, globals.css, api/lookup/route.ts
components/   Planner.tsx (client root), Nav, Sheet, Toast, icons, art
  tabs/       Plan, Calendar, Stays, Budget, Group
  forms/      Dialog, TripForm, StopForm, ExpenseForm, PlaceField, ...
  map/        TripMap, MiniMap, baseMap.ts
lib/          dates, money, clean, ics, geo, locate, stays, region, types
  store/      types.ts, local.ts, later remote.ts
hooks/        useTrip, useUi, useFlip, useSheetDrag, useCalendarDrag
public/data/  the four JSON files
test/
```

## What will break if copied directly

1. **Browser globals at load time.** `app`, `forms`, `lookup`, `map`, `motion` and `sheet` fail on a server. Load
   `Planner` with `dynamic(..., { ssr: false })` from a client component. This also avoids items 2 and 3.
2. **Dates and time of day.** The countdown, "today" and the sky drawing use the visitor's clock. Server HTML would
   not match.
3. **Drawing ids.** `art.js:45` numbers gradients with a global counter. Use `useId`.
4. **State changes during drawing.** `stayQuery()` (`state.js:31`) fills in `ui.stay` while the page renders, and
   `render()` corrects `ui.day` and `ui.sel`. React needs these as pure selectors.
5. **One global state object** (`state.js:4`). On a server it would be shared between visitors. Keep it out of server code.
6. **`morph` and React cannot both own the same nodes.** Move a whole tab at a time.
7. **Leaflet reads `window` on import**, and React runs effects twice in development. Create the map in an effect and
   call the existing `destroy()` on cleanup. Keep the custom `Sea` and `Bow` classes; `react-leaflet` would not
   replace them. `tripMap` also needs its delayed route drawing cancelled on cleanup.
8. **Relative data paths** (`geo.js:5`) fail on any nested URL.
9. **Page state on `<body>`.** The stylesheet depends on `data-mode` and `data-tab`. Set them from `Planner`.
10. **Event order.** The sheet and calendar drags swallow the click that follows a drag. Port each with its own hook
    and test it by touch.

## Bugs found

All three were reproduced, then fixed before the port, each with a test.

| Bug | Where | Effect |
|---|---|---|
| Exact prices are rounded to the nearest ₱50 | `stays.js:101`, used in `views.js:101` and `106`, `forms.js:60`, `app.js:186` | A place entered at ₱1,234 is totalled and added to the plan at ₱1,250 a night; ₱20 becomes ₱0 |
| Removing a person leaves their votes | `app.js:211` | A place can show "2 of 1 like it" |
| A failed save in the browser counts as success | `store.js:60` | When storage is full or blocked, the form closes as if it saved, and the message wrongly mentions the shared trip |

Worth improving during the port:

- **Slow typing in place fields.** Text that matches nothing by name triggers an estimate. Those pointing offshore
  took 75 to 150 ms per keystroke on this computer, and a phone will be slower. `ashore` (`lookup.js:22`) can call
  `barangayAt` (`geo.js:40`) up to about 100 times, and each call scans all 2,312 barangays. Store each one's bounding
  box and skip those that cannot match.
- **Votes can be lost.** A vote rewrites the whole place (`app.js:231`), so two people voting at once can undo each
  other. In a database, store one row per vote.
- **Multi-step writes can stop halfway.** Moving a trip's dates (`app.js:128`) and restoring a backup (`store.js:42`)
  save items one by one. Use a transaction.
- **Duplicates.** `isBohol` exists in `stays.js` and `locate.js`; accent-stripping exists in `geo.js` and `locate.js`.

## Phases

Each phase ends with a working app and passing tests.

**0. Baseline.** Commit the current code (the repository has no commits yet) and tag it. Fix the three bugs.
*Done when:* tagged, and all tests pass.

**1. Refactor in place, still without Next.js.** Make `stayQuery` pure. Pass state into the helpers in `state.js`
instead of reading the global. Move the `window.claude` checks from `app`, `lookup`, `map` and `store` into one
platform file. Split `submit()` into one function per form. Remove the duplicates and speed up `barangayAt`.
*Done when:* the current site behaves the same.

**2. Next.js shell.** App Router and TypeScript, letting `create-next-app` choose compatible versions. Move `lib/`,
data, styles and tests. Load both fonts through `next/font`, keeping the `--serif` and `--sans` names.
*Done when:* all tests pass against the TypeScript files and an empty planner builds.

**3. Screens, one at a time.** Store and navigation, then Group, Budget, Plan, Calendar, Stays, then the first
screen. Group and Budget go first because they do not need the map.
*Done when:* each tab matches the old one side by side, on a phone and a wide screen, in light and dark.

**4. Map, forms and motion.** Map component, then `PlaceField` and its small map, then the dialogs, then dragging and
animations.
*Done when:* the checklist below passes and the old files are deleted.

**5. Server features.** Online lookup through `app/api/lookup`, with input limits and rate limiting. Then the shared
database: sign-in, trip membership, access rules and live updates.
*Done when:* two people on different devices can edit one trip, and an outsider cannot open it.

## Keep these the same

- **Backup format.** `{ app, version: 1, trip, people, stops, expenses, stays, spots }`. Download and restore is how
  people move an existing trip across, because a new address cannot read the old one's browser storage.
- **`clean.*` on everything loaded**, and on the server too once there is one.
- **Dates as local `YYYY-MM-DD` text**, never through UTC. Money is summed in centavos.
- **The adapter contract** at the top of `store.js`: `put`, `del`, `setTrip`, `replaceAll`, `onChange`.
- **Attribution** for OpenStreetMap, NAMRIA/PSA, GeoNames and Lucide.

## Tests

There are 46 tests. 34 already existed; 12 were added with this plan, for storage (`test/store.test.js`) and map data
(`test/geo.test.js`). Nothing covers the screens, forms, map or dragging, so check these by hand after phases 3 and 4,
or automate them with Playwright:

- [ ] Create a trip, reload, and it is still there
- [ ] Add, edit, delete and undo an activity, expense, person, place and location
- [ ] Drag an activity to another day and time, by mouse and by touch
- [ ] Swipe between days; drag the panel to all three heights
- [ ] Describe a place, get an estimated pin, then correct it by tapping
- [ ] Search stays, save, vote, and add one to the plan
- [ ] Log expenses, settle up, undo
- [ ] Download a backup, delete the trip, restore it; export the calendar file
- [ ] Keyboard only, dark mode, and reduced motion
