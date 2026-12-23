# One Runway: night build, 12:00 AM to 8:00 AM, Wednesday 2026-12-23

What gets built is described in `PLAN-2.md`. This is the order and the clock. Nothing starts before you say go.

## Rules for the night

1. **Work runs until 8:00 AM.** If a block's work passes early, the rest of that block goes on its "keep improving"
   list. The next block does not start early, and the night does not end early.
2. **If a block runs over,** its unfinished items move to the 6:15 block. Nothing half-working stays in the game.
3. **Every block ends the same way:** tests, a build, a played shift, the 12 fixed viewpoints compared with the
   last block, then a local commit. Each block can be undone by itself.
4. **You will be asleep, so the four-gate sample does not wait for you.** I judge it against photos of the real
   terminal and go on. It gets its own commit, so you can reject the look in the morning.
5. **Local only.** No publishing, no pushing, no paid services, no edits to Flightline. Total downloads for textures
   stay under 300 MB.
6. Before starting: note the Claude usage left, save a tagged restore point, and keep the Mac awake (plugged in).
   If usage gets tight, finish and commit the current item, then resume when it allows.
7. Each block adds three lines to `NIGHT-LOG.md`: what changed, what was checked, what is still wrong.

## The clock

### 12:00 to 1:00  Camera
- Set up the 12 viewpoints and record today's frame time, load size and test coverage as the baseline.
- Pan, turn and zoom that work the same in every view; zoom from map to gate height; no clipping into buildings.
- Buttons for Tower, Terminal 1, Terminal 2, Runway, Map, Follow; three saved views of your own; touch and keys.
- **Passes when:** any gate is reachable in one move from any view, by mouse, touch and keyboard.
- *Keep improving:* smoothness, pan speed at each height, starting angles, a gentle glide when you let go.

### 1:00 to 2:15  Plane cards, tags, panels
- Card beside the plane with its calls and taxi routes; hover still draws the route.
- Tags for every moving plane on the ground; planes that need you stand out; pointers for those off screen.
- One folding list on the left. First Light, the lesson, rewritten for the new controls. `DESIGN.md` updated.
- **Passes when:** a full shift is played by clicking planes only, another by keyboard only, and no tag overlaps
  or hides with 25 planes at widths of 1440, 1000, 768 and 390.
- *Keep improving:* wording, click targets, crowded moments, colour-blind check, reduced motion.

### 2:15 to 3:15  Four gates of Terminal 1, finished completely
- Ground, wall, glass with a lit interior, roof overhang, jet bridges, vehicles, markings, by day and night.
- Sets the quality bar and the download and frame-time cost for everything after it.
- **Passes when:** it holds up from the ramp, the taxiway and the tower beside real photos.
- *Keep improving:* whatever looks least real in the closest view, one item at a time.

### 3:15 to 4:15  All ground surfaces
- Runway, taxiways, ramps, grass, roads, kerbs, painted markings, tyre marks, stains, blended edges.
- **Passes when:** no blank, blurry or jagged area shows from the 12 viewpoints.
- *Keep improving:* grass detail, service roads, wear where planes turn, the shoreline.

### 4:15 to 5:15  Terminals and airport buildings
- Rest of Terminal 1; Terminal 2 East and West; control tower; cargo, hangars, fire station; fences and lights.
- **Passes when:** each terminal is recognisable beside real photos, and stands match the gates in the game.
- *Keep improving:* rooftops, kerbside, signs, car parks.

### 5:15 to 6:15  Life, surroundings, planes, light
- Gate turnarounds with crew, bag carts, fuel and catering; more parked planes.
- Hotels, offices, downtown, trees, water. Reflections, soft contact shadows, night ramp lights, fog.
- Planes: moving reversers, better paint and glass, and a fresh look at touchdown, braking and turning.
- **Passes when:** no empty gate rows, no dotted boxes, and landings look right in slow motion.
- *Keep improving:* night first, then fog, then downtown.

### 6:15 to 7:15  How it plays, sounds and runs
- Unfinished items from earlier blocks.
- Play: taxi queues in Turnaround after 40 minutes; difficulty and targets re-tuned, because the new controls are faster.
- Sound: levels, engine layers and radio timing, by measurement only. I cannot hear it.
- Speed: Low, Medium and High settings; loading in stages; smaller first download.
- Code: split `world.ts` (884 lines), measure test coverage and fill the gaps in the rules and camera.
- **Passes when:** 60 fps at 1440p on this Mac, first load 40 MB or less, 100 simulated shifts with no new faults.
- *Keep improving:* the slowest viewpoint, then the least-tested rules.

### 7:15 to 8:00  Final check and report
- All six shifts played on the finished build, by day, night and fog; memory over repeated shifts; all four widths.
- An outside code review from another AI model, started at 7:15 so there is time to fix what it finds.
- No new features after 7:30: fixes only.
- README, credits, licences and pictures brought up to date.
- *Keep improving:* another pass over the 12 viewpoints, worst one first, until 8:00.

## What you get at 8:00 AM

A playable game on this Mac, before and after pictures of the 12 viewpoints, and a short report: what improved,
measured speed and size, what did not get done, and what needs your eyes and ears.

## If time runs short, cut in this order

Fire station and hangar detail, downtown detail, ramp crew, catering trucks. Never cut: camera, plane cards, tags,
ground, Terminal 1, or the final check.

## What a night cannot settle

- Whether it is fun, and how hard it should be. Only a person playing can say.
- Whether it sounds right.
- An exact copy of the terminals. They will resemble the real ones from public photos, without plans or scans.
