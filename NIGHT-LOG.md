# Night log, 2026-12-23

**Camera** (done 00:15). One camera for every view, with panning, turning, zoom to the pointer, keys and touch, and it stays out
of buildings. Checked with a real mouse, keys and two fingers in all five views, and at 220 low spots. Still wrong: nothing known.

**Cards, tags, panels** (done 00:27). Options open beside the plane, every moving plane has a tag, off-screen planes that need you
get a pointer, one folding list. Shifts played by mouse only at 1440, 1000 and 390 and by keyboard only: no errors, no overlapping
tags in about 900 checks. Found and fixed: the card slid with the plane and was hard to click. Still wrong: nothing known.

**Terminals and ground, first pass** (00:36). New wall kit: glass with a lit hall worked out behind it, frames, fins, deep roof edges,
roof machinery. Terminal 1 is three blocks (concourse, clerestory, ticketing hall) judged against press photos; Terminal 2 has its
own palette. New jet bridges with hub, sliding tunnels, cab, bellows, lift, stair, gate number. Ground has photographed grain (Poly
Haven, CC0), slabs, replaced slabs, joints. Every taxiway and gate line is painted on the exact line planes follow: the old ones
never drew at all. 50 tests pass, a mouse-only shift scores 1720 against 1300, frames 3 ms.

**Crews, landside and city** (00:46). Ramp crews, tugs, belt loaders, trucks and baggage trains round every gate. Terminal 1 has its
raised kerb, canopy, footbridges, palms and dry planting; its next wing is going up beside it. Terminal 2 has sails over the kerb and
solar car parks. Roads are smooth curves, bridges are slabs with barriers. City fronts come in five kinds, houses have hipped roofs.
Night has street lamps. 50 tests, mouse-only shift 1720, camera check all good, frames 3.6 to 3.9 ms with 6 M triangles.

**Tower surroundings, fuller gates, reversers** (00:56). The tower looked out over a smear: it now has dry grass, a perimeter road, fuel
tanks, sheds, fence, trucks and a windsock, and the default view is tighter. Gates start 23 to 28 full (were 14 to 20), eight planes are
stored on the north ramp. Reversers open on all 19 airliner types. Runway exit lines run on beside the centreline. B4 joined to the
runway, where the map left a painted gap. Score targets still fit. Speed measured against the last commit side by side: the same.

## Title view, route names, long shifts, low-level flaws (01:10, ahead of the plan's clock)
- Sunset title view, routes that share a name now say which taxiway they use, rounded ramp islands. First load 11.4 MB, title ready in 1.3 s from this Mac.
- 100 one-hour shifts: 12 slow taxi queues, all behind a real departure queue and all cleared by themselves; no deadlock. World split into smaller files with identical scores; 59 tests; simulation 98% of lines covered (drawing and interface are checked in the browser).
- Fixed: doubled hangars, blotchy car park walls, teal paint left over from the aerial picture.

## Night lighting and a dragging bug (01:15)
- About 5,000 street lamps along the real streets, headlights and tail lights on the traffic, planes' own lights on the ground ahead of them. 4 to 5 ms a frame at 1440 by 900.
- Fixed: dragging or scrolling with the cursor over a plane's name tag did nothing. The camera script now checks it.
- Fixed: the list said "Wants to taxi" a few seconds before the crew asked.

## Outside review, first pass (01:20)
- Codex and Grok reviewed everything since `before-night`: 14 findings, 13 real and fixed, 1 intended. `tools/review.mjs` triggers the ones that show in a browser and passes.
- The larger ones: Show me now flies alongside planes in the air; lessons no longer cover the card on a phone; the card scrolls on a phone held sideways; pinches and right-clicks choose nothing; F6 opens every button to the keyboard; the camera cannot pass through a wall; See whole route keeps clear of the panels.
- On a phone the open list now ends above the card. Mouse-only shift at 390 wide: 0 missed clicks (was 2).

