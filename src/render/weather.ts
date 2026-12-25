// Sun, sky, light, haze, fog and wet ground for a time of day and the weather of the moment.
import type { Shade } from './scatter.ts';
import { DEPTH, type Fit, fitShadow } from './shadowFit.ts';
import { ATL, SFO } from './site.ts';
import { Color, DepthFormat, DepthTexture, DirectionalLight, GreaterEqualCompare, HemisphereLight, LessEqualCompare, LinearFilter, type Matrix4, type PerspectiveCamera, RedFormat, type Scene, UnsignedIntType, Vector3, type WebGLRenderer, WebGLRenderTarget } from 'three';
import { BEARING } from '../sim/network.ts';
import { LATITUDE } from './site.ts';
import type { Sky as Look } from '../sim/weather.ts';
import type { Conditions } from './sky/conditions.ts';
import { type Lighting, lightingFor } from './sky/lighting.ts';
import { type Sky, type SkyLook, createSky } from './sky/sky.ts';
import { shared } from './shared.ts';

const LAT = (LATITUDE * Math.PI) / 180;
const RUNWAY_BEARING = BEARING;
/** A day in mid October: declination, and solar noon by the clock (daylight time). */
const DECLINATION = (-8.5 * Math.PI) / 180;
const NOON = 12 + 35 / 60;

/** Degrees above the horizon and compass bearing. */
export function sunAt(seconds: number, declination = DECLINATION, noon = NOON): { azimuth: number; elevation: number } {
  const h = ((seconds / 3600 - noon) * 15 * Math.PI) / 180;
  const up = Math.asin(Math.sin(LAT) * Math.sin(declination) + Math.cos(LAT) * Math.cos(declination) * Math.cos(h));
  const az = Math.atan2(-Math.cos(declination) * Math.sin(h), Math.sin(declination) * Math.cos(LAT) - Math.cos(declination) * Math.sin(LAT) * Math.cos(h));
  return { azimuth: ((az * 180) / Math.PI + 360) % 360, elevation: (up * 180) / Math.PI };
}
/** A bearing and height as a direction in the runway's frame. */
export function towards(azimuth: number, elevation: number, out = new Vector3()): Vector3 {
  const a = ((azimuth - RUNWAY_BEARING) * Math.PI) / 180, e = (elevation * Math.PI) / 180;
  return out.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
}

/** As three would make it, but with one byte a grain, not four, for the colour that comes with it and that nobody reads. */
function shadowMap(size: number, reversed: boolean): WebGLRenderTarget {
  const t = new WebGLRenderTarget(size, size, { format: RedFormat }), d = new DepthTexture(size, size, UnsignedIntType); d.name = '.shadowMap'; d.format = DepthFormat;
  d.compareFunction = reversed ? GreaterEqualCompare : LessEqualCompare; d.minFilter = d.magFilter = LinearFilter; t.depthTexture = d; return t;
}
const step = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How much of the sun a cloud cover takes: hardly any up to half of it, all of it when it is closed. */
const closed = (cloud: number): number => (cloud < 0.75 ? 0.35 * step(0.5, 0.75, cloud) : 0.35 + 0.5 * step(0.75, 0.9, cloud));
/** Mist is only in the air; from here on it lies on the field as fog. */
const lies = (fog: number): number => step(0.12, 0.6, fog);
/** Of a new sky, what the eye would notice. */
const differs = (a: Look, b: Look): boolean => Math.abs(a.cloud - b.cloud) > 0.012 || Math.abs(a.fog - b.fog) > 0.012 || Math.abs(a.rain - b.rain) > 0.02;
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
export class Weather {
  readonly key = new DirectionalLight(0xffffff, 3);
  readonly fill = new HemisphereLight(0xffffff, 0x777766, 0.5);
  readonly sky: Sky;
  lighting!: Lighting;
  private readonly renderer: WebGLRenderer; private readonly scene: Scene;
  private lastElevation = 999; private now: Look;
  private readonly keyWay = new Vector3(); private readonly rays = CORNERS.map(() => new Vector3()); private fit: Fit | null = null;
  /** Where the shadow of a thing one metre tall ends. */
  get cast(): { x: number; z: number } { const w = this.keyWay, long = this.key.shadow.intensity < 0.01 ? 0 : Math.min(12, Math.hypot(w.x, w.z) / Math.max(0.02, w.y)) / (Math.hypot(w.x, w.z) || 1); return { x: -w.x * long, z: -w.z * long }; }

