// Physical sky: single Rayleigh and Mie scattering baked into a lat-long table, again
// whenever the sun or weather moves on. The same table lights the scene, draws the sky and
// colours the haze, so the horizon always matches. A new bake is spread over several
// frames and then swapped in whole.
import {
  BackSide, Color, DataTexture, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, Mesh, OrthographicCamera,
  PMREMGenerator, PlaneGeometry, RepeatWrapping, ShaderMaterial, SphereGeometry, Texture, Vector2, Vector3, Vector4,
  WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import type { Lighting } from './lighting.ts';
import { smooth } from './ramp.ts';
import { DOME_FRAGMENT, DOME_VERTEX, ENVIRONMENT_FRAGMENT, QUAD_VERTEX, SCATTER } from './skyShaders.ts';

export { SKY_LOOKUP } from './skyShaders.ts';

const WIDTH = 512;
const HEIGHT = 256;
/** Strips the scattering bake is split into, one a frame. */
const STRIPS = 8;

export interface SkyLook {
  sun: Vector3; // the true direction of the sun, below the horizon at night
  moon: Vector3;
  moonFraction: number;
  lighting: Lighting;
  cumulus: number;
  cirrus: number;
  extinction: number; // fog and haze, per metre
  fogHeightM: number;
  fog: number;
}

export interface Sky {
  readonly version: number;
  readonly clouds: boolean;
  lookup: Texture;
  dome: Mesh;
  environment: Texture;
  /** Lightning: which way, and how bright; updated in place. */
  flash: Vector4;
  /** The sun's direction, updated in place. */
  sun: Vector3;
  /** How far the wind has carried the cloud pattern; whoever keeps the time moves it. */
  drift: Vector2;
  /** Take a new look: clouds change at once, the baked sky follows over the next frames. */
  set(look: SkyLook, rebake: boolean): void;
  /** Do a share of any bake in progress; `all` finishes it now. True when the sky changed. */
  work(all?: boolean): boolean;
}

/** The noise level at which a cumulus layer covering this share of the sky begins. */
export const cumulusLevels = (cover: number): [number, number] => {
  // 0.42, a fair day, gives the levels the sky was first approved with; the last traces of
  // cloud start above anything the noise reaches, so that cover comes and goes without a step
  const from = 0.708 - 0.4 * cover + 0.36 * Math.max(0, 1 - cover / 0.12);
  return [from, from + 0.22 - 0.08 * Math.max(0, cover - 0.42)];
};

const target = (width: number, height: number) => {
  const t = new WebGLRenderTarget(width, height, {
    type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter,
  });
  t.texture.wrapS = RepeatWrapping;
  return t;
};

function uniformsFor(noise: DataTexture, lookup: Texture, sun: Vector3, drift: Vector2) {
  return {
    dome: {
      uSky: { value: lookup }, uNoise: { value: noise }, uSun: { value: sun }, uSunColour: { value: new Color() },
      uMoon: { value: new Vector3(0, -1, 0) }, uMoonLight: { value: new Vector2() },
      uCloudLit: { value: new Color() }, uCloudShade: { value: new Color() }, uCumulus: { value: new Vector2(2, 2.1) },
      uCirrus: { value: 0 }, uVeil: { value: 0 }, uOvercast: { value: 0 }, uDrift: { value: drift }, uStars: { value: 0 },
      uClearView: { value: 1 }, uFlash: { value: new Vector4() }, uGround: { value: new Color() },
    },
    bake: {
      uSun: { value: new Vector3() }, uGain: { value: 1 }, uMarine: { value: 1 }, uNight: { value: new Color() },
      uGlow: { value: new Color() }, uOvercast: { value: 0 }, uOvercastColour: { value: new Color() },
      uFogColour: { value: new Color() }, uFog: { value: new Vector2() },
    },
  };
}

type Uniforms = ReturnType<typeof uniformsFor>;

/** Set the dome's live uniforms: these show on the very next frame. */
function dress({ dome }: Uniforms, look: SkyLook): void {
  const { lighting: light } = look;
  dome.uMoon.value.copy(look.moon);
  dome.uMoonLight.value.set(look.moonFraction, smooth(0.02, -0.12, look.sun.y) * 1.5 + 0.12);
  dome.uCloudLit.value.setRGB(...light.cloud.lit);
  dome.uCloudShade.value.setRGB(...light.cloud.shade);
  dome.uCumulus.value.set(...cumulusLevels(look.cumulus));
  dome.uCirrus.value = look.cirrus * 0.97;
  dome.uVeil.value = light.cloud.veil;
  dome.uOvercast.value = light.sky.overcast;
  dome.uStars.value = light.stars;
  dome.uClearView.value = 1 - 0.92 * look.fog;
  // the sun's disc and the glow around it take the colour of its light
  const strength = smooth(-0.03, 0.02, look.sun.y);
  const low = smooth(0.3, 0.02, look.sun.y);
  dome.uSunColour.value.setRGB(1.0, 0.86 - 0.34 * low, 0.62 - 0.42 * low).multiplyScalar(strength);
  const day = smooth(-0.1, 0.35, look.sun.y);
  dome.uGround.value.setRGB(0.0105 + 0.15 * day, 0.0085 + 0.137 * day, 0.007 + 0.113 * day);
}

function prepare({ bake }: Uniforms, look: SkyLook): void {
  const { sky, air } = look.lighting;
  bake.uSun.value.copy(look.sun);
  bake.uGain.value = sky.gain;
  bake.uMarine.value = sky.marine;
  bake.uNight.value.setRGB(...sky.night);
  bake.uGlow.value.setRGB(...sky.glow);
  bake.uOvercast.value = sky.overcast;
  bake.uOvercastColour.value.setRGB(...sky.overcastColour);
  bake.uFogColour.value.setRGB(...air.fogColour);
  bake.uFog.value.set(look.extinction, look.fogHeightM);
}

/** The first look is baked at once, so nothing is ever drawn under an empty sky. */
export function createSky(renderer: WebGLRenderer, noise: DataTexture, first: SkyLook): Sky {
  const sun = first.sun.clone();
  const front = target(WIDTH, HEIGHT);
  const back = target(WIDTH, HEIGHT);
  const unrolled = target(WIDTH * 2, HEIGHT * 2);
  unrolled.texture.mapping = EquirectangularReflectionMapping;
  const drift = new Vector2();
  const uniforms = uniformsFor(noise, front.texture, sun, drift);

  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = (fragmentShader: string, values: Record<string, { value: unknown }>) => new ShaderMaterial({
    uniforms: values, vertexShader: QUAD_VERTEX, fragmentShader, depthTest: false, depthWrite: false,
  });
  const scatter = material(SCATTER, uniforms.bake);
  const copy = material('uniform sampler2D uFrom; varying vec2 vUv; void main(){ gl_FragColor = texture2D(uFrom, vUv); }',
    { uFrom: { value: back.texture } });
  const environmentPass = material(ENVIRONMENT_FRAGMENT, uniforms.dome);
  const draw = (pass: ShaderMaterial, into: WebGLRenderTarget) => {
    const previous = renderer.getRenderTarget();
    quad.material = pass;
    renderer.setRenderTarget(into);
    renderer.render(quad, flat);
    renderer.setRenderTarget(previous);
  };

  const dome = new Mesh(new SphereGeometry(1, 48, 24), new ShaderMaterial({
    uniforms: uniforms.dome, vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, side: BackSide, depthWrite: false,
  }));
  dome.frustumCulled = false;
  // Reject sky samples behind depth-writing terrain before evaluating clouds.
  // Pavement and paint follow, including the overlays that write no depth.
  dome.renderOrder = -2.5;

  const pmrem = new PMREMGenerator(renderer);
  let environment: ReturnType<PMREMGenerator['fromEquirectangular']> | null = null;
  const filter = () => { environment = pmrem.fromEquirectangular(unrolled.texture, environment); };

  let version = 0;
  const steps: (() => void)[] = [
    ...Array.from({ length: STRIPS }, (_, i) => () => {
      back.scissorTest = true;
      back.scissor.set(0, (i * HEIGHT) / STRIPS, WIDTH, HEIGHT / STRIPS);
      draw(scatter, back);
    }),
    () => { draw(copy, front); version++; },
    () => draw(environmentPass, unrolled),
    filter,
  ];
  let at = steps.length; // nothing in progress
  let wanted: SkyLook | null = null;
  let current = first;

  const set = (look: SkyLook, rebake: boolean) => {
    version++;
    current = look;
    sun.copy(look.sun);
    dress(uniforms, look);
    if (rebake) wanted = look;
  };
  const work = (all = false) => {
    let changed = false;
    do {
      if (at === steps.length) {
        if (!wanted) return changed;
        prepare(uniforms, wanted);
        wanted = null;
        at = 0;
      }
      steps[at++]!();
      // The sky changes when copied forward, the light on surfaces when the environment is filtered.
      changed ||= at === STRIPS + 1 || at === steps.length;
    } while (all && (at < steps.length || wanted));
    return changed;
  };
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    // Every strip was lost, even those completed in an interrupted bake.
    // Refill the lookup and environment before haze or materials can sample them.
    at = steps.length;
    wanted = current;
    work(true);
  });
  set(first, true);
  work(true);

  return {
    get version() { return version; },
    get clouds() { return current.cumulus > 0 || current.cirrus > 0 || current.lighting.sky.overcast > 0; },
    lookup: front.texture, dome, flash: uniforms.dome.uFlash.value, environment: environment!.texture, sun, drift, set, work,
  };
}