## Sound, surroundings, Open Shift (01:20 to 01:30)
- **Sound:** gates hum, roads rush, the bay laps and wind grows with height; engines whine from the front and roar from behind. `tools/loud.mjs`: -29 to -37 dB at rest, -15 dB beside a takeoff, never clips.
- **Quality settings** at 2560x1440: Low 5.3-6.4 ms, Medium 6.4-8.3, High 4.0-6.9 a frame, on a busy Mac (the order is noise; all are far under 16.7).
- **Surroundings:** 142 km of real roads are now surfaces with lane lines (they were smears in the photo); photo boats are gone from the bay; dark roofs are solar panels; cracks and landing lights corrected.
- **Open Shift** had no end and a target nobody could judge. It now ends at the third close call, and traffic, sky and hour can be picked. The plain controller lasts 16-58 min on Steady (middle score about 2,500, target 3,000), about 25 min on Rush, over an hour on Light. Best scores are kept per traffic level.

## Terminal 2, tower yard, fuller gates (01:30 to 01:45)
- Terminal 2's parking plaza (300 m, about 900 spaces) was missing; built from the photo's outline with the open car park beside it.
- The tower has a paved forecourt, entrance and car park; leaves are projected from three sides; night field readable; tower view framed closer.
- 32 to 34 planes at the gates in the busy shifts (was 23 to 28), 24 in First Light. Seeds re-picked; mouse-only scores 1420/1300, 1780/1400, 1540/1450 against targets, 0 missed clicks. Last Call's target is now 1900.
- The build ships the aircraft licence texts and sources, as the GPL asks.

## Second outside review (01:40 to 01:47)
- Codex and Grok read everything since the first review. Fixed: one incident could cost two close calls; warnings after the end; Open Shift had a hidden 10-hour limit; Sunset started two hours early; roads could sink into slopes; parked cars inside stair towers; tower parking lines ran through cars; undefined shader step on roofs; build copied files in a way Windows lacks; damaged saved picks.
- Not changed: Grok's claim that several names in one `varying` line fail to compile (they are valid GLSL ES).
- Taxi queues: tried two rules (longest wait first; pushback gives way to a head-on arrival). Over 100 one-hour shifts they gave 15 and 17 trouble lines against 16 without, so neither was kept. No lockups; some planes still wait over 7 minutes in long shifts.

## Terminal 2's landside (01:47 to 01:52)
- The ground from the kerb to Harbor Drive was a smeared photo: now a paved forecourt and dry planting. Plaza deck has joints, tyre tracks and oil; its stair towers have glass, doors and signs.
- Cars got their full model in list order, so some beside the camera were wheelless boxes. Now the nearest always get it, and the far version has wheels.
- Tower view cost: old and new code measured back to back, 6.5 to 8.5 ms and 7.5 to 8.6 ms with the Mac under load (4.7 ms earlier when it was quiet).

## Things standing in the way of planes (01:52 to 01:55)
- An audit of everything on the ground against every taxi line and gate: 8 palms, about 390 bushes and rocks and 9 light masts stood where a wing passes. All moved or removed (`src/render/clear.ts`), with a test.

## Cargo apron and night (01:55 to 01:58)
- Two parked FedEx 767s, container rows and road trailers on the bare cargo apron; the last photo strips round Terminal 2's walls paved over.
- Night sky is blue, not brown-grey; the plaza's lamps shine.

## Phone views and the tower's foreground (01:58 to 02:04)
- On tall screens Tower, Terminal 1 and Terminal 2 look down from higher up: half the picture used to be dirt or bare concrete. The score message moved off the "Needs you" list, and off-screen pointers hide while the full list is open (13 overlaps in a played shift, now 0).
- Three business jets stand below the tower; parked cars have their lights off.
- `tools/review.mjs` had a check that could run before a frame was drawn; it now waits.

## Gates (02:04 to 02:05)
- At every gate the fuel truck stood inside the bag carts and the catering truck clipped the first one. Fuel now goes under the left wing; carts have their own line.

