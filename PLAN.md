# One Runway: game plan

Status: plan only, 2026-12-21. No code, repository, installs or downloads yet.

A single-player airport tower game in the browser, set at San Diego International (KSAN).
You run one very busy runway. Planes fly and steer themselves; you decide who goes, when and which way.

This is an original game in the tower-control genre. Its name, interface, art, scoring, scenarios,
dialogue and sound are its own. Nothing is taken from Airport Madness: no assets, text, layouts or levels.

## 1. What makes it good

- **The gap is the game.** Every decision comes down to one question: does this departure fit before that arrival?
- **Readable at a glance.** You can always tell what each plane is doing, what it wants and what is about to go wrong.
- **Believable planes.** Weight, spool-up, flare, braking, turn speeds and wake all look and behave right.
- **Instant play.** Open a link, start a shift. No install and no account.

It fails if planes slide or snap, if a crash feels unfair, if the taxiways lock up through no fault of the
player, or if it looks great but stutters.

**Not in version 1:** multiplayer, accounts, live real-world traffic, headings and altitudes, other airports,
voice recognition, phone-sized screens.

## 2. Controls

Click a plane (or its strip) and only the commands that make sense now appear. Each has a number key.

| Phase | Commands |
|---|---|
| Inbound | Speed up, slow down, normal speed, extend approach, turn in now, clear to land, go around |
| Landing roll | Take next exit, roll to a chosen exit, expedite |
| Clear of runway | Choose a route to the gate, hold position, continue |
| At the gate | None: the plane pushes back by itself, then asks to taxi |
| Ready to taxi | Choose a route to the runway, hold position, give way to… |
| Holding short | Line up and wait, cleared for takeoff, immediate takeoff, cross runway |
| Lined up | Cleared for takeoff, immediate takeoff, cancel, leave the runway |

**Choosing a route.** The game offers two to four preset routes. Hovering over one draws it on the airport, with
its distance, estimated time and any plane already using it. Clicking assigns it. The first is the default.

**Automatic behaviour.** Planes keep their distance, queue, give way at junctions, stop at every hold-short line
and never enter the runway without a clearance.

**Pilots answer back.** They read back each command, say "unable" when it is impossible (too close to extend, too
fast for that exit) and call when they have waited too long. An unsafe command that is still *possible* is
obeyed: preventing conflicts is the player's job.

**Immediate takeoff** means a rolling start with less delay. Slow or heavy types may refuse it.

## 3. The screen

```
┌ 18:42  WIND 270/08  RWY 27 ──────────────── SCORE 4,310 · ON TIME 92% ┐
│ ARRIVALS                                                   DEPARTURES │
│ SWA1423  4.1 nm                                         ASA338  ready │
│ DAL902   7.8 nm            3D airport view              UAL611  taxi  │
│                                                                       │
│          [selected plane: 1 Clear to land  2 Slow  3 Go around]       │
│ RUNWAY  now ▓▓ASA338▓▓────── gap 74 s ──────▓SWA1423▓────▓DAL902▓     │
└───────────────────────────────────────────────────────────────────────┘
```

- **Runway ribbon (the signature feature):** a moving two-minute timeline of who will occupy the runway and how
  long each gap is. Selecting a departure previews whether it fits. Hard mode hides the preview.
- **Views:** tower (default, drag to look, scroll for binoculars), overhead map, follow plane, free camera.
- **Labels:** callsign, type and state; they avoid overlapping and fade when not needed.
- **Radio:** captions always on, with optional synthesised voices.
- **Accessibility:** colour is never the only signal; pause at any time; full keyboard control; reduced motion.

Visual design: the game's own system, "the tower cab at dusk", is defined in [DESIGN.md](DESIGN.md).

## 4. KSAN

