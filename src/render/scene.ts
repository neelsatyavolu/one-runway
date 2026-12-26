// The 3D airport. Draws a Game; never changes it.
import { freeze } from './quiet.ts';
import { FieldPaint, fetchPaint } from './paintSfo.ts';
import { Trains } from './trains.ts';
import { viaducts } from './viaducts.ts';
import { repeating, share as joinCorners } from './share.ts';
import { bulky, slim } from './slim.ts';
import { Structures, fetchStructures } from './structures.ts';
import { carParks } from './carParks.ts';
import { boulders } from './bank.ts';
import { streets } from './sideStreets.ts';
import { homes, yardTrees } from './homes.ts';
import { type Mesh, type Object3D, CustomToneMapping, PCFShadowMap, NoColorSpace, PerspectiveCamera, SRGBColorSpace, Scene, type Texture, Vector3, WebGLRenderer } from 'three';
import type { P2 } from '../sim/geom.ts';
import type { Sky } from '../sim/weather.ts';
import type { World } from '../sim/world.ts';
import type { CameraMode, Shown, Spot, View } from '../view.ts';
import { Cameras } from './cameras.ts';
import { eyes } from '../sim/tow.ts';
import { useCurve } from './curve.ts';
import { Finish } from './finish.ts';
import { Fleet } from './fleet.ts';
import { get } from './early.ts';
import { Rest } from './rest.ts';
import { BRISK } from '../beat.ts';
import type { KeptGround } from './keptGround.ts';
import { landMesh, picture } from './land.ts';
import { AirfieldLights, MAST_GAP, approachFrames, mastMesh } from './lights.ts';
import { marks } from './marks.ts';
import { RouteLines } from './route.ts';
import { fence, fenceLine } from './fence.ts';
import { dryGround, harbour } from './harbour.ts';
import { Sailing } from './sailing.ts';
import { Service } from './service.ts';
import { Smoke } from './smoke.ts';
import { fetchTown } from './town.ts';
import { shared } from './shared.ts';
import { Cars, type Lot, park } from './cars.ts';
import { cargo, storage } from './cargo.ts';
import { clearOfWings, paved } from './clear.ts';
import { PLAZA_OUTLINE, PLAZA_STAIRS, PLAZA_TOP, VERGE, plaza, plazaCars, plazaLamps, verge } from './plaza.ts';
import { YARD_LOTS, YARD_ROADS, yard, TOWER_BEDS, towerBed } from './yard.ts';
import { PALMS, landside, underRoofs } from './landside.ts';
import { newRoads, offRoads } from './roads.ts';
import { LAMP_HEIGHT, lampPosts, lightStreets, streetLamps } from './streets.ts';
import { cityMesh, seated } from './buildings.ts';
import { ATL, MIDDLE, SFO, SURVEYED, TOWER, WORLD } from './site.ts';
import { type Orbit, block } from './rig.ts';
import { apron } from './apron.ts';
import { JetBridges } from './bridges.ts';
import { Packer } from './compress.ts';
import { CAR_PARK, ROOF_LAMPS, solids, terminalMesh } from './terminals.ts';
import { Pace, ratioAt, STEPS } from './pace.ts';
import { Pourer } from './pour.ts';
import { portalMesh, portals } from './portals.ts';
import { Parcel } from './parcels.ts';
import { type Scatter, sides, sight, swept } from './scatter.ts';
import { shed } from './shed.ts';
import { stores } from './stores.ts';
import { grove } from './grove.ts';
import { setPixels } from './thin.ts';
import { KeptScene, solid } from './keptScene.ts';
import { beds, hedges, northern, trees } from './trees.ts';
import type { Box } from '../ui/layout.ts';
import { Weather } from './weather.ts';
import { Lightning } from './lightning.ts';
import { Rain } from './rain.ts';
import { heading } from '../sim/network.ts'; import { SOUTH } from './stored.ts';