## The city under the flight path (02:06 to 02:09)
- Following a plane down final showed bare blurred photo between big buildings. 9,351 homes and 458 larger buildings added from OpenStreetMap (170 KB compressed), windows lit at night. Tower view still 7.3 ms.
- The blurred ground photo between buildings is now read as street, yard, slab or garden and drawn sharp; 10,072 yard trees, 1,277 side streets with lamplight, and the freeway surface reaches as far as its cars. (to 02:13)
- Night: ramps floodlit from the terminal roof edges, lamps by Terminal 1's roads shed light, road surfaces lit by their own lamps, roofs no longer lit from above. (to 02:16)
- 272 car parks with 20,239 parked cars from mapped outlines (one traced); sharp ground north and south of the field. Tower 6.0 ms. (to 02:19)
- First Light opens with 30 planes at the gates; light masts dissolve when they stand across a followed plane. (to 02:22)
- New check (tools/touch.ts): do planes touch on the ramps? 12 contacts in 67 simulated hours, 9 among freighters on three cramped cargo stands. Two roomy stands now: 2 contacts, both wide-bodies at Terminal 2. (to 02:34)
- Following a plane at its gate starts from the ramp side, not over the roof. (to 02:35)
- Outside review of the night's scenery (Codex, Grok): 8 findings, 7 fixed; not changed: automatic quality keeps parked cars and homes when it drops to low.
- 310 buildings and their trees stood up to 30 m above the drawn hillside and looked like tower blocks: now on the ground. Approach lights over the bay stand on proper frames. (to 02:47)
- A landed plane that has to stop on the runway keeps its whole way in: stays over four minutes 12 -> 7 in 160 simulated hours. (to 02:50)
- Red gate lines share a corner instead of crossing at Terminal 2. (to 02:51)
- A keyboard run of Last Call ended in a crash: two departures told to line up from both sides ran into each other, on the game's own advice. Now the second waits for the first, nobody starts a takeoff into a plane ahead, and the advice knows. (to 03:00)
- New check (tools/reckless.ts): a player giving random orders. 79 crashes in 240 shifts, most without any warning, as planes pulled out in front of takeoffs. Pilots now look first: 6 in 480, no errors. (to 03:10)
- The Tower view looks a little along the field: depth, Terminal 1 beside the list, jets in front. Masts moved away from parked planes (now tested); strip labels are never cut off. (to 03:14)
- New check (tools/learn.mjs): a beginner who does only what the lesson says, at 1440, 1000 and 390 wide. On a phone the lessons vanished after the first taxi order; fixed. Each lesson now names its plane, says tap or click, and one shows the speed button. (to 03:22)
- An arrival within a mile of the one ahead breaks off by itself, and crews brake for anything in their way. Random orders now end in 1% of shifts, all but one a takeoff cleared with a plane still on the runway; no taxiway contact in 25 simulated hours of normal play. (to 03:49)
- Ground across Harbor Drive and between the hangars redrawn from the picture; fuller trees. (to 03:49)
- The opening view's ground, the runway's east end and the landing-light glow cleaned up; fuller trees to the west. (to 03:54)
- Tyre tracks and drips on the gate stands. (to 03:56)
- Outside review of the last hour: 9 findings worth acting on, all fixed with tests (two planes lining up could lock each other out or touch wings; 'Runway is yours' with a stopped plane on it; a crossing racing a takeoff; a held plane told to cross; a changed route losing its hold line). Random orders: 1 crash in 486 shifts. (to 04:23)
- New title picture, just after sunset with the ramp lights on; 'Start here' on First Light until a score exists. (to 04:25)
- Taxiways B, C, D, J and the east end of A were thinner than the lines planes follow, so wheels ran over the green edge; now at least 12.5 m of pavement each side, with a test. Taxiway names and arrows painted before every junction. (to 04:29)
- Timeline: a callsign sits in the open part of its block, never half under another; wake tails go underneath. (to 04:32)
- A three-plane lock-up at B9 that could end a shift's traffic is gone (one run: 22 landings an hour, was 5); trouble in 100 simulated hours 18 -> 13. (to 04:36)
- Interface bug hunt by Codex: 10 findings, all fixed (hidden orders no longer answer to number keys, mute survives a restart, holding Space pauses once, voices stop on pause, replay stays in range and starts from the keyboard, bad saved data is ignored). Every notable moment on the results sheet can be clicked to watch it. (to 04:37)
- The bay is alive: sails, yachts, a ferry and a grey ship under way with wakes, lit at night. Hotels are cream with balconies, big roofs carry plant, night windows light whole rooms. (to 04:42)
- Floodlights are lamps with a glow, not white pills; no doubled taxiway lights. (to 04:44)
- Pavement: rounded inside corners, no slivers at the runway, an old square patch at B4 removed; the service road ends at the hangar instead of crossing a taxiway. (to 04:48)
- Ground rules, from a second outside hunt (6 real faults, all fixed with tests): late taxi routes no longer turn a landed plane back to the runway; departures wait for leave to cross; a takeoff cancelled at the line stays at the line; no pull-out in front of a plane cleared and spooling up; crossing only offered to the plane at the front; gate 41 no longer takes a plane that would touch gate 40. 0 crashes in 486 reckless shifts. (to 05:06)
- Eight more from the follow-up review, all fixed: changing the exit asks for a new route, no braking when a route comes late, planes that have just left keep their way when the runway turns, extend and turn-in no longer hold up new arrivals, one long breach is one close call, no buttons that do nothing. 0 crashes in 648 reckless shifts, 0 ground contacts in 39 hours. (to 05:17)
- Interface, after an outside player's critique: advice above the buttons, nothing unsafe highlighted, line-up highlighted when it is the thing to do; tags on planes waiting to push; leader lines with an outline and a dot; key numbers drawn as keys, hidden on phones; results fit the page, say why the shift ended, and explain the marks; the title says what you do. (to 05:47)
- Realism, after an outside artist's critique: soft contact shadows under everything on the ramp, lamp light with a direction at night, a darker night, shore lights reflected in the bay, patched asphalt between the taxiways with a crisp edge, real shrubs and boulders, planting round the tower and windows up its shaft, turnarounds at different stages. (to 05:55)
- Second critique: closed tyre backs, round shadows under people, marina boats that keep clear of quays and each other, blinds in the tower's offices, downtown lit floor by floor, relaid concrete, 7,900 hedge shrubs mapped from the picture north of the runway. (to 06:02)
- Cargo ramp redrawn (old asphalt, concrete lanes, freighters on them), a chain-link fence and equipment yard behind the east ramp, a worn garage roof, soft shadows under every nearby car. (to 06:14)
- Play critique by Codex: all 8 findings held. Card advice used to get arrivals sent around (76 blamed in 72 shifts, now 18, nearly all arrival behind arrival; 0 in the four timed shifts, held by a test). Speed control taught at 0:18. Last Call ends at the curfew, fog brings heavies, wind turns at 4 min, Open Shift's End shift keeps the score, a route picked on final stays, a tight-gap bonus no longer precedes a penalty. (to 06:38)
- Follow-up by the same critic: every timed shift now beats its target by following the card. Fixed: Open Shift kept running behind its results; heavies already lined up are offered an immediate; the ribbon draws the takeoff the card advises; the lesson outlines only what is safe; nobody pushes after 23:26; waiting costs at most 30 per wait and is shown in the results; neighbours no longer push at the same moment (0 contacts in 39 h). The advice test now also looks only every 3 and 5 s. (to 06:49)
- Final checks. Fixed on the way: two planes locked for good beside gate 48 in very long Open Shifts (found with 72 three-hour shifts, now none); a chosen exit with someone stopped in it; the exit lesson comes before the takeoff lesson; an old preview server had been serving a stale build, so load figures were measured again: ready in 1.8 to 2.6 s on this Mac, about 12 MB for the title. Safari's engine draws the game with its liveries. (to 07:32)
- Last look round: shadows now meet what casts them (the depth offset had been 2.4 m), leafier trees near the terminals, plinths under roof units, Harbor Drive park redrawn. 48 more three-hour open shifts: no lock-ups. All five timed shifts played by mouse on the final code, 107 tests. (to 07:43)
