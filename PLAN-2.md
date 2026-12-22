# One Runway, version 2: a better-looking airport and an easier game

Plan only, written 2026-12-22. Nothing here is built yet.

## What is wrong today

From fresh screenshots of the current game at 1440 × 900:

| Seen | Cause |
|---|---|
| Aprons are blank tan sheets with smudges | One procedural concrete pattern: no slab joints, stains, repairs or gate markings |
| Grey apron areas end in hard, jagged edges | Map outlines drawn as they are, with nothing at the seams |
| Terminal glass is a black wall with a broken white grid | Windows are drawn in a shader on a flat wall; nothing behind or in front of them |
| Terminals look like long boxes | Walls are straight extrusions of the map outline with a flat lid |
| Jet bridges are plain tubes, gates look empty | Simple shapes; few vehicles, no equipment, no people |
| Hotels and offices are grey boxes with square dots | The same wall pattern on every building |
| Ground outside the airport blurs up close | The sharpest aerial picture is 1.25 m per pixel |
| You cannot get close to a terminal | Tower only turns, Final is locked, Map pans but is built for looking down |
| Commands are far from the plane | Click a plane and the buttons appear at the bottom of the screen |
| Planes on the ground are hard to find | Tags show little more than a callsign and can hide under the Departures panel |

## Part A: views and moving around

**One set of controls in every view.** The view buttons only choose where you start.

| Do this | Mouse or trackpad | Touch | Keys |
|---|---|---|---|
| Pan | Drag the ground | One finger | WASD or arrows |
| Turn and tilt | Right-drag, or Shift-drag | Two-finger twist and slide | Q / E |
| Zoom | Wheel, toward the pointer | Pinch | R / F |
| Jump somewhere | Double-click it | Double-tap | View buttons |

- Zoom runs unbroken from the whole airport down to standing height at a gate. The camera cannot enter buildings
  or go underground, and pan speed follows height so it never races or crawls.
- **View buttons:** Tower, Terminal 1, Terminal 2, Runway, Map, Follow. Terminal views start low over the ramp,
  facing the gates, with the taxiway in the foreground.
- **My views:** save up to three of your own angles. They are remembered in the browser.
- Follow works straight from a plane's card and lets you orbit. Panning drops you out of it, right where you are.
- Keys that clash move: next plane waiting is `N`, speed is `,` and `.`, Follow is on the card. Number keys still
  give commands. Arrows drive an open route list first.

## Part B: click a plane, get its options

A card opens **beside the plane** and stays with it. The command bar at the bottom goes away.

```
              ┌────────────────────────────┐
              │ ▲ SWA1267    737 MAX 8     │
   ✈ ─────────│ Holding short at B1   1:51 │
              │ [1  Line up and wait     ] │  likely choice, filled
              │ [2  Cleared for takeoff  ] │
              │ [3  Immediate takeoff    ] │
              │ ✓ Fits: next lands in 2:03 │
              │ Follow                   × │
              └────────────────────────────┘
```

- The plane, its tag, its strip and its block on the runway timeline all open the same card.
- Only calls that make sense now appear. A refused call says why inside the card.
- **Taxi routes open in the same card.** Hovering a route draws it on the airport, clicking assigns it. The card
  moves aside so it never covers the plane or the previewed route. If the route runs off screen, the camera eases back.
- Clicks are forgiving: the target around a small or distant plane is at least 44 px.
- If the plane is off screen, its card docks at the nearest edge with a "Show me" button.
- On phones the card is a sheet at the bottom, within thumb reach.

## Part C: tags you can find at a glance

```
 zoomed out     normal               needs you              off screen
 ▲1267          ▲ SWA1267            ▲ SWA440 Wants taxi    SWA440 ▸
                  Taxi to B1           waiting 0:40
```

- Every moving plane on the ground gets a tag: callsign, arrow for arriving or departing, and what it is doing.
  Parked planes show theirs on hover, so gates stay readable.
- A plane that needs you gets a filled tag. If it is off screen, a pointer sits at the screen edge; click to go there.
- Tags spread out on leader lines instead of stacking, and never sit under a panel. They shrink as you zoom out.
- A thin outline shows on hover and when selected, and stays visible when the plane is behind a building.
- `H` hides all tags for a clean look.

**Panels.** Arrivals and Departures become one narrow column on the left in three groups: Needs you, Arrivals,
Departures. It folds away. That clears the right side, where Departures now covers the terminal. The runway timeline
stays. Score notes shrink to one line at the top.

`DESIGN.md` keeps its colours, type and flight strips. Its command bar, label and layout sections get rewritten to match.

## Part D: a realistic airport

**Approach.** Model the airport we have, with far more detail. Set aside:
- *Streamed photoreal map tiles:* usage costs, blurry at gate height, planes baked into the ramps.
- *Flightline's full scan-based build:* about 420 MB for SFO, many rounds of cleanup.

Where Flightline already has a better part (jet bridges, ground vehicles, signs, lamp posts, wall and pavement
materials), copy it from a pinned commit. Flightline itself is not changed.