export type Quality = 'high' | 'medium' | 'low';
/** Nearer than this, a plane never comes to a gate or leaves it by itself in view: metres. */
const SEEN_FROM = 700;
/** Cars and carts on the screen, as if something went by at this many metres a second. */
const CARS_COUNT_AS = 5;
const FIRST = ATL ? ['b739', 'b712', 'a321', 'a21n', 'b752', 'b738', 'bcs1', 'crj9'] : SFO ? ['b739', 'b39m', 'b738', 'a320', 'a21n', 'e75l', 'b77w', 'b789'] : ['b737', 'b738', 'b38m', 'b739', 'b39m', 'a320', 'a321', 'a21n'];

/** Ground of the new Terminal 1, where the picture still shows the old one. */
const loop = (x: number, z: number) => x > 738 && x < 880 && z > 512 && z + (x - 230) * 0.289 < 812; // inside the ramp that climbs to the car park
const onSite = (x: number, z: number) => x > 520 && x < 2090 && z > 128 && z < 516;
/** Around the airport the picture is too coarse for a road, so every one is laid as a surface. */
const around = (x: number, z: number) => Math.hypot(x - MIDDLE[0], z - MIDDLE[1]) < 6600;

/** Terminal 1's car park roof. */
const LOTS: readonly Lot[] = [...YARD_LOTS, { x: 884, z: 515, y: 13.4, bays: 152, rows: 5, pitch: 2.7, row: 17, full: 0.62 }];

/** Lit by masts of its own. */
const apronOrKerb = (x: number, z: number): boolean => ATL ? x > -900 && x < 3250 && z > -640 && z < 2400 : SFO ? x > 420 && x < 3700 && z > -700 && z < 900 && !(x > 930 && x < 1420 && z > 720) : x > -60 && x < 2930 && z > -200 && z < (x < 1560 ? 505 : 200);
/** A missing file must fail here, where there is something to fall back on. */
export class Airport implements View {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(50, 1, 5, 70000);
  readonly cameras: Cameras;
  readonly fleet: Fleet;
  readonly weather: Weather;
  /** Where the scene is drawn first when the picture gets its finish; null when it goes straight to the screen. */
  private readonly finish: Finish | null = null;
  private height: (x: number, z: number) => number = () => 0;
  private bridges!: JetBridges;
  private tower: Object3D | null = null; private built: Structures | null = null;
  private cars: Cars | null = null; private sailing: Sailing | null = null; private trains: Trains | null = null;
  private lights: AirfieldLights | null = null;
  private readonly routes = new RouteLines(); private scatters: Scatter[] = []; private parcels: Parcel[] = [];
  private spots = new Map<string, Spot>();
  private world: World | null = null;
  private tick = 0;
  private service!: Service;
  private readonly smoke = new Smoke(this.scene); private readonly rain: Rain; private readonly lightning: Lightning;
  private readonly v = new Vector3(); private readonly w = new Vector3(); private readonly front = new Vector3();

