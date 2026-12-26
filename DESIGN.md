# Hold Short: design system

## Idea: the tower cab at dusk

You are behind tinted glass above San Diego Bay. The airport is the picture; the interface is the desk below it.
Two things carry the look: **flight strips**, the slim slips controllers slide along a bay, and **the runway ribbon**,
a timeline drawn as an actual runway. Everything else stays quiet.

It should feel calm, local and hand-worn. It should not look like a radar screen, a sci-fi HUD, a
cartoon airport, or Airports 3D's black-and-yellow signage.

## Colour

One theme. The interface stays dark day and night so the scene outside is always the brightest thing.

| Token | Value | Use |
|---|---|---|
| `--desk` | `#162322` | Ribbon bed, menus, full screens |
| `--glass` | `#20302F` | Strip bays and command bar, solid, no blur |
| `--glass-lift` | `#2B3D3B` | Hovered or selected strip |
| `--edge` | `#6F8581` | Control borders, on desk and glass only |
| `--ink` | `#EEF2EA` | Main text |
| `--ink-soft` | `#A9B8B2` | Secondary text |
| `--arrival` | `#8CCBE8` | Arrivals: bay-sky blue |
| `--departure` | `#F2B84B` | Departures: sodium-lamp amber |
| `--clear` | `#9AD29A` | Clearance given, gap fits |
| `--conflict` | `#FF8A73` | Conflicts and warnings only |

All text colours measure at least 4.9:1 on all three surfaces. Filled buttons use `--desk` text.
Blue and amber always mean arrival and departure. They are never decoration.

**Never by colour alone:** arrivals have a left-edge notch and ▼, departures a right-edge notch and ▲; conflicts
add a hatched pattern and a word; cleared strips add a tick.

## Type

- **Barlow** for words. Its shapes come from California road signs and plates, which suits the place.
  Semi Condensed 600 for titles and commands, Regular and Medium for reading.
- **Martian Mono**, narrow width, for callsigns, times, distances and runway numbers, so digits never jump.

Sizes: 12 (labels only), 14, 16, 20, 32, 56 px. Sentence case everywhere; capitals only where aviation uses them
(SWA1423, RWY 27). Both fonts are bundled with the game. Check their licences and digit widths in phase 0.

## Shape and space

4 px grid. Strips are 48 px tall with 2 px corners and one notched edge. Command buttons are 44 px or taller.
Strips sit directly in the bay, separated by a 2 px gap: no cards inside cards, shadows, glows or gradients.
A bay is only as tall as its strips. An empty bay folds to its title and "No arrivals yet".

## Parts

**Flight strip**
```
┌─────────────────────────────────┐
◣ ▼ SWA1423   B738      4.1 nm    │   notch and arrow = arrival
│   On approach         138 kt    │   state in plain words
└─────────────────────────────────┘
```
Clicking a strip selects the plane, and clicking the plane selects the strip. Clicking a
plane or its tag leaves the camera alone; Follow, or its row in the list, flies along with it, and stopping flies back to the view from before. Strips stand in one column on the left:
**Needs you** first (a plane landing without a clearance, then the longest wait), then arrivals, then departures. The
column folds down to Needs you alone, and starts folded on narrow screens. Nothing flashes.

**Runway ribbon (the signature).** A long asphalt band across the bottom with painted threshold bars at the "now"
end. Planes are blocks sliding toward it, as wide as the time they will occupy the runway. Gaps show seconds.
Selecting a departure lays a dashed ghost block into the next gap: green tick if it fits, hatched if not. Wake
time is a fading tail behind each heavy.

**Minimaps.** Bottom right, above the ribbon, one above the other, north up and to scale. *Approach*: rings at 3, 6 and
9 nm and each arrival's way in, dashed. *Airport*: pavement, terminals and every moving plane's way, faint, the chosen one's
solid. Arrows are arrivals and departures in their colours, dots are planes at gates; a white ring means it needs you, a thick
one that it is chosen; a pale wedge is the camera. Click a plane to choose it, or the ground to go there. Folded on phones.

**Plane card.** Opens beside the chosen plane with a thin line to it: callsign, type, state, then the commands. Number
first: `1 Clear to land`. The likely choice is filled and full width; the rest are outlined, two to a row. Unavailable
commands are hidden, and an "unable" reply says why in the card. The card never covers its plane. It sits still so it is
easy to click: it moves only when the plane runs under it or far away, and never while the pointer is on it. If the
plane is out of sight the card waits at that edge with "Show me". Below 560 px it lies along the bottom.

