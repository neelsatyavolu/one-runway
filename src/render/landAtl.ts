// Atlanta's ground: pale concrete with dark asphalt along its edges, and the green grass of the aerial photograph between.
// Runs in place of the San Diego part of land.ts, with the same names around it; the paving's own code is San Francisco's.
import { PAVED, RUNWAYS } from './landSfo.ts';

/** Lamps in the town, and how far a point lies inside the airport's own ground. */
export const ATL_LAMPS = { town: 'vWorld.x < -950. || vWorld.x > 3300. || vWorld.z < -760. || vWorld.z > 2500.', inside: 'min(min(vWorld.x + 930., 3200. - vWorld.x), min(vWorld.z + 640., 2400. - vWorld.z))' };

export const ATL_COLOR = /* glsl */ `
  vec2 p = vWorld.xz;
  vec2 un = inside(p, uNearR), um = inside(p, uMidR), uf = inside(p, uFieldR);
  float inNear = within(un), inMid = within(um), inField = within(uf);
  vec2 dx = dFdx(p), dy = dFdy(p);
  float wide = max(max(abs(dx.x), abs(dy.x)), max(abs(dx.y), abs(dy.y))) * 1.4; /*GRAIN*/
  vec4 f = vec4(0.), worn = vec4(0.); if (inField > 0.) { vec2 fx = dx / uFieldR.zw, fy = dy / uFieldR.zw; f = textureGrad(uField, uf, fx, fy); worn = textureGrad(uWear, uf, fx, fy); }
  float edge = (f.r * 255. - 128.) / 8.;
  bool covered = inField >= 1. && edge > 3. + wide;
  float n1 = texture2D(uNoise, p / 3.1).r - .5, n2 = texture2D(uNoise, p.yx / 23. + .3).b - .5, n3 = texture2D(uNoise, p / 170.).g - .5;
  gGrain = textureLod(uDetail, vec2(.5), 12.).rgb * 2.; if (wide < 5.) gGrain = mix(grain(p), gGrain, smoothstep(2.5, 5., wide));
  vec3 c = vec3(0.); gGloss = 0.; gPave = 0.; gWater = 0.;
  if (!covered) {
    if (inNear < 1.) { c = texture2D(uFar, inside(p, uFarR)).rgb; if (inMid > 0.) c = mix(c, textureGrad(uMid, um, dx / uMidR.zw, dy / uMidR.zw).rgb, inMid); }
    if (inNear > 0.) c = mix(c, textureGrad(uNear, un, dx / uNearR.zw, dy / uNearR.zw).rgb, inNear);
    // what the picture shows as a soft green or a soft brown, close up: tufts, and strips left by the mower
    float light = dot(c, vec3(.3, .5, .2)), green = smoothstep(.0, .03, c.g - max(c.r * .96, c.b)), dry = smoothstep(.012, .05, min(c.r, c.g) - c.b), grass = max(green, dry) * (1. - smoothstep(.26, .36, light)), near = shown(.25);
    float tuft = 0., clump = 0., mown = 0.; // looked up only where they are seen
    if (grass * near > 0.) { tuft = texture2D(uNoise, p / .8).r * .6 + texture2D(uNoise, p.yx / 4.7).b * .4; clump = texture2D(uNoise, p / 11.).b * .6 + texture2D(uNoise, p.yx / 41.).g * .4; }
    vec3 eye = vWorld - cameraPosition; float low = 1. - smoothstep(.05, .3, -eye.y / length(eye)); // woods seen aslant hide the roofs and roads between them
    c = mix(c, vec3(.026, .04, .018), (1. - inNear) * .62 * low * smoothstep(2500., 6000., length(eye)));
    if (grass * shown(5.) > 0.) mown = texture2D(uNoise, vec2(p.x / 61., p.y / 1.9)).r * .5 + texture2D(uNoise, vec2(p.x / 23., p.y / .7) + .4).g * .3 + texture2D(uNoise, p / 7.3).b * .2 - .5; // the mower goes along the runways, and leaves lines
    c = mix(c, vec3(light) * mix(vec3(1.1, .98, .58), vec3(.94, 1.03, .56), green) * 1.02, grass * .85); // the photograph is of a dry autumn; summer's grass is greener
    c *= 1. + grass * mown * (.8 * shown(.7) + .3 * shown(5.));
    c *= 1. + n1 * .3 * shown(.12) + n2 * .16; c *= mix(1., gGrain.b, .8);
    c *= mix(1., (.66 + .68 * tuft) * (.84 + .32 * clump), grass * near);
    c *= 1. - .06 * grass * stripe(p.y + n2 * 3., 11., 0., 5.5) * shown(4.) * step(0., edge + 260.);
  }
  if (inField > 0.) {
    float taxi = worn.r * 6., gate = worn.g * 6., tone = worn.b * 1.992, rw = -1e4, L = 1.; vec2 q = vec2(0.), ends = vec2(0.), used = vec2(0.);${RUNWAYS}
    float pave = clamp(edge / max(fwidth(edge), .08) + .5, 0., 1.), runway = clamp(rw / max(fwidth(rw), .05) + .5, 0., 1.);
    #define SIDE(v) clamp(((v) * 255. - 128.) / 8. / max(wide * .7, .1) + .5, 0., 1.)
    float ramp = max(SIDE(f.g), runway), leaf = 0.;
    if (pave > 0.) {
${PAVED}
      concrete *= vec3(1.49, 1.5, 1.5); asphalt *= vec3(1.75, 1.8, 1.92); // sun-bleached, as the aerial photograph has it
      vec3 k = mix(asphalt, concrete, ramp);
      if (runway > 0.) { // grooved slabs, as dark as they were measured, with the rubber on them drawn out lengthwise
        float drag = texture2D(uNoise, vec2(q.x / 310., q.y / 9.)).r * .6 + texture2D(uNoise, vec2(q.x / 47., q.y / 1.7)).b * .4, dark = 1. - smoothstep(.5, 1., tone);
        vec3 r = vec3(.46, .455, .43) * clamp(mix(tone, 1., .22), .14, 1.12) * (1. + (drag - .5) * mix(.16, .7, dark)) * (1. + (hash12(vec2(floor(q / 7.62))) - .5) * .06 * shown(9.) + n2 * .1) * gGrain.g;
        r *= 1. - .4 * max(stripe(q.x, 7.62, 0., .08), stripe(q.y + 3.81, 7.62, 0., .08)) * shown(1.); r *= 1. - .12 * stripe(q.x, .038, 0., .007) * shown(.03);
        k = mix(k, mix(r, vec3(.03), min(rubber(q, ends, used), 1.) * .3 * shown(1.2)), runway);
      }
      c = mix(c, k, pave * inField); gPave = pave * inField; gGloss = (1. - ramp) * .12;
    }
  }
  diffuseColor.rgb = c;
`;