  /** Made for a small computer: plainer, with fewer things and smaller pictures. */
  private readonly light: boolean; /** Called once, when a computer that got the whole scene cannot keep up with it. */ onSlow: (() => void) | null = null; private slow = 0;
  private constructor(stage: HTMLElement, quality: Quality) {
    this.light = quality === 'low'; this.rain = new Rain(this.scene, this.light ? 2500 : 7000);
    this.rung = quality === 'low' ? 3 : quality === 'medium' ? 1 : 0;
    const rich = quality !== 'low' && !matchMedia('(pointer: coarse)').matches; useCurve();
    this.renderer = new WebGLRenderer({ antialias: !rich, depth: !rich, powerPreference: 'high-performance', reversedDepthBuffer: true });
    const r = this.renderer; this.packer = new Packer(r); this.pour = new Pourer(r, this.packer);
    r.shadowMap.enabled = quality !== 'low'; r.shadowMap.type = PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = CustomToneMapping;
    if (rich) this.finish = new Finish(r.state.buffers.depth.getReversed());
    stage.replaceChildren(r.domElement);
    this.weather = new Weather(r, this.scene, { cloud: 0.35, fog: 0, rain: 0, wind: 9, gust: 0 }, 12 * 3600);
    this.fleet = new Fleet(this.scene, Math.min(8, r.capabilities.getMaxAnisotropy()), this.pour, !this.light && !matchMedia('(pointer: coarse)').matches);
    eyes.seen = (x, z) => { const p = new Vector3(x, 5, z), near = p.distanceTo(this.camera.position) < SEEN_FROM; p.project(this.camera); return near && p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1; };
    this.cameras = new Cameras(this.camera, r.domElement); this.cameras.listen(document.getElementById('labels')!); this.lightning = new Lightning(this.scene, this.weather.sky.flash, this.cameras.calm);
    this.resize();
  }
  private paint: FieldPaint | null = null; private readonly packer: Packer; private readonly pour: Pourer; private ground: KeptGround | null = null; private picture: KeptScene | null = null;
  static async create(stage: HTMLElement, quality: Quality, progress: (done: number, what: string) => void): Promise<Airport> {
    const a = new Airport(stage, quality), base = import.meta.env.BASE_URL, max = a.renderer.capabilities.getMaxAnisotropy();
    const movers = new Set(a.scene.children); // the sun, the sky and the smoke
    let done = 0; const step = <T>(p: Promise<T>): Promise<T> => p.then((v) => { progress(++done / (SURVEYED ? 15.7 : 11.7), `Rolling out ${ATL ? 'Atlanta' : SFO ? 'San Francisco' : 'San Diego'}`); return v; });
    const pic = (n: string, colour: boolean, grey = false) => step(picture(`${base}${n.startsWith('detail') ? 'world' : WORLD}/${n}.webp`, colour, max, grey));
    const [paint, wear, blocks, roofs, land, near, mid, far, mask, maskFar, field, detail, , { things: mapped, roads, homes: estate, streets: lanes, hedges: bushes = [], lots, rails = null }] = await Promise.all([
      SURVEYED ? step(fetchPaint(`${base}${WORLD}/paint.small.bin`)) : null, SURVEYED ? pic('wear.small', false) : undefined, SURVEYED ? step(fetchStructures(`${base}${WORLD}/buildings.bin`)) : null, SURVEYED ? pic('roofs.small', true) : null,
      step(get(`${base}${WORLD}/land.bin`).then((r) => r.arrayBuffer())), pic('near.small', true), pic('mid.small', true), pic('far.small', true), pic('mask', false, !SURVEYED), pic('mask-far', false, true), pic('field.small', false), pic('detail.small', false), step(a.fleet.load(FIRST, () => {})), step(fetchTown(`${base}${WORLD}/town.bin`)),
    ]);
    // built in slices, so the page stays alive and the bar keeps moving
    let slices = 0; const door = new MessageChannel(), rest = (): Promise<void> => { progress(1 - 0.08 * Math.exp(-++slices / 16), 'Setting up the field'); return new Promise((go) => { door.port1.onmessage = () => { go(); }; door.port2.postMessage(0); }); }; // a timer would wait 4 ms each time
    const share = (low: number, high: number) => (quality === 'low' ? low : high);
    const close = { value: near }, wide = { value: mid }, beyond = { value: far }, grain = { value: detail }, kinds = { value: field }, worn = wear && { value: wear }; // begun with small pictures, so the airport opens sooner; the sharp ones take their place below
    await rest(); const { mesh, height, kept } = landMesh(land, { near: close, mid: wide, far: beyond, mask, maskFar, field: kinds, wear: worn, detail: grain }, quality === 'low');
    const things = seated({ ...mapped, buildings: [...mapped.buildings, ...estate.blocks.map((b) => ({ ...b, y: 0, k: 1 }))] }, height);
    await rest(); const built = blocks && roofs ? (a.built = new Structures(blocks.tiles, roofs)) : terminalMesh(); a.tower = built.tower;
    a.cameras.setBlocks([...solids(), ...(SURVEYED ? [] : [block(PLAZA_OUTLINE, PLAZA_TOP), ...PLAZA_STAIRS.map((o) => block(o, 16.1)), block([[1310, -408], [1370, -408], [1370, -290], [1300, -290]], 13), block([[1393, -344], [1440, -344], [1440, -304], [1393, -304]], 8.6)]), ...things.buildings.filter((b) => b.h > 3 && Math.hypot(b.p[0]! - TOWER.x, b.p[1]! - TOWER.z) > (SURVEYED ? 12 : 40)).map((b) => { const p: [number, number][] = []; for (let k = 0; k < b.p.length; k += 2) p.push([b.p[k]!, b.p[k + 1]!]); return block(p, b.y + b.h); })]);
    await rest(); const lotsIn = carParks(lots, height, quality === 'low' ? 0.4 : 1);
    await rest(); a.bridges = new JetBridges(); await rest(); a.service = new Service();
    a.height = height; a.ground = kept; a.scene.add(mesh, lotsIn.ground);
    await rest(); a.scene.add(cityMesh(things, close, wide, quality === 'low'), streets(lanes, height), ...(mapped.drives ? [streets(mapped.drives.map((d) => d.p), height, 4.4, 4)] : []));
    await rest(); a.scene.add('group' in built ? built.group : built.mesh, built.tower, a.bridges.group, a.routes.group, a.service.group, mastMesh(), approachFrames(), apron(), ...marks(max)); if (paint) { a.paint = new FieldPaint(paint); a.scene.add(a.paint.mesh); }
    await rest(); const { piers, boats } = harbour(things.piers, share(0.4, 1), dryGround(height, things.buildings)); a.scene.add(piers);
    const outer = (x: number, z: number) => (x > 1330 && z > 215 && z < 420), clear = offRoads(roads, outer, 2), walls = dryGround(() => -9, things.buildings);
    await rest(); a.cars = new Cars(roads, height, share(0.4, 1), SURVEYED ? [] : [...park(LOTS), ...underRoofs(things.buildings), ...plazaCars()]); a.scene.add(a.cars.group);
    await rest(); a.scene.add(newRoads(roads, around, height)); if (rails) { a.trains = new Trains(rails, height); movers.add(a.trains.group); a.scene.add(viaducts(rails, height), a.trains.group); } if (!SURVEYED) a.scene.add(portalMesh(portals(roads, CAR_PARK)), newRoads(YARD_ROADS, () => true, height));
    await rest(); if (!SURVEYED) a.scene.add(yard(), cargo(), storage((x, z) => outer(x, z) && !paved(x, z) && clear(x, z) && !walls(x, z)), fence(fenceLine(outer, (x, z) => clear(x, z) && !walls(x, z))), plaza(), landside(things.buildings));
    await rest(); const planted = SURVEYED ? [] : [...beds((x, z) => onSite(x, z) && !paved(x, z) && clearOfWings(x, z, 2), offRoads(roads, onSite, 2), [640, 374, 1700, 506], share(150, 520)), ...beds(verge, offRoads(roads, verge, 2), VERGE, share(90, 420)), ...beds(loop, offRoads(roads, loop, 2), [738, 512, 886, 672], share(40, 170)), ...beds(towerBed, offRoads(YARD_ROADS, towerBed, 2.5), TOWER_BEDS, share(24, 80))];
    const wild = SURVEYED ? northern([...things.trees, ...yardTrees(estate, height)]) : null; await rest(); a.scatters = [...homes(estate, height, share(0.5, 1)), ...boats, ...lotsIn.cars, ...(SURVEYED ? stores(things.stores ?? [], height, share(0.4, 1)) : []), ...(SURVEYED ? [...grove([...(things.grove ?? []), ...wild!.pines], height, share(0.6, 1)), ...(things.wood ? grove(things.wood, height, share(0.5, 1), true) : []), boulders(things.banks ?? [], height, share(0.5, 1))] : [hedges(bushes, height, share(0.5, 1))]), ...trees(wild ? wild.round : [...things.trees, ...yardTrees(estate, height)], SURVEYED ? [] : PALMS, share(0.35, 1), ATL ? 2 : wild ? 0.96 : undefined), ...planted]; a.scene.add(...a.scatters.map((s) => s.group));
    await rest(); const lamps = streetLamps(roads, height, apronOrKerb, share(80, 46)); lightStreets(lamps); const posts = lampPosts(lamps); a.scatters.push(posts); a.scene.add(posts.group);
    a.sailing = new Sailing(); a.scene.add(a.sailing.group); for (const o of a.scene.children) if (!movers.has(o) && o !== a.sailing.group && o !== a.routes.group) freeze(o);
    let since = performance.now(); const each = async <T>(all: readonly T[], work: (one: T) => void): Promise<void> => { for (const one of all) { if (performance.now() - since > 7) { await rest(); since = performance.now(); } work(one); } }; // as much as a frame has room for at a time
    await each(repeating(a.scene), joinCorners); await each(bulky(a.scene), slim); a.scene.updateMatrixWorld(); a.parcels = []; await each([mesh, ...a.scene.children.filter((o) => !movers.has(o) && o !== mesh && o !== a.sailing!.group && o !== a.routes.group).flatMap((o) => { const l: Mesh[] = []; o.traverse((m) => { if ('isMesh' in m) l.push(m as Mesh); }); return l; })], (m) => { const p = Parcel.of(m, m === mesh ? 1 : 3); if (p) a.parcels.push(p); });
    const deckLamps = Array.from({ length: (lots.lamps?.length ?? 0) / 3 }, (_, i) => [lots.lamps![i * 3]! / 10, lots.lamps![i * 3 + 1]! / 10, lots.lamps![i * 3 + 2]! / 10] as [number, number, number]);
    a.lights = new AirfieldLights(a.scene, [...lamps, ...(SURVEYED ? [] : plazaLamps()), ...(SURVEYED ? deckLamps : ROOF_LAMPS.map(([x, z]) => [x, 20.4, z] as const)).map(([x, y, z]) => ({ x, y: y - LAMP_HEIGHT, z, ax: 0, az: 0, fast: false }))], deckLamps, things.buildings.filter((b) => b.h > 70).map((b) => ({ x: b.p[0]!, y: b.y + b.h + 8, z: b.p[1]! })));
    // pictures to the graphics card one at a time, and every shader made ready, before anything is drawn: later it would show as a stumble
    for (const t of [near, mid, far, mask, maskFar, field, detail, ...(wear ? [wear] : []), ...(roofs ? [roofs] : [])]) { await rest(); a.renderer.initTexture(t); }
    for (const t of [near, mid, far, ...(roofs ? [roofs] : [])]) { await rest(); a.packer.pack(t); }
    { a.picture = new KeptScene(a.renderer, a.scene, a.camera, a.scene.children.filter((o) => o !== mesh && !movers.has(o) && ![a.bridges.group, a.service.group, a.cars!.group, a.sailing!.group, a.routes.group].some((g) => g === o) && !('isLight' in o) && !('isPoints' in o) && solid(o)), a.finish?.scene ?? null); a.camera.layers.enableAll(); }
    const cool = a.fleet.warm(a.scene); a.routes.set([[0, 0], [9, 0]], [], 0); a.finish?.begin(a.renderer); await a.renderer.compileAsync(a.scene, a.camera); a.renderer.setRenderTarget(null); cool(); a.routes.set(null, [], 0); await a.finish?.prepare(a.renderer, a.camera); await a.picture.prepare(a.renderer, a.camera);
    await each(a.scene.children.filter((o) => !movers.has(o) && o !== a.sailing!.group && o !== a.routes.group), (o) => shed(o));
    a.ground.prepare(a.renderer, a.scene, a.camera, a.finish?.scene ?? null); door.port1.close(); progress(1, 'Ready');
    const sharpen = (n: string, to: { value: Texture }, colour = true): Promise<void> => a.pour.load(`${base}${n === 'detail' ? 'world' : WORLD}/${n}.webp`, colour ? SRGBColorSpace : NoColorSpace, max).then((t) => { to.value.dispose(); to.value = t; kept.forget(); a.picture?.forget(); a.rest.wake(); }, (e: unknown) => console.warn('the small picture stays', e));
    const late = (e: unknown): void => console.warn('the finest parts stay away', e), frame = (): Promise<unknown> => new Promise(requestAnimationFrame), { paint: lines, built: buildings } = a;
    // the thin parts of the buildings and the small marks on the ground, a little in each frame
    const thin = async (): Promise<void> => {
      if (a.light) return;
      if (buildings && blocks) for (const [i, t] of (await blocks.whole(`${base}${WORLD}/buildings.fine.bin`)).entries()) { shed(buildings.refine(i, t)); if (i % 6 === 5) { a.rest.wake(); await frame(); } }
      a.rest.wake();
    };
    const plain = async (): Promise<void> => { if (!buildings || !blocks) return; for (const m of buildings.distant(await blocks.distant(`${base}${WORLD}/buildings.far.bin`))) { shed(m); if (a.picture) m.layers.set(1); } a.from = ''; a.picture?.forget(); a.rest.wake(); };
    const marked = async (): Promise<void> => { if (!lines) return; lines.use(await fetchPaint(`${base}${WORLD}/paint.bin`)); shed(lines.mesh); a.rest.wake(); };
    const finest = (): Promise<void> => sharpen('detail', grain, false).then(() => sharpen('far', beyond)).then(() => (matchMedia('(pointer: coarse)').matches ? undefined : sharpen('mid', wide)));
    void plain().catch(late).then(thin).catch(late).then(() => { void marked().catch(late); return sharpen('field', kinds, false); }).then(() => (worn && !a.light ? sharpen('wear', worn, false) : undefined)).then(() => sharpen('near', close)).then(() => (a.built ? sharpen('roofs', a.built.sheet) : undefined)).then(() => (a.light ? undefined : finest()));
    return a;
  }