**Route choice.** Inside the card. Hover or keyboard focus draws the route on the pavement as a wide, soft amber line
with direction chevrons. Other options stay as thin lines. "See whole route" backs the camera away to fit it.
Departures first choose where to join the runway, from a row of tabs with the runway, the entry and the feet left from
there; up to five ways follow, best first, with their times. Any other way is made on the airport itself: pointing at a
taxiway shows the best way through it, a click takes it, more clicks add taxiways, and "Start over" clears them.

**Two that will meet.** When the ways of two taxiing planes cross and neither follows the other, the banner names both and
asks to hold one; both are marked in red on the airport, in the list and on the map, and "Hold for" is the main button on
their cards. The one that holds goes on by itself afterwards.

**Plane tags.** Callsign, arrow and a few words of state on a small solid plate with a leader line. Every moving plane has
one; planes at a gate show theirs on hover. From far away only the callsign stays. A plane that needs you has a filled
tag in its own colour. Tags never overlap each other or a panel at rest: a tag with no room waits. A tag stays where it is unless something needs
its place, and makes way for a card once, not at every step. One that comes under a still pointer is not hovered. The chosen plane has corner
brackets instead, since its card names it. `H` hides all but those that need you.

**Pointers.** A plane that needs you and is out of sight gets a filled button at the edge of the screen, with an arrow
toward it. Clicking goes there.

**Views.** Tower, Terminal 1, Terminal 2, Runway, Map and Follow are starting places, not modes: drag, turn and zoom are
the same in all of them. My views keeps three of the player's own. The Tower is the exception: the eye
stays in the cab, dragging looks around with the picture held under the pointer, and zoom works as binoculars do.

**Requests.** One slip at the top right: callsign, what is wanted, time left. Its outline has the plane's own colour, and the
time turns to the conflict colour in the last minute. On a phone only callsign and time stay. Clicking opens the plane.

**Points.** A figure rises from the plane that earned or lost them and fades within two seconds. **Lamps.** Three small round
lamps grade a shift, amber when lit, on the title list and the summary.

**Radio captions.** Up to three lines, bottom left, controller and pilot told apart by name and indent.

**Alerts.** One line at the top centre naming the planes and the problem: "SWA1423 and ASA338: too close". The two
planes and their ribbon blocks are outlined. No full-screen flashing.

**Shift summary.** The whole shift's ribbon, unrolled and scrollable, with best gaps and mistakes marked. Click
any moment to replay it. This replaces the usual wall of statistics.

**Title screen.** The live airport at the current San Diego time of day, the name in large Barlow at the lower
left, and the list of shifts as strips. One plane lands every so often. No separate artwork.

## The scene

- Natural, slightly hazy coastal light: pale mornings, warm low sun over the bay, cool blue dusk.
- Night is lit by sodium apron lamps, blue taxiway edges and white runway lights, with real darkness between.
- Fog is a moving layer with depth, not a grey filter. Runway lights bloom softly through it.
- Pavement shows joints, rubber at the touchdown zones and patched repairs, but never at the cost of clear markings.
- Avoid heavy bloom, lens flare, teal-and-orange grading and blur that hides planes.

- The picture is finished like film (`src/render/finish.ts`): soft contact shading, a restrained glow on lamps and sun, one curve
  for every quality level. Cloud shadows drift over the field; taxiway centrelines are green at night at San Francisco.
- **Painted lines never break up.** A line thinner than a pixel is drawn a pixel wide and fainter (`src/render/thin.ts`), at every
  distance, slant and quality level.

## Motion

150 ms for strips and buttons, 250 ms for a strip changing place, 900 ms for camera moves. Ribbon and aircraft move
continuously. With reduced motion, the camera cuts and strips change place instantly.

## Sound

Cab room tone, wind on glass, distant engines that swell when a plane rolls. Interface sounds are small and dry:
a strip sliding, a key click, a radio squelch. A conflict is two short low tones, never a siren.

Smooth jazz plays quietly behind it all while the frequency is clear. It fades out when anyone keys the radio and
comes back slowly once nobody has spoken for a moment. It never competes with a voice.

## Words

Short, human and exact. "Gap too small: 41 s, needs 60 s", not "Invalid action". Pilots sound professional with a
little personality. No emoji, no jokes about crashes.

## Layout check

| Width | Layout |
|---|---|
| 1440 | Planes left, views and tools along the top, ribbon along the bottom, the rest is the airport |
| 1000 | Column narrows; type and weather go |
| 768 | Top bar takes two lines; the column starts folded |
| 390 | As 768, with the card along the bottom; one radio line |

Before any screen is done: look at it at all four widths, by day, night and fog; look for odd empty space; play it
with the keyboard only; and check it in a colour-blindness simulator.