  constructor(renderer: WebGLRenderer, scene: Scene, now: Look, clock: number) {
    this.renderer = renderer; this.scene = scene; this.now = now;
    this.sky = createSky(renderer, shared.uNoise.value, this.look(clock));
    shared.uSkyMap.value = this.sky.lookup;
    scene.add(this.sky.dome, this.key, this.key.target, this.fill);
    scene.environment = this.sky.environment;
    this.key.castShadow = true;
    const s = this.key.shadow; s.mapSize.set(2048, 2048); if (!renderer.shadowMap.enabled) return;
    // three does the rest only for a map it makes itself; and Safari draws nothing with one that is not on the card yet
    const reversed = renderer.state.buffers.depth.getReversed(), map = shadowMap(2048, reversed); s.map = map; renderer.initRenderTarget(map); Object.assign(s.camera, { _reversedDepth: reversed }); s.camera.updateProjectionMatrix();
  }
  conditions(): Conditions {
    const { fog, cloud, rain } = this.now, far = 60000 * (1500 / 60000) ** lies(fog) * (1 - 0.8 * Math.min(1, rain));
    return { overcast: closed(cloud), fog, cumulus: Math.min(0.62, cloud), cirrus: 0.35 * (1 - step(0.7, 0.85, cloud)), rain, extinction: 3 / far, tint: 'water' };
  }
  private look(clock: number): SkyLook {
    const c = this.conditions(), sun = sunAt(clock), moon = { ...sunAt(clock - 8.2 * 3600, 0.2), fraction: 0.8 };
    this.lighting = lightingFor({ sun, moon, conditions: c, minutes: (clock / 60) % 1440 });
    this.lastElevation = sun.elevation;
    return { sun: towards(sun.azimuth, sun.elevation), moon: towards(moon.azimuth, moon.elevation), moonFraction: moon.fraction, lighting: this.lighting, cumulus: c.cumulus, cirrus: c.cirrus, extinction: lies(c.fog) > 0 || c.rain > 0 ? c.extinction : 0, fogHeightM: 90, fog: c.fog * 0.75 * lies(c.fog) };
  }
  use(now: Look, clock: number): void {
    this.now = now;
    this.sky.set(this.look(clock), true); this.sky.work(true); this.apply();
    this.scene.environment = this.sky.environment;
  }
  update(now: Look, wet: number, clock: number, dt: number, focus: Vector3, reach: number, camera: PerspectiveCamera): void {
    shared.uWet.value = wet;
    if (Math.abs(sunAt(clock).elevation - this.lastElevation) > 0.12 || differs(now, this.now)) { this.now = now; this.sky.set(this.look(clock), true); this.apply(); }
    this.sky.work();
    shared.uShade.value.x -= dt * 7; shared.uShade.value.y += dt * 3; // with the wind off the ocean
    this.sky.drift.x += dt * 0.0006; this.sky.drift.y += dt * 0.0003;
    // the shadow map lies over the ground in view, finer near by
    const k = this.key.shadow, c = camera, e = c.matrixWorld.elements, x = -e[8]! + e[4]!, z = -e[10]! + e[6]!, l = Math.hypot(x, z) || 1, eye = c.position; // ahead, or up the screen when looking straight down
    const rays = CORNERS.map(([u, v], i) => this.rays[i]!.set(u!, v!, 0.5).unproject(c).sub(eye).normalize());
    const fit = fitShadow(eye, rays, { x: x / l, z: z / l }, this.keyWay, reach + Math.hypot(focus.x - eye.x, focus.z - eye.z), k.mapSize.x, this.renderer.state.buffers.depth.getReversed());
    this.fit = fit; k.normalBias = Math.max(0.05, fit.fine); k.bias = -Math.max(0.05, fit.fine * 0.7) / DEPTH; k.camera.userData = fit;
    this.key.position.copy(this.keyWay).multiplyScalar(3000); this.key.target.position.set(0, 0, 0); k.camera.position.copy(this.key.position); k.camera.lookAt(0, 0, 0); k.camera.updateMatrixWorld();
    k.camera.projectionMatrix.set(...(fit.to as Parameters<Matrix4['set']>)).multiply(k.camera.matrixWorld);
  }
  /** How the finished picture is made: see finish.ts. */
  get finish(): { glow: number; over: number; rim: number } { const l = this.lighting; return { glow: l.bloom.intensity, over: l.bloom.threshold, rim: 0.32 + 0.2 * l.dark }; }
  /** What stands where its shadow could fall on the map; nothing when there is none. */
  get shade(): Shade { return this.key.shadow.intensity < 0.01 ? () => false : this.fit?.shade ?? (() => true); }
  private apply(): void {
    const l = this.lighting, f = shared;
    this.key.color.setRGB(...l.key.colour); this.key.intensity = l.key.intensity; this.key.shadow.intensity = l.shadowStrength;
    towards(l.key.azimuth, l.key.elevation, this.keyWay);
    this.fill.color.setRGB(...l.fill.sky); this.fill.groundColor.setRGB(...l.fill.ground); this.fill.intensity = l.fill.intensity * (1 + 0.35 * l.dark); // the eye adapts: the field stays readable at night, but no more than that: the lamps should do the work
    this.scene.environmentIntensity = l.envIntensity * 0.75;
    this.renderer.toneMappingExposure = l.exposure;
    f.uDark.value = l.dark; f.uWindows.value = l.windows; f.uLampGain.value = l.flood;
    f.uFogColour.value.copy(new Color().setRGB(...l.air.fogColour));
    const { fog, cloud, rain } = this.now, thick = lies(fog);
    const c = this.conditions(), low = Math.min(1, Math.max(0, (this.lastElevation - 4) / 14)); f.uShade.value.z = 0.3 + 0.3 * c.cumulus; f.uShade.value.w = 0.5 * low * Math.min(1, c.cumulus / 0.2) * (1 - step(0.4, 0.8, c.overcast)) * (1 - thick);
    f.uVeil.value = Math.max(thick, step(0.5, 0.85, cloud)); // no sparkle on the water from a sun nobody can see
    f.uFog.value.set(0.0021 * fog * thick, 75);
    f.uHaze.value = (SFO ? 4.2e-5 : ATL ? 3.4e-5 : 2.6e-5) + cloud * 1.8e-5 + rain * 2.4e-4 + fog * 6e-5; // the Bay is hazier than San Diego's shore
  }
}
