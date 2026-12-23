// The 3D airport. Draws a Game; never changes it.
import { type CarParks, carParks } from './carParks.ts';
import { streets } from './sideStreets.ts';
import { homes, type Homes, yardTrees } from './homes.ts';
import { type Mesh, ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { P2 } from '../sim/geom.ts';
import { SCENARIOS } from '../sim/scenario.ts';
import type { Scenario } from '../sim/scenario.ts';
import type { World } from '../sim/world.ts';
import type { CameraMode, Shown, Spot, View } from '../view.ts';
import { Cameras } from './cameras.ts';
import { Fleet } from './fleet.ts';
import { landMesh, picture } from './land.ts';
import { AirfieldLights, MAST_GAP, approachFrames, mastMesh } from './lights.ts';
import { marks } from './marks.ts';
import { RouteLines } from './route.ts';
import { fence, fenceLine } from './fence.ts';
import { dryGround, harbour } from './harbour.ts';
import { Sailing } from './sailing.ts';
import { Service } from './service.ts';
import { Smoke } from './smoke.ts';
import { shared } from './shared.ts';
import { Cars, type Lot, park } from './cars.ts';
import { cargo, storage } from './cargo.ts';
import { clearOfWings, paved } from './clear.ts';
import { PLAZA_OUTLINE, PLAZA_STAIRS, PLAZA_TOP, VERGE, plaza, plazaCars, plazaLamps, verge } from './plaza.ts';
import { YARD_LOTS, YARD_ROADS, yard, TOWER_BEDS, towerBed } from './yard.ts';
import { PALMS, landside, underRoofs } from './landside.ts';
import { type Road, newRoads, offRoads } from './roads.ts';
import { LAMP_HEIGHT, lampPosts, lightStreets, streetLamps } from './streets.ts';
import { type Things, cityMesh, seated } from './buildings.ts';
import { type Orbit, block } from './rig.ts';
import { apron } from './apron.ts';
import { JetBridges } from './bridges.ts';
import { ROOF_LAMPS, solids, terminalMesh } from './terminals.ts';
import { beds, hedges, trees } from './trees.ts';
import type { Box } from '../ui/layout.ts';
import { Weather } from './weather.ts';

export type Quality = 'high' | 'medium' | 'low';
const FIRST = ['b737', 'b738', 'b38m', 'b739', 'b39m', 'a320', 'a321', 'a21n'];

/** Ground of the new Terminal 1, where the picture still shows the old one. */
const loop = (x: number, z: number) => x > 738 && x < 880 && z > 512 && z + (x - 230) * 0.289 < 812; // inside the ramp that climbs to the car park
const onSite = (x: number, z: number) => x > 520 && x < 2090 && z > 128 && z < 516;
/** Around the airport the picture is too coarse for a road, so every one is laid as a surface. */
const around = (x: number, z: number) => Math.hypot(x - 1400, z) < 6600;

/** Terminal 1's car park roof. */
const LOTS: readonly Lot[] = [...YARD_LOTS, { x: 884, z: 515, y: 13.4, bays: 152, rows: 5, pitch: 2.7, row: 17, full: 0.62 }];

/** Lit by masts of its own. */
const apronOrKerb = (x: number, z: number): boolean => x > -60 && x < 2930 && z > -200 && z < (x < 1560 ? 505 : 200);
/** A missing file must fail here, where there is something to fall back on. */
const found = <T>(r: Response): Promise<T> => { if (!r.ok) throw new Error(`${r.url}: ${r.status}`); return r.json() as Promise<T>; };
export class Airport implements View {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(50, 1, 5, 70000);
  readonly cameras: Cameras;
  readonly fleet: Fleet;
  readonly weather: Weather;
  private height: (x: number, z: number) => number = () => 0;
  private readonly bridges = new JetBridges();
  private tower: Mesh | null = null;
  private cars: Cars | null = null; private sailing: Sailing | null = null;
  private lights: AirfieldLights | null = null;
  private readonly routes = new RouteLines();
  private spots = new Map<string, Spot>();
  private world: World | null = null;
  private tick = 0;
  private readonly service = new Service();
  private readonly smoke = new Smoke(this.scene);
  private readonly v = new Vector3(); private readonly w = new Vector3(); private readonly front = new Vector3();
  private quality: Quality;

  private constructor(stage: HTMLElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance', reversedDepthBuffer: true });
    const r = this.renderer;
    r.shadowMap.enabled = quality !== 'low'; r.shadowMap.type = PCFShadowMap; r.toneMapping = ACESFilmicToneMapping;
    stage.replaceChildren(r.domElement);
    this.weather = new Weather(r, this.scene, SCENARIOS[1]!);
    this.fleet = new Fleet(this.scene, r.capabilities.getMaxAnisotropy());
    this.cameras = new Cameras(this.camera, r.domElement); this.cameras.listen(document.getElementById('labels')!);
    this.resize();
  }
  static async create(stage: HTMLElement, quality: Quality, progress: (done: number, what: string) => void): Promise<Airport> {
    const a = new Airport(stage, quality), base = import.meta.env.BASE_URL, max = a.renderer.capabilities.getMaxAnisotropy();
    let done = 0; const step = <T>(p: Promise<T>): Promise<T> => p.then((v) => { progress(++done / 16, 'Rolling out San Diego'); return v; });
    const pic = (n: string, colour: boolean) => step(picture(`${base}world/${n}.webp`, colour, max));
    const [land, near, mid, far, mask, maskFar, field, detail, , mapped, roads, estate, lanes, bushes, lots] = await Promise.all([
      step(fetch(`${base}world/land.bin`).then((r) => r.arrayBuffer())), pic('near', true), pic('mid', true), pic('far', true), pic('mask', false), pic('mask-far', false), pic('field', false), pic('detail', false), step(a.fleet.load(FIRST, () => {})), step(fetch(`${base}world/things.json`).then((r) => r.json() as Promise<Things>)), step(fetch(`${base}world/roads.json`).then((r) => found<Road[]>(r)).catch((): Road[] => [])),
      step(fetch(`${base}world/homes.json`).then((r) => found<Homes>(r)).catch((): Homes => ({ homes: [], blocks: [], trees: [] }))),
      step(fetch(`${base}world/streets.json`).then((r) => found<number[][]>(r)).catch((): number[][] => [])),
      step(fetch(`${base}world/hedges.json`).then((r) => found<number[]>(r)).catch((): number[] => [])),
      step(fetch(`${base}world/lots.json`).then((r) => found<CarParks>(r)).catch((): CarParks => ({ lots: [], cars: [] }))),
    ]);
    const { mesh, height } = landMesh(land, { near, mid, far, mask, maskFar, field, detail });
    const things = seated(mapped, height);
    const built = terminalMesh(); a.tower = built.tower;
    a.cameras.setBlocks([...solids(), block(PLAZA_OUTLINE, PLAZA_TOP), ...PLAZA_STAIRS.map((o) => block(o, 16.1)), block([[1310, -408], [1370, -408], [1370, -290], [1300, -290]], 13), block([[1393, -344], [1440, -344], [1440, -304], [1393, -304]], 8.6), ...things.buildings.filter((b) => b.h > 3 && Math.hypot(b.p[0]! - 1497, b.p[1]! + 358) > 40).map((b) => { const p: [number, number][] = []; for (let k = 0; k < b.p.length; k += 2) p.push([b.p[k]!, b.p[k + 1]!]); return block(p, b.y + b.h); })]);
    a.height = height; a.scene.add(mesh, cityMesh({ ...things, buildings: [...things.buildings, ...estate.blocks.map((b) => ({ ...b, y: height(b.p[0]!, b.p[1]!), k: 1 }))] }, near, mid), streets(lanes, height), carParks(lots, height, quality === 'low' ? 0.4 : 1), homes(estate, height, quality === 'low' ? 0.5 : 1), built.mesh, built.tower, a.bridges.group, a.routes.group, a.service.group, ...harbour(things.piers, quality === 'low' ? 0.4 : 1, dryGround(height, things.buildings)), hedges(bushes, height, quality === 'low' ? 0.5 : 1), mastMesh(), approachFrames(), apron(), ...marks(max), ...trees([...things.trees, ...yardTrees(estate, height)], PALMS, quality === 'low' ? 0.35 : 1));
    const outer = (x: number, z: number) => (x > 1330 && z > 215 && z < 420), clear = offRoads(roads, outer, 2), walls = dryGround(() => -9, things.buildings);
    a.cars = new Cars(roads, height, quality === 'low' ? 0.4 : 1, [...park(LOTS), ...underRoofs(things.buildings), ...plazaCars()]); a.scene.add(a.cars.group, newRoads(roads, around, height), newRoads(YARD_ROADS, () => true, height), yard(), cargo(), storage((x, z) => outer(x, z) && !paved(x, z) && clear(x, z) && !walls(x, z)), fence(fenceLine(outer, (x, z) => clear(x, z) && !walls(x, z))), plaza(), landside(things.buildings), ...beds((x, z) => onSite(x, z) && !paved(x, z) && clearOfWings(x, z, 2), offRoads(roads, onSite, 2), [640, 374, 1700, 506], quality === 'low' ? 150 : 520), ...beds(verge, offRoads(roads, verge, 2), VERGE, quality === 'low' ? 90 : 420), ...beds(loop, offRoads(roads, loop, 2), [738, 512, 886, 672], quality === 'low' ? 40 : 170), ...beds(towerBed, offRoads(YARD_ROADS, towerBed, 2.5), TOWER_BEDS, quality === 'low' ? 24 : 80));
    const lamps = streetLamps(roads, height, apronOrKerb, quality === 'low' ? 80 : 46); lightStreets(lamps); a.scene.add(lampPosts(lamps));
    a.sailing = new Sailing(); a.scene.add(a.sailing.group);
    a.lights = new AirfieldLights(a.scene, [...lamps, ...plazaLamps(), ...ROOF_LAMPS.map(([x, z]) => ({ x, y: 20.4 - LAMP_HEIGHT, z, ax: 0, az: 0, fast: false }))], things.buildings.filter((b) => b.h > 70).map((b) => ({ x: b.p[0]!, y: b.y + b.h + 8, z: b.p[1]! })));
    progress(1, 'Ready');
    return a;
  }

  get mode(): CameraMode { return this.cameras.mode; }
  setScenario(s: Scenario, clock: number): void { this.weather.use(s, clock); }
  setQuality(q: Quality | 'auto'): void { this.auto = q === 'auto'; if (q !== 'auto') { this.quality = q; this.resize(); } }
  /** On automatic, drops the sharpness when frames come slowly. */
  private auto = false; private slow = 0; private settled = 0;
  private pace(dt: number): void {
    if (!this.auto || dt > 0.25 || document.hidden) return;
    this.settled += dt; if (this.settled < 6) return;
    this.slow = this.slow * 0.98 + dt * 0.02;
    if (this.slow > 1 / 38 && this.quality !== 'low') { this.quality = this.quality === 'high' ? 'medium' : 'low'; this.settled = 0; this.slow = 0; this.resize(); }
  }
  resize(): void {
    const cap = { high: 2, medium: 1.5, low: 1 }[this.quality];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, cap)); this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    // on a phone the strips cover the lower half: aim at the middle of what is left
    if (innerWidth <= 560) this.camera.setViewOffset(innerWidth, innerHeight, 0, Math.round(innerHeight * 0.15), innerWidth, innerHeight); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  setRoutes(on: readonly P2[] | null, others: readonly (readonly P2[])[]): void { this.routes.set(on, others, this.camera.position.distanceTo(this.cameras.focus)); }

  draw(game: Shown, dt: number): void {
    const w = game.seen, c = this.camera;
    this.pace(dt);
    if (w !== this.world) { this.world = w; this.fleet.dispose(); this.smoke.clear(); this.setScenario(w.scenario, w.clock); }
    this.tick++;
    shared.uTime.value += game.paused ? 0 : dt;
    this.cameras.follow(game.selected); if (!game.selected && this.chosen) this.cameras.release(); this.chosen = game.selected; // letting go of a plane lets go of the camera too
    this.cameras.update(w, dt, this.height); MAST_GAP.value = this.cameras.mode === 'follow' ? this.cameras.kept.far * Math.cos(this.cameras.kept.tilt) * 0.92 : 0;
    this.weather.update(w.clock, dt, this.cameras.focus, this.cameras.reach, c);
    const pixels = innerHeight / (2 * Math.tan((c.fov * Math.PI) / 360));
    this.fleet.update(w, c.position, pixels, this.tick, this.quality === 'low' ? 0.6 : 1);
    const moved = game.paused ? 0 : dt * game.speed;
    this.bridges.update(w, moved); this.service.update(w, moved, (t) => this.fleet.has(t)); this.smoke.update(w, moved, pixels); this.sailing?.update(moved); this.cars?.update(moved, c.position, pixels, this.renderer.getPixelRatio());
    if (this.tower) this.tower.visible = !this.cameras.inCab;
    this.lights?.update(w, this.fleet.crafts, pixels, this.renderer.getPixelRatio());
    c.updateMatrixWorld();
    this.placeSpots(w, pixels);
    this.renderer.render(this.scene, c);
  }
  private placeSpots(w: World, pixels: number): void {
    this.spots.clear(); this.camera.getWorldDirection(this.front);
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
  onScreen(points: readonly P2[]): [number, number][] {
    const out: [number, number][] = []; this.camera.getWorldDirection(this.front);
    for (const [x, z] of points) { const v = this.v.set(x, 0, z); if (this.front.dot(this.w.copy(v).sub(this.camera.position)) <= 0) continue; v.project(this.camera); out.push([(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]); }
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
  frame(points: readonly P2[], free: Box): void { this.cameras.frame(points, free); }
  look(x: number, z: number): void { this.cameras.show({ id: '', x, z, alt: 0 }); }
  private chosen: string | null = null;
  release(): void { this.cameras.release(); }
  show(id: string): void { const p = this.world?.plane(id); if (p) this.cameras.show(p); }
  /** Where the player's ears are, for the sound. */
  get ear(): { x: number; y: number; z: number; rx: number; rz: number; inside: boolean } {
    const e = this.camera.matrixWorld.elements, p = this.camera.position;
    return { x: p.x, y: p.y, z: p.z, rx: e[0]!, rz: e[2]!, inside: this.cameras.inCab };
  }
  dispose(): void { this.fleet.dispose(); this.renderer.dispose(); }
}