**1. Ground, the largest thing on screen**
- Real scanned concrete, asphalt and grass textures from Poly Haven and ambientCG. Both are CC0: free, no credit needed.
- Concrete slabs with joints and slight colour changes; grooved asphalt; crack sealing, patches, oil at the stands,
  rubber where planes touch down.
- Gate markings: lead-in lines, stop bars, stand numbers, safety envelopes, service roads.
- Blended, irregular edges where surfaces meet. Check the dark islands and their green borders against real photos.

**2. Terminals**
- *Terminal 1:* rebuilt with its large roof overhang, patterned concrete front, real window frames, columns, set-back
  glass and rooftop equipment.
- *Terminal 2:* East and West told apart, with the West curbside canopies and the glass atrium.
- Glass reflects the sky and shows a simple lit interior with depth: floors, seats, ceiling lights. At night it glows.
- Match the gates open at one chosen date. Terminal 1 opened with 19 gates in September 2025; three more were due in
  spring 2026 and the full 30 by early 2028. Check what is open now before modelling.

**3. Life at the gates**
- Jet bridges with ribbed tunnels, glass, wheels and canopy, docking to the door.
- A turnaround you can watch: chocks and cones, belt loader, bag carts, fuel, catering, tug, then pushback.
- Ramp crew in vests, simple figures, near the camera only. More parked planes, so gates look used.

**4. Everything else**
- The control tower, cargo ramp, hangars, fire station, fences, blast fences, lights, windsock.
- Nearby hotels, offices and car parks get varied walls, windows and roofs. Downtown gets recognisable shapes.
- Better trees, water edges and kerbs. Sharper aerial ground if licensing allows (below).

**5. Light**
- Soft contact shadows under planes, bridges and roof edges; reflections that match the sky; light haze.
- Night: pools of ramp light, lit interiors, wet-looking pavement in fog.
- Planes: visible reversers, and a check of paint and glass at gate distance.

**Speed limits:** 60 fps at 1440p on this Mac, 30 fps on an ordinary laptop, first load 40 MB or less, and
Low / Medium / High settings. Fine detail loads only near the camera.

## Build order

| # | Step | Done when |
|---|---|---|
| 1 | **Camera** | From any view you reach any gate in one move; no clipping; mouse, trackpad, touch and keys all work |
| 2 | **Card, tags and panels** | A full shift can be played by clicking planes only, and again by keyboard only; no tag overlaps or hides under a panel with 25 planes |
| 3 | **Sample: four gates of Terminal 1** | One finished stretch: ground, wall, glass, bridges, vehicles, day and night. **You look and say yes or no** |
| 4 | **All ground surfaces** | No blank or jagged areas from 12 fixed viewpoints |
| 5 | **Rest of Terminal 1, then Terminal 2** | Side by side with real photos, each is recognisable |
| 6 | **Gate activity, other buildings, surroundings** | No empty gate rows; no dotted boxes in the terminal views |
| 7 | **Light, night, fog, settings, final pass** | Speed limits hold in all six shifts; all tests pass |

Steps 1 and 2 come first because they improve every minute of play and the new camera is how the detail gets judged.
Step 3 stops the look from being rolled out before you like it.

**Checks at every step:** the same 12 viewpoints before and after, by day, night and fog; window widths of 1440, 1000,
768 and 390; the existing 34 tests; new tests for camera limits, tag placement and card position; frame time and download size.

## Risks and open facts

| Item | Plan |
|---|---|
| Close cameras expose every shortcut | The four-gate sample sets the bar; anything below it is fixed or kept out of close range |
| Terminal photos are copyrighted | Look at them for shape and colour only; no photo goes into the game |
| Sharper aerial picture | San Diego's public 2023 set is 9 inches per pixel, about five times sharper. Its older sets are described as public domain; the 2023 terms are not confirmed and its server did not answer today. It also predates Terminal 1. A bonus, not something the plan needs |
| More detail slows weak laptops | Quality settings, distance limits, checked at every step |
| Tower view becomes free-moving | It starts at the real tower and one click returns there |

## Sources

- Terminal 1: [San Diego airport](https://www.san.org/news-articles/its-official-new-terminal-1-opens-at-san/),
  [Patch, gate phases](https://www.patch.com/california/san-diego/new-terminal-1-opens-san-diego-international-airport),
  [Times of San Diego, front](https://timesofsandiego.com/life/2025/07/29/terminal-1-san-diego-airport-replaced-september/),
  [Gensler](https://gensler.com/projects/san-diego-international-airport-terminal-1)
- Terminal 2 West: [airport expansion article](https://static1.squarespace.com/static/60c7f690263c566282264b6f/t/60f8772dae6a2d324b7795ec/1626896174421/San_Diego_Airport_Expands_with_Style.pdf),
  [Airport Improvement](https://airportimprovement.com/article/san-diego-intl-keeps-it-green-during-terminal-2-expansion-project/)
- Textures: [Poly Haven licence](https://polyhaven.com/license), [ambientCG licence](https://docs.ambientcg.com/license/)
- Aerial picture: [2023 set](https://gis.sandag.org/sdgis/rest/services/Imagery/SD2023_9inch/ImageServer/info/iteminfo),
  [2020 set and terms](https://gis.sandag.org/sdgis/rest/services/Imagery/SD2020/ImageServer/info/iteminfo)
