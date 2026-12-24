// Sun, sky, light, haze and fog for a time of day at San Diego.
import { type Shade, shade } from './scatter.ts';
import { SFO } from './site.ts';
import { Color, DepthFormat, DepthTexture, DirectionalLight, GreaterEqualCompare, HemisphereLight, LessEqualCompare, LinearFilter, type PerspectiveCamera, RedFormat, type Scene, UnsignedIntType, Vector3, type WebGLRenderer, WebGLRenderTarget } from 'three';
import { BEARING } from '../sim/network.ts';
import { LATITUDE } from './site.ts';
import type { Scenario } from '../sim/scenario.ts';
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
export class Weather {
  readonly key = new DirectionalLight(0xffffff, 3);
  readonly fill = new HemisphereLight(0xffffff, 0x777766, 0.5);
  readonly sky: Sky;
  lighting!: Lighting;
  private readonly renderer: WebGLRenderer; private readonly scene: Scene;
  private lastElevation = 999; private scenario: Scenario;
  private readonly keyWay = new Vector3();
  /** Where the shadow of a thing one metre tall ends. */
  get cast(): { x: number; z: number } { const w = this.keyWay, long = this.key.shadow.intensity < 0.01 ? 0 : Math.min(12, Math.hypot(w.x, w.z) / Math.max(0.02, w.y)) / (Math.hypot(w.x, w.z) || 1); return { x: -w.x * long, z: -w.z * long }; }

  constructor(renderer: WebGLRenderer, scene: Scene, scenario: Scenario) {
    this.renderer = renderer; this.scene = scene; this.scenario = scenario;
    this.sky = createSky(renderer, shared.uNoise.value, this.look(scenario.start));
    shared.uSkyMap.value = this.sky.lookup;
    scene.add(this.sky.dome, this.key, this.key.target, this.fill);
    scene.environment = this.sky.environment;
    this.key.castShadow = true;
    const s = this.key.shadow; s.mapSize.set(2048, 2048); s.camera.near = 100; s.camera.far = 6000; s.bias = -0.0004; s.normalBias = 0.6; if (!renderer.shadowMap.enabled) return;
    // three does the rest only for a map it makes itself; and Safari draws nothing with one that is not on the card yet
    const reversed = renderer.state.buffers.depth.getReversed(), map = shadowMap(2048, reversed); s.map = map; renderer.initRenderTarget(map); Object.assign(s.camera, { _reversedDepth: reversed }); s.camera.updateProjectionMatrix();
  }
  conditions(): Conditions {
    const { fog, cloud } = this.scenario;
    return { overcast: cloud > 0.8 ? 0.85 : cloud > 0.55 ? 0.35 : 0, fog, cumulus: Math.min(0.62, cloud), cirrus: cloud < 0.8 ? 0.35 : 0, rain: 0, extinction: 3 / (fog > 0.5 ? 1500 : 60000), tint: 'water' };
  }
  private look(clock: number): SkyLook {
    const c = this.conditions(), sun = sunAt(clock), moon = { ...sunAt(clock - 8.2 * 3600, 0.2), fraction: 0.8 };
    this.lighting = lightingFor({ sun, moon, conditions: c, minutes: (clock / 60) % 1440 });
    this.lastElevation = sun.elevation;
    return { sun: towards(sun.azimuth, sun.elevation), moon: towards(moon.azimuth, moon.elevation), moonFraction: moon.fraction, lighting: this.lighting, cumulus: c.cumulus, cirrus: c.cirrus, extinction: c.fog > 0.5 ? c.extinction : 0, fogHeightM: 90, fog: c.fog > 0.5 ? c.fog * 0.75 : 0 };
  }
  use(scenario: Scenario, clock: number): void {
    this.scenario = scenario;
    this.sky.set(this.look(clock), true); this.sky.work(true); this.apply();
    this.scene.environment = this.sky.environment;
  }
  update(clock: number, dt: number, focus: Vector3, reach: number, camera: PerspectiveCamera): void {
    if (Math.abs(sunAt(clock).elevation - this.lastElevation) > 0.12) { this.sky.set(this.look(clock), true); this.apply(); }
    this.sky.work();
    this.sky.drift.x += dt * 0.0006; this.sky.drift.y += dt * 0.0003;
    // the shadow map follows what is being looked at, in whole texels so edges do not crawl
    const s = this.key.shadow, texel = (reach * 2) / s.mapSize.x;
    if (Math.abs(s.camera.right - reach) > reach * 0.02) { s.camera.left = s.camera.bottom = -reach; s.camera.right = s.camera.top = reach; s.camera.near = Math.max(100, 3000 - reach * 1.5 - 300); s.camera.far = 3300 + reach * 1.5; s.camera.updateProjectionMatrix(); s.normalBias = Math.max(0.1, texel * 0.9); s.bias = -Math.max(0.12, texel * 0.5) / (s.camera.far - s.camera.near); } // held to centimetres near by, or shadows part from what casts them
    const t = this.key.target.position; t.set(Math.round(focus.x / texel / 8) * texel * 8, 0, Math.round(focus.z / texel / 8) * texel * 8);
    this.key.position.copy(t).addScaledVector(this.keyWay, 3000);
    void camera;
  }
  /** What stands where its shadow could fall on the map; nothing when there is none. */
  get shade(): Shade { return this.key.shadow.intensity < 0.01 ? () => false : shade(this.key.target.position, this.keyWay, this.key.shadow.camera.right); }
  private apply(): void {
    const l = this.lighting, f = shared;
    this.key.color.setRGB(...l.key.colour); this.key.intensity = l.key.intensity; this.key.shadow.intensity = l.shadowStrength;
    towards(l.key.azimuth, l.key.elevation, this.keyWay);
    this.fill.color.setRGB(...l.fill.sky); this.fill.groundColor.setRGB(...l.fill.ground); this.fill.intensity = l.fill.intensity * (1 + 0.35 * l.dark); // the eye adapts: the field stays readable at night, but no more than that: the lamps should do the work
    this.scene.environmentIntensity = l.envIntensity * 0.75;
    this.renderer.toneMappingExposure = l.exposure;
    f.uDark.value = l.dark; f.uWindows.value = l.windows; f.uLampGain.value = l.flood;
    f.uFogColour.value.copy(new Color().setRGB(...l.air.fogColour));
    const thick = this.scenario.fog, { cloud } = this.scenario;
    f.uVeil.value = thick > 0.5 || cloud > 0.8 ? 1 : cloud > 0.55 ? 0.5 : 0; // no sparkle on the water from a sun nobody can see
    f.uFog.value.set(thick > 0.5 ? 0.0021 * thick : 0, 75);
    f.uHaze.value = (SFO ? 4.2e-5 : 2.6e-5) + this.scenario.cloud * 1.8e-5; // the Bay is hazier than San Diego's shore
  }
}