  get mode(): CameraMode { return this.cameras.mode; }
  setSky(now: Sky, clock: number): void { this.weather.use(now, clock); }
  setQuality(q: Quality | 'auto'): void { this.auto = q === 'auto'; this.rung = q === 'auto' ? (this.light ? 2 : this.best) : { high: 0, medium: 1, low: 3 }[q]; this.pace = new Pace(); this.resize(); }
  private readonly best = matchMedia('(pointer: coarse)').matches ? 1 : 0; private auto = false; private pace = new Pace(); private rung = 0;
  private readonly rest = new Rest(); private lit: readonly P2[] | null = null;
  private ease(dt: number): void {
    if (!this.auto || document.hidden || this.brisk <= BRISK) return; const to = Math.min(STEPS.length - 1, Math.max(this.best, this.rung + this.pace.feed(dt, this.rung > this.best)));
    if (!this.light && this.rung > 2 && this.onSlow && (this.slow += Math.min(dt, 0.2)) > 12) { this.onSlow(); this.onSlow = null; }
    if (to !== this.rung) { this.rung = to; this.resize(); }
  }
  /** Every frame near by, where a plane's shadow must keep up with it; every other one from further off. */
  private shade(): void {
    const m = this.renderer.shadowMap; if (!m.enabled) return;
    const every = (this.cameras.reach < 1000 ? 1 : 2) + (this.rung > 1 ? 1 : 0), dark = this.weather.key.shadow.intensity < 0.01;
    m.needsUpdate = this.tick % (dark ? 60 : every) === 0;
  }
  resize(): void {
    this.rest.wake();
    this.renderer.setPixelRatio(ratioAt(this.rung, devicePixelRatio)); this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    // on a phone the strips cover the lower half: aim at the middle of what is left
    if (innerWidth <= 560) this.camera.setViewOffset(innerWidth, innerHeight, 0, Math.round(innerHeight * 0.15), innerWidth, innerHeight); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  setRoutes(on: readonly P2[] | null, others: readonly (readonly P2[])[], from = 0): void { if (on !== this.lit) this.rest.wake(); this.lit = on; this.routes.set(on, others, from); }

  draw(game: Shown, dt: number): void {
    const w = game.seen, c = this.camera;
    if (!game.paused && !game.done) this.ease(dt); // while it stands still, few frames are meant to come
    if (w !== this.world) { this.world = w; SOUTH?.begin(); this.fleet.dispose(); this.smoke.clear(); this.setSky(w.sky, w.clock); }
    this.tick++;
    shared.uTime.value += game.paused ? 0 : dt;
    if (!game.selected && this.chosen && !game.done) this.cameras.release(); this.chosen = game.selected; // letting go of a plane lets go of the camera too
    this.cameras.update(w, dt, this.height);
    const q = c.quaternion, at = c.position; if (this.rest.idle(game.paused && !this.fleet.busy, [at.x, at.y, at.z, q.x, q.y, q.z, q.w, c.fov, w.time])) return;
    MAST_GAP.value = this.cameras.mode === 'follow' ? this.cameras.kept.far * Math.cos(this.cameras.kept.tilt) * 0.92 : 0;
    this.weather.update(w.sky, w.wet, w.clock, dt, this.cameras.focus, this.cameras.reach, c);
    const pixels = innerHeight / (2 * Math.tan((c.fov * Math.PI) / 360));
    c.updateMatrixWorld(); const planes = sides(c); SOUTH?.update(w); const cast = this.renderer.shadowMap.enabled ? this.weather.cast : undefined; this.fleet.update(w, c.position, pixels, this.tick, STEPS[this.rung]!.detail, planes, cast ?? { x: 0, z: 0 });
    const moved = game.paused ? 0 : dt * game.speed;
    this.smoke.update(w, moved, pixels); const h = heading(w.end) + Math.PI, gale = w.sky.wind * 0.514 * (1 + w.sky.gust * 0.5); this.rain.update(w.sky.rain, [Math.cos(h) * gale, Math.sin(h) * gale], shared.uFogColour.value, this.renderer.getPixelRatio());
    const detail = pixels * STEPS[this.rung]!.detail, from = [...c.matrixWorld.elements, detail, cast?.x, cast?.z].join(), turned = from !== this.from; if (turned) { this.from = from; const shades = cast ? this.weather.shade : null; for (const s of this.scatters) s.update(planes, c.position, detail, cast, shades); for (const p of this.parcels) p.update(planes, cast ?? { x: 0, z: 0 }); }
    const ratio = this.renderer.getPixelRatio(); setPixels(pixels, ratio); this.paint?.update(planes, c.position, pixels); this.built?.update(c.position, pixels * ratio, STEPS[this.rung]!.detail, planes, cast ?? { x: 0, z: 0 });
    // what drives about is moved less often from further off, where a step is under a pixel, unless the view itself moves
    this.passed += moved; const reach = this.cameras.reach;
    if (turned || this.tick % (reach > 1000 ? 3 : this.light && reach > 200 ? 2 : 1) === 0) {
      const sees = sight(planes, c.position, detail, cast), t = this.passed; this.passed = 0; this.bridges.update(w, t, sees, this.light); this.service.update(w, t, (id) => this.fleet.has(id), sees);
      this.sailing?.update(t); this.trains?.update(t); this.cars?.update(t, c.position, pixels, ratio, planes);
    }
    if (this.tower) this.tower.visible = !this.cameras.inCab;
    this.lights?.update(w, this.fleet.crafts, pixels, ratio);
    const was = this.spots; this.placeSpots(w, pixels); this.quicken(was, turned, dt, pixels, w.sky.rain > 0, planes);
    const flash = this.lightning.update(w, game.paused ? 0 : dt, c.position);
    this.ground?.update(this.renderer, c); this.shade();
    this.picture?.update(this.renderer, this.scene, c, dt, this.staleAfter(w));
    this.finish?.begin(this.renderer); this.renderer.render(this.scene, c); this.finish?.end(this.renderer, c, { corner: this.rung > 1 ? 0 : 1, ...this.weather.finish, flash });
  }
  private from = ''; private passed = 0;
  /** Seconds a picture of what stands still may stand in for it. A plane going by throws its shadow on walls when the sun is low, and that must not go in steps. */
  private staleAfter(w: World): number {
    const dark = this.weather.key.shadow.intensity < 0.01, { x, z } = this.weather.cast; if (this.light || dark) return 2;
    return Math.hypot(x, z) > 1.8 && w.planes.some((p) => p.v > 0.3 && p.alt < 60 && this.spots.get(p.id)?.on) ? 0.1 : 0.5;
  }
  /** Fastest thing on the screen, in its pixels a second. What drives about near by counts for less: nobody follows it with the eye. */
  brisk = Infinity; get settled(): boolean { return this.rest.still; }
  private quicken(was: ReadonlyMap<string, Spot>, moved: boolean, dt: number, pixels: number, raining: boolean, planes: readonly number[][]): void {
    if ((moved && !this.cameras.idle) || raining || !(dt > 0)) { this.brisk = Infinity; return; }
    const ratio = this.renderer.getPixelRatio(); let most = (CARS_COUNT_AS * pixels * ratio) / this.cameras.reach;
    for (const [id, s] of this.spots) { const q = was.get(id); if (s.on) most = Math.max(most, q ? (Math.hypot(s.x - q.x, s.y - q.y) * ratio) / dt : Infinity); }
    if (SOUTH) most = Math.max(most, SOUTH.brisk((p) => swept(planes, p.x, p.alt, p.z, 30, 0, 0) ? (pixels * ratio) / 2 / this.camera.position.distanceTo(this.v.set(p.x, p.alt, p.z)) : 0));
    this.brisk = most;
  }
  private placeSpots(w: World, pixels: number): void {
    this.spots = new Map(); this.camera.getWorldDirection(this.front);
    for (const p of w.planes) {
      const back = p.type.length * 0.4, v = this.v.set(p.x - Math.cos(p.h) * back, p.alt + p.type.length * 0.1, p.z - Math.sin(p.h) * back);
      const near = v.distanceTo(this.camera.position), ahead = this.front.dot(this.w.copy(v).sub(this.camera.position)) > 0, size = (p.type.length * pixels) / near;
      v.project(this.camera);
      let sx = v.x, sy = v.y;
      if (!ahead) { const k = 1.4 / Math.max(Math.abs(sx), Math.abs(sy), 1e-6); sx *= -k; sy *= -k; } // behind: mirrored, and pushed off the edge
      const x = (sx * 0.5 + 0.5) * innerWidth, y = (0.5 - sy * 0.5) * innerHeight;
      this.spots.set(p.id, { x, y, near, size, on: ahead && x > 0 && x < innerWidth && y > 0 && y < innerHeight });
    }
  }
  private readonly later = new PerspectiveCamera();
  onScreen(points: readonly P2[]): [number, number][] {
    // while the camera is still on its way to a plane, where they will be once it is there
    const bound = this.cameras.bound, p = bound ? this.world?.plane(bound) : undefined, eye = p ? this.later : this.camera; if (p) this.cameras.ahead(p, eye);
    const out: [number, number][] = []; eye.getWorldDirection(this.front);
    for (const [x, z] of points) { const v = this.v.set(x, 0, z); if (this.front.dot(this.w.copy(v).sub(eye.position)) <= 0) continue; v.project(eye); out.push([(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]); }
    return out;
  }
  get kept(): Orbit { return this.cameras.kept; }
  recall(o: Orbit): void { this.cameras.recall(o); }
  spot(id: string): Spot | null { return this.spots.get(id) ?? null; }
  landing(id: string): Spot | null {
    const c = this.cameras, p = c.bound === id ? this.world?.plane(id) : undefined; if (!p) return null;
    const far = c.destination, size = (p.type.length * innerHeight) / (2 * Math.tan((c.destinationLens * Math.PI) / 360)) / far;
    return { x: innerWidth / 2, y: innerHeight * (innerWidth <= 560 ? 0.35 : 0.5), on: true, near: far, size };
  }
  pick(x: number, y: number): string | null {
    // forgiving: at least a fingertip round a small plane, and most of a big one
    let best: string | null = null, near = 1;
    for (const [id, s] of this.spots) { if (!s.on) continue; const d = Math.hypot(s.x - x, (s.y - y) * 1.35) / Math.max(26, s.size * 0.5); if (d < near) { near = d; best = id; } }
    return best;
  }
  setCamera(mode: CameraMode, plane: string | null = null): void { this.cameras.set(mode, plane); }
  goTo(x: number, y: number): void { this.cameras.goTo(x, y); }
  under(x: number, y: number): P2 | null { const g = this.cameras.ground(x, y); return g && [g.x, g.z]; }
  frame(points: readonly P2[], free: Box): void { this.cameras.frame(points, free); }
  look(x: number, z: number): void { this.cameras.show({ x, z }); }
  private chosen: string | null = null;
  release(): void { this.cameras.release(); }
  get following(): string | null { return this.cameras.following; }
  show(id: string): void { const p = this.world?.plane(id); if (p && p.alt <= 1) this.cameras.show(p); }
  /** Where the player's ears are, for the sound. */
  get ear(): { x: number; y: number; z: number; rx: number; rz: number; inside: boolean } {
    const e = this.camera.matrixWorld.elements, p = this.camera.position;
    return { x: p.x, y: p.y, z: p.z, rx: e[0]!, rz: e[2]!, inside: this.cameras.inCab };
  }
  dispose(): void { this.fleet.dispose(); this.finish?.dispose(); this.picture?.dispose(); this.renderer.dispose(); }
}
