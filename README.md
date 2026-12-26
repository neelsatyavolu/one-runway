# Hold Short

A tower-control game that runs in the browser. Take San Diego's only runway, with a plane every ninety seconds or so, San Francisco's four, which cross, or the north side of Atlanta, the busiest airport in the world. Aircraft performance is real.

![The tower's view](docs/tower.jpg)

![Terminal 2](docs/terminal.jpg)

![Terminal 1 at night](docs/night.jpg)

- Tell arrivals to speed up, slow down, extend, make S-turns, land or go around, then pick their exit and the way to the gate.
- Arrivals fly the published FAA routes, chosen by the city they come from: from the north, over the ocean, from the east or up the coast.
- Departures push back and ask to taxi. Hover over a route to see it on the airport. Line them up, clear them, or make it immediate.
- Planes stop for each other on the taxiways by themselves. The runway is yours: 6,000 ft between planes, more behind a heavy jet, and most behind an A380.
- Drag to move. In the Tower view you stand in the cab: drag to look around, scroll or pinch to zoom, as with binoculars. Right-drag, or slide two fingers, to turn and tilt. Scroll or pinch to zoom, from the whole airport down to a single gate. O shows the whole airport. Click a plane and its options open beside it; the camera stays put. Follow, or clicking its row in the list, flies along with it, and Stop following, or clicking away, takes you back to the view you had.
- Two minimaps: Approach shows each arrival's way in, Airport shows every taxi path. Click a plane to choose it, or the ground to go there. B folds them.
- In an open shift the weather goes through a day of its own (`src/sim/weather.ts`): fog that burns off, rain that wets the runway, a wind that turns the airport round. Atlanta gets thunderstorms, with lightning and the thunder after it (`src/sim/storm.ts`). It is planned from the shift's seed; `tools/weather.ts` flies a whole day of it, `tools/weatherplay.mjs` looks at it.
- Flights are those of a real day at each airport: numbers, times, cities, types and gates. Cargo and private flights are made up. In an open shift, so are a few others: where arrivals or departures go quiet they get extra flights, with a real airline, route and type, and in busy hours none.
- At San Francisco big jets bound overseas leave from 28L only, and nobody else does, as the FAA describes it. Everyone else takes 01L or 01R. The day's real Airbus A380s are there: Emirates 225 and 226 at gate A6, British Airways 285 and 284 at A11.
- At Atlanta you have the two northern runways: 26R lands, 26L departs, and everybody who has landed must get across the second between takeoffs, or taxi the long way round its end. Half the airport's flights are here; the planes on the southern runways are only scenery.
- An assistant can take the ground: they send planes to their gates and to the runway, spread them over the crossings, and say when several are waiting. Takeoffs and crossings always stay yours; landings too, unless you hand them over. The Assistant button at the top changes it at any time. They are on from the start at Atlanta and off elsewhere (`src/sim/assistant.ts`).
- The strip along the bottom is the runway over the next five minutes. Pick a departure and it shows whether it fits; Fold or L puts it away. The card's advice is safe to follow, but beating it scores more.
- Now and then a pilot asks for something: a sick passenger or little fuel to get in quickly, a departure slot about to close, a tight connection. A countdown shows the time left; meeting it earns points and missing it costs none. Five landings and takeoffs in a row without a slip earn a bonus too.
- Each shift has three lamps to light, at 70, 100 and 130 per cent of its target, and every movement counts toward a career from trainee to tower manager. Nothing is locked.
- San Diego: a lesson, a busy afternoon, fog with heavy jets, a wind change that turns the runway round, and the 23:30 curfew.
- San Francisco: a lesson, a gentle start, the morning rush, fog that closes a runway, the midday heavies, and the last wave of the night.
- Atlanta: a lesson at dusk, the morning bank, a thunderstorm, the evening departures to Europe, and a wind change.
- You choose where a departure joins the runway and how it gets there: from the list, or by clicking the taxiways you want. When two taxiing planes are about to meet, you hold one of them; following and queueing they do themselves.
- Each has an open shift that starts at 6:30 in the morning and follows the real day, the night and the next morning for as long as you like. The browser saves it every minute and whenever you pause, one for each airport, and the title screen offers to continue it. Nothing ends it but you or a crash, and any shift can be kept going after it ends.

Not affiliated with, or endorsed by, any airline, airport or the FAA. Not for navigation.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
npm run deploy   # build and publish to atc.n3el.dev (Cloudflare)
npm test
npm run soak     # simulated shifts with a plain controller, looking for lock-ups
```

Node 22 or later. There is no server: `dist/` works from any static host. Add `?flat` for the plain map, `?quality=low` for slow machines.

On Auto, a computer with small graphics, four processor cores or fewer, or 4 GB of memory opens a lighter airport: smaller ground pictures, fewer triangles far away, no shadows, and what never moves is drawn once and kept while the camera stands still (`src/render/keptScene.ts`). A computer that struggles with the full one gets the lighter one next time. `tools/kept.mjs` checks that the kept picture matches a full drawing.

## Where things are

| Folder | What it holds |
|---|---|
| `src/sim` | The airport, flight and taxi model. No drawing, fixed 20 steps a second, repeatable from a seed |
| `src/commands` | What a player may tell a plane, and what it answers |
| `src/render` | The 3D airport and the plain map |
| `src/ui`, `src/audio` | Strips, command bar, runway ribbon, screens, sound |
| `tools` | Builds the airport from map, height and photograph data; checks and screenshots |
| `data/ksan`, `data/ksfo`, `data/katl` | The runway, taxiway and terminal data of each airport. The page loads one: `?airport=sfo` or `?airport=atl`; tools and tests take `AIRPORT=ksfo` or `AIRPORT=katl` |

`DESIGN.md` describes the look, `PLAN.md` the game design, `NIGHT-LOG.md` how the airport was built.

## Licence

The code is under the [MIT License](LICENSE). What the game is built from keeps its own terms:

- **Aircraft models** (`public/models`, and the liveries made for them in `public/liveries`): most come from FlightGear under the GPL, one is CC BY 4.0. Authors, sources, licence texts and conversion scripts are in `licences/aircraft`, with the photographers behind the airline paint in `LIVERY-PHOTOS.md`. If you reuse them, those licences apply, not MIT.
- **Map data** (`data`, `public/world*`): © OpenStreetMap contributors, ODbL. Aerial photographs and FAA data are public domain. San Francisco's and Atlanta's buildings, paint, signs and paving are packed by the scripts in `tools/flightline` from the survey behind [Airports 3D](https://sfo.airports3d.com), which rests on OpenStreetMap, USGS lidar and, for San Francisco, San Mateo County's aerial photographs and open data of the City and County of San Francisco. San Mateo County cannot vouch for the data or for analyses derived from it.
- **Fonts**: SIL Open Font License 1.1. **Sounds, music and ground grain**: CC0.
- Airline names and liveries belong to their owners.

## Sounds

`tools/sounds.py` cuts the loops in `public/sounds` from CC0 field recordings on Freesound; its table says which part of which recording each one is. `tools/music.py` does the same for the background music in `public/music`, which
is CC0 smooth jazz from Freesound and the Free Music Archive.

## San Francisco's map

Its files are made in this order, with `AIRPORT=ksfo`, `FLIGHTLINE`, `GROUND` and `BUILT` set as each script's first lines say. After a change, run everything below it in the same group.

- **Taxiways and paving:** `tools/build_network_sfo.py`, then in `tools/flightline`: `snap.py`, `airfield.py`, then `tools/lines.ts`, `laid.py`, `surfaces.py`, and `tools/masts.ts`.
- **Buildings and railways** (`tools/flightline`): `rails.py`, `structures.py`, `pack.mjs`, then `tools/masts.ts`.
- **Around the terminals** (`tools/flightline`): `planting.py`, `surfaces.py`, then `tools/build_lots.py`, `yards.py`, `paint.py`.
- **What waits until play has begun:** `pack.mjs` puts the buildings' thin parts in `buildings.fine.bin`, and `small_paint.py` (run by `paint.py`) keeps the painted lines as seen from afar in `paint.small.bin`. The airport opens without the first and on the second, and fetches the rest at once.
- **Ground pictures:** `tools/build_scene.py pictures` with `QUALITY=100`, `tools/trim_pictures.py`, then `tools/small_pictures.py` for the half-size copies an airport opens on (also after `structures.py` and `surfaces.py`).
- **Shore:** `tools/build_scene.py land`, then in `tools/flightline`: `shore.py`, `lakes.py` and `ponds.py`.
- **Ground tones** (`tools/flightline`): `laid.py`, `patches.py`, then `surfaces.py`. **Roads on decks:** `decks.py`, on the original `roads.json`.
- **Lawns without trees:** `tools/flightline/lawns.py`, after `tools/build_homes.py`.
- **Maps** (`town.bin`): `tools/town.mjs`, last of all, after anything that changes `things`, `homes`, `lots`, `roads`, `streets`, `hedges` or `rails.json`.

## Atlanta's map

Made the same way with `AIRPORT=katl`, in this order: `tools/build_network_atl.py`, `tools/import_osm.py`, `tools/fetch-imagery.py`, `tools/build_scene.py terminals`, `tools/flightline/airfield.py`, `tools/lines.ts`, `tools/build_scene.py land things`, `tools/build_roads.py`, `tools/build_streets.py`, `tools/flightline/structures.py` (it reads `lots.json`; `{}` will do the first time), `pack.mjs` and `far.ts` there, `tools/build_homes.py`, `tools/build_lots.py`, `tools/build_scene.py pictures` with `QUALITY=100`, `tools/flightline/surfaces_photo.py`, `tools/trim_pictures.py`, `tools/small_pictures.py`, then `paint.py` and `lawns.py` in `tools/flightline`, `tools/town.mjs` and `tools/build_noises.py`. Light masts are in `data/katl/masts.json`, by hand. The southern planes' ways come from `tools/build_south.py`, the trains from `tools/flightline/rails_atl.py`, the woods from `tools/flightline/forest.py`.

To see where time and memory go: `tools/bench.mjs`, `tools/cpu.mjs`, `tools/calls.mjs`, `tools/loadcpu.mjs`, `tools/weight.mjs`, `tools/memory.mjs` and `tools/triangles.mjs`.

## Flights and voices

`tools/build_timetable.py` turns public flight records into `data/ksan/timetable.json`, `tools/build_timetable_sfo.py` into San Francisco's and `tools/build_timetable_atl.py` into Atlanta's north side. Atlanta's overseas flights are the airlines' published routes at times that are about right, and which pier an airline uses is right but the gate is not. Then run `tools/landings.py`: it adds when each arrival usually touches down, from a month of the same records. After changing it, or any words on the radio, record the voices again: `node tools/voices.mjs > words.json`, then `tools/voices.py` (its header says how). For a few new words, record only those and join them on with `tools/voices_add.py`. A test fails when a line has no recording.

`tools/build_arrivals.py` turns the FAA's published procedures (CIFP) into the ways in, `data/<airport>/arrivals.json`. `tools/stand_wheels.py` puts every wheel of the plane models on the ground: run it after `tools/import_fleet.py`, then check with `node tools/wheels.mjs`.

`tools/extra_flights.py` makes up the flights for quiet spells (`data/<airport>/extras.json`). Run it again after changing a timetable, and record its new callsigns.