Figures from [AirNav](https://www.airnav.com/airport/KSAN), to be rechecked against current FAA data at build time.

| Fact | Value | Effect on play |
|---|---|---|
| Runway 09/27 | 9,401 × 200 ft | One runway for everything |
| Displaced thresholds | 1,810 ft (27), 1,000 ft (09) | Later touchdown, so exits matter more |
| Landing distance | 7,591 ft (27), 7,280 ft (09) | Heavies need long rolls |
| PAPI glide path | 3.50° (27), 3.30° (09) | Steeper than the usual 3°, past downtown |
| Departure curfew | 23:30 to 06:30 | A natural end-of-shift deadline |
| Taxiway limits | Taxiway A and part of B limit wingspan | Some routes are closed to big types |

Terminal 1's first phase [opened in September 2025](https://www.axios.com/local/san-diego/2025/09/09/new-terminal-1-upgrades-san-diego-airport-open-september-2025),
with more gates planned through 2028. **We model one dated snapshot** and say so in the credits.

**Building the airport**
1. Pull runway data from the FAA and taxiways, stands and buildings from OpenStreetMap, using Flightline's pipeline.
2. Check the layout by eye against the FAA airport diagram and recent imagery.
3. Author a clean taxi graph: nodes, one-way rules, wingspan limits, hold-short lines, stands, pushback paths.
4. Generate pavement, markings, signs, lights and grass from that data, with sharp tiled materials.
5. Model the terminals, tower, jet bridges and nearby landmarks. Everything further away gets simpler shapes:
   downtown, Balboa Park's slope, Harbor Island, the bay, Point Loma.

Aerial imagery is a reference only until its terms are confirmed. SANDAG's 2023 imagery also appears to predate the
new Terminal 1. OpenStreetMap needs visible credit, and its database licence applies to the derived map data.

## 5. Planes and physics

**Simulation:** a fixed 20 steps per second, separate from drawing, which interpolates between steps. It uses seeded
randomness and no graphics code, so a whole shift can run in a test and any shift can be replayed.

**Flight:** a point-mass model per aircraft type, not full aerodynamics.
- Thrust, drag, weight, flap setting and wind drive speed and climb.
- Engines spool up; approach speed depends on weight; the glide path is held with small, damped corrections.
- Flare, touchdown, spoilers, reverse thrust, then braking to the chosen exit's safe speed.
- Rotation and lift-off come from weight and wind, so a full 777 uses far more runway than a 737.
- Go-arounds have a real delay: spool up, pitch, climb, then rejoin the arrival stream.

**Ground:** nose-wheel steering with the main wheels cutting corners correctly, speed limited by turn radius,
smooth braking and visible suspension movement. Pushback uses a tug on an authored path.

**Look:** moving flaps, gear, spoilers and fans; tyre smoke, heat haze, wet spray, correct lights, contact shadows.

**Fleet for version 1:** 737-700/800/MAX 8, A319/320/321 and neos, A220, E175, 757, 767, 777, 787, A350, plus a
few business jets. Flightline already has models for all of these. Liveries are limited to airlines that suit
San Diego; each type and livery pair must be checked for an existing texture before it enters the schedule.

## 6. Rules of the runway

| Rule | Starting value | If broken |
|---|---|---|
| One plane on the runway for a landing | Previous plane clear, or airborne and 6,000 ft ahead | Automatic go-around; collision if too late |
| Spacing on final | 3 nm | Conflict alert, then a penalty |
| Wake behind heavier planes | By weight category, about 2 to 3 min for departures | Wake upset and a large penalty |
| Line up with traffic close in | Warning inside about 2 nm | Forces a go-around |
| No landing clearance | Final call at 1 nm | Go around by 0.5 nm |
| Curfew | No takeoff roll after 23:30 | Fine and lost departures |

These are game values based on standard procedure. Phase 1 checks them against FAA Order 7110.65, then tunes for fun.

**Scoring:** points per movement, with bonuses for tight-but-safe gaps and on-time planes. Delays, needless
go-arounds and conflicts cost points. A collision ends the shift with a neutral summary and a replay, no gore.

**Deadlock safety:** routes reserve junctions ahead. If two planes still meet nose to nose, the game detects it,
marks the cause and offers a fix.

## 7. Scenarios

1. **First Light:** a guided shift that introduces one command at a time.
2. **Bay Breeze:** steady daytime traffic, the standard shift.
3. **Marine Layer:** fog rolls in. Planes appear late and spacing must grow.
4. **Turnaround:** the wind shifts and you must reverse the runway with planes already inbound.
5. **Last Call:** a packed queue, night lighting and the 23:30 curfew.
6. **Open Shift:** endless and seeded, with traffic, weather and difficulty sliders.

Emergencies (medical priority, blown tyre, bird strike, blocked taxiway) join the harder shifts later.

## 8. Technical approach

**Chosen:** a purpose-built KSAN that reuses Flightline's planes, liveries and lighting.
**Set aside:** a full Flightline reconstruction (SFO's build is about 420 MB and needed many rounds of cleanup) and
streamed photoreal map tiles (usage costs, blurry up close, parked planes baked in).

TypeScript, Three.js and Vite, matching Flightline, as a static site. Best scores stay in the browser. No server.

```
one-runway/
  data/ksan/      taxi graph, stands, routes, runway, dated sources
  tools/          airport build and asset conversion
  src/sim/        clock, flight, ground, runway rules, traffic, scoring (no graphics imports)
  src/commands/   what is allowed now, readbacks, refusals
  src/scenarios/  the shifts, as data
  src/render/     airport, planes, sky, weather, effects, cameras
  src/ui/         strips, command bar, route preview, runway ribbon, results
  src/audio/      engines, radio, ambience
  tests/          physics, rules, full simulated shifts
```

**From Flightline (copied at a pinned commit, never edited there):** aircraft and livery files plus their loaders,
`objects/aircraft*`, `objects/livery*`, `objects/jetBridges.ts`, `materials/airfield.ts` and `pavement.ts`,
`render/` sky, shadows, water and haze, and `live/taxiGraph.ts` as a reference. Its live-traffic code is not used,
because it replays real positions and does not simulate anything.

**Performance targets:** 60 fps at 1440p on this Mac and 30 fps or better on an ordinary laptop, with 25 planes;
playable after a 40 MB download or less; the rest streams in; low, medium and high settings.

**Licences:** the code will be open source. Proposed licence: GPL-3.0-or-later, confirmed in phase 0 once every
model's licence has been checked (the set mixes GPL-2.0, GPL-3.0 and CC BY 4.0). Models and liveries keep their own
licences. Ship credits, licence texts and source links.

**Airlines:** real liveries. Names and logos belong to the airlines, so the title screen and credits say the game is
not affiliated with or endorsed by them, the airport or the FAA. Liveries are plain data files, easy to swap or remove.

## 9. Build order

Each phase ends with something to try. Do not start the next until its check passes.

| # | Phase | Done when |
|---|---|---|
| 0 | **Setup and proof:** repo, one Flightline plane on a flat runway in a new project | Loads in the browser at 60 fps; licence list written |
| 1 | **Simulation core, plain 2D map:** taxi graph, flight, ground, runway rules, all commands | 100 seeded one-hour shifts run with no deadlock, no invalid number and no uncommanded runway entry |
| 2 | **Fun test:** you play the 2D version; tune gaps, pace and difficulty | You want another go. If not, fix the game before making art |
| 3 | **KSAN in 3D:** pavement, markings, terminals, bay, skyline, tower view | Matches the airport diagram; no odd gaps from the tower or overhead |
| 4 | **First full shift:** real planes, strips, route hover, runway ribbon, sound, results | Bay Breeze is playable start to finish by someone who has never seen it |
| 5 | **Realism pass:** gear, flaps, smoke, suspension, jet bridges, night lights | Landings and turns look right in slow motion; frame-rate targets still hold |
| 6 | **All scenarios:** tutorial, fog, runway reversal, curfew, open shift | Each one can be won and lost, and is tested at 1440, 1000 and tablet widths |
| 7 | **Release:** settings, credits, licences, loading, browser checks, deploy | Works in Chrome, Safari, Firefox and Edge; you approve publishing |

**Tests that matter most:** takeoff and landing distances within 10% of published figures per type; exits never
taken too fast; wake and runway rules at their exact limits; same seed and inputs give the same shift; every
command tested in every state.

## 10. Main risks

| Risk | Answer |
|---|---|
| Pretty but not fun | Phases 1 and 2 come before any 3D airport work |
| Taxi gridlock at a cramped airport | Junction reservations, one-way flows, 100-shift test |
| Endless visual polishing, as with SFO | Detail follows the tower view; far areas stay simple |
| Too heavy for the browser | Size and frame-rate limits checked every phase |
| Terminal layout out of date | One dated snapshot, sources recorded |
| Flightline is being edited by another session | Copy from a pinned commit; no changes there |

## 11. Decisions made (2026-12-21)

| Decision | Choice |
|---|---|
| Name | One Runway. A quick web search found no game with this name; check domains, stores and trademarks before release. *Line Up and Wait* was rejected because a tower game already uses it. |
| Look | Its own design system, in `DESIGN.md` |
| Code | Open source |
| Airlines | Real liveries, with a disclaimer |

Next step: phase 0, when you say go.
