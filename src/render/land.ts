// The ground, the bay and the airfield's pavement: one mesh and one shader, so no layer can flicker
// against another. Aerial pictures colour the city; the airfield is drawn from distance maps, which
// keep paint and edges sharp from any height.
import { get } from './early.ts';
import { type IUniform, BufferAttribute, BufferGeometry, LinearFilter, RedFormat, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture, Vector4 } from 'three';
import { RUNWAY } from '../sim/network.ts';
import { KEPT_PARS, KeptGround, kept } from './keptGround.ts';
import { THRIFT, patch, thrifty, waves } from './shared.ts';
import { ATL, PICTURES, SFO, SURVEYED } from './site.ts';
import { ATL_COLOR, ATL_LAMPS } from './landAtl.ts';
import { SFO_COLOR, SFO_LAMPS } from './landSfo.ts';

const rect = (x0: number, z0: number, w: number, h: number) => ({ value: new Vector4(x0, z0, w, h) });
/** As in tools/areas.py and tools/build_scene.py. */
const RECTS = { near: rect(...PICTURES.near), mid: rect(...PICTURES.mid), far: rect(...PICTURES.far), field: rect(...PICTURES.field) };

/** `grey`: all three channels say the same, so one is kept. */
export async function picture(url: string, colour: boolean, anisotropy = 8, grey = false): Promise<Texture> {
  const reply = await get(url);
  if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
  const t = new Texture(await createImageBitmap(await reply.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  const { width, height } = t.image as ImageBitmap; t.userData.size = { width, height }; // the picture itself is let go of once it is on the card
  t.flipY = false; t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = anisotropy; t.needsUpdate = true;
  if (grey) { t.format = RedFormat; t.unpackAlignment = 1; }
  if (url.includes('detail')) t.wrapS = t.wrapT = RepeatWrapping;
  t.onUpdate = () => { (t.image as ImageBitmap | null)?.close?.(); };
  return t;
}

export const RUBBER = /* glsl */ `
/** Rubber laid down by touchdowns at both ends, and streaks along the wheels' tracks. */
float toSegment(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
float rubber(vec2 p, vec2 t, vec2 used) {
  float at27 = t.y - p.x, at09 = p.x - t.x;
  float w = used.y * smoothstep(80., 300., at27) * (1. - smoothstep(500., 1150., at27)) + used.x * smoothstep(80., 300., at09) * (1. - smoothstep(450., 900., at09));
  float gear = .85 * exp(-pow((abs(p.y) - 4.2) / 3., 2.)) + .4 * exp(-pow(p.y / 11., 2.));
  float streak = texture2D(uNoise, p * vec2(1. / 170., 1. / 5.)).b * .75 + texture2D(uNoise, p * vec2(1. / 41., 1. / 1.7)).r * .45;
  // single skids: short dark pairs, each begun where one plane's wheels came down
  float marks = 0.; float fw = max(fwidth(p.y), .001);
  if (w > .01 && fw < 1.2) for (int i = 0; i < 3; i++) {
    float lane = floor(p.y / .62 + float(i) * .37), h = hash12(vec2(lane, float(i) * 7. + 1.)), cell = floor(p.x / 95. + h * 9.), k = hash12(vec2(cell, lane + float(i) * 31.));
    float along = fract(p.x / 95. + h * 9.) * 95., from = k * 50., len = 18. + 40. * fract(k * 17.);
    marks += step(.45, fract(k * 7.3)) * smoothstep(from, from + 3., along) * (1. - smoothstep(from + len * .4, from + len, along)) * (.5 + .5 * fract(k * 41.));
  }
  marks *= w * (exp(-pow((abs(p.y) - 4.2) / 3.4, 2.)) + .25 * exp(-pow(p.y / 9., 2.))) * (1. - smoothstep(.5, 1.2, fw));
  return clamp(w * gear * (.38 + streak * 1.15) + marks * .5, 0., 1.) + .16 * exp(-pow((abs(p.y) - 3.6) / 3.4, 2.)) * streak;
}
`;
/** How wide a pixel is for noise, which is looked up four times along its long side. */
const GRAIN = 'gWide = max(min(length(dx), length(dy)), max(length(dx), length(dy)) / 4.) * 1.2;';
const PARS = /* glsl */ `
uniform sampler2D uDetail, uNear, uMid, uFar, uMask, uMaskFar, uField, uWear, uStreets, uWaves; uniform vec4 uBeams[6], uBeamAt[6];
uniform vec4 uNearR, uMidR, uFarR, uFieldR, uStreetsR;
vec2 inside(vec2 p, vec4 r) { return (p - r.xy) / r.zw; }
float within(vec2 u) { vec2 e = min(u, 1. - u); return smoothstep(0., .02, min(e.x, e.y)); }
bool ashore(vec2 p) { vec2 u = inside(p, uMidR); return min(min(u.x, u.y), min(1. - u.x, 1. - u.y)) > 0. && textureLod(uMask, u, 0.).r < .49; }
uniform float uVeil; ${THRIFT}float gWater; float gPave; float gGloss; vec3 gGrain;
/** Fine grain of asphalt, concrete and soil, about 1 on average; two turned samples hide the repeat. */
vec3 grain(vec2 p) {
  vec3 fine = texture2D(uDetail, mat2(.6, -.8, .8, .6) * p / 19.).rgb * .6, even = textureLod(uDetail, vec2(.5), 12.).rgb * 1.4; if (gWide > 1.6) return even + fine; // wider than its pebbles
  float pick = smoothstep(.42, .58, texture2D(uNoise, p / 23.).b);
  vec3 near = texture2D(uDetail, p / 3.6).rgb, turned = texture2D(uDetail, mat2(.8, .6, -.6, .8) * p / 4.3 + .37).rgb;
  return mix(mix(near, turned, pick) * 1.4, even, smoothstep(.8, 1.6, gWide)) + fine;
}
float clumps(vec2 p) { return texture2D(uNoise, p / 5.1).b * .6 + texture2D(uNoise, p.yx / 1.7).r * .4; }
float vnoise(vec2 p) { return texture2D(uNoise, p).g; }
${RUBBER}/** Runway paint: white, worn where wheels touch. */
float runwayPaint(vec2 p, vec2 t, float L) {
  float t27 = t.y, t09 = t.x;
  float z = abs(p.y), m = 0.;
  if (z > 31.) return 0.;
  m = max(m, line(z - 29.4, .46) * step(0., p.x) * step(p.x, L)); // side stripes
  float a27 = t27 - p.x, a09 = p.x - t09;
  float mid = step(105., a27) * step(105., a09);
  m = max(m, line(p.y, .46) * stripe(p.x + 11., 60.96, 0., 36.6) * mid);
  for (int i = 0; i < 2; i++) {
    float a = i == 0 ? a27 : a09;
    float w = max(fwidth(a), .01);
    #define BAND(lo, hi) (clamp((a - (lo)) / w + .5, 0., 1.) * clamp(((hi) - a) / w + .5, 0., 1.))
    m = max(m, BAND(6., 51.) * step(1.7, z) * step(z, 27.7) * stripe(z - 1.7, 3.5, 0., 1.75)); // threshold bars
    m = max(m, BAND(311., 357.) * line(z - 14., 4.6)); // aiming point
    m = max(m, BAND(152., 175.) * (line(z - 11.9, .9) + line(z - 14.6, .9) + line(z - 17.3, .9))); // touchdown zone
    m = max(m, BAND(457., 480.) * (line(z - 11.9, .9) + line(z - 14.6, .9)));
    m = max(m, BAND(610., 633.) * line(z - 11.9, .9));
    m = max(m, BAND(-3., 0.) * step(z, 29.4)); // displaced threshold bar
    // arrows leading up to it
    if (a < -6.) { float q = mod(-a - 12., 61.); float tip = 1. - smoothstep(-.1, .1, abs(z - (q - 0.) * .28) - .55); m = max(m, max(line(p.y, .46) * step(2., q) * step(q, 36.), tip * step(q, 11.))); }
  }
  return min(m, 1.);
}
`;

const T27 = RUNWAY.thresholds[RUNWAY.high]!.toFixed(1), T09 = RUNWAY.thresholds[RUNWAY.low]!.toFixed(1);
const LAMPS = ATL ? ATL_LAMPS : SFO_LAMPS;
const COLOR = SURVEYED ? (ATL ? ATL_COLOR : SFO_COLOR).replace('/*GRAIN*/', GRAIN) : /* glsl */ `
  vec2 p = vWorld.xz;
  vec2 un = inside(p, uNearR), um = inside(p, uMidR), uf = inside(p, uFieldR);
  float inNear = within(un), inMid = within(um), inField = within(uf);
  vec2 dx = dFdx(p), dy = dFdy(p);
  float wide = max(max(abs(dx.x), abs(dy.x)), max(abs(dx.y), abs(dy.y))) * 1.4; // metres to a pixel
  ${GRAIN}
  vec4 f = inField > 0. ? textureGrad(uField, uf, dx / uFieldR.zw, dy / uFieldR.zw) : vec4(0.);
  float edge = (f.r * 255. - 128.) / 8.;
  // what is wholly under paving or deep water is painted over below, so nothing is worked out for it here
  bool covered = inField >= 1. && edge > 3. + wide && !(p.y > 112. && p.y < 192. && p.x > 690.);
  float sea = covered ? -60. : mix((texture2D(uMaskFar, inside(p, uFarR)).r - .502) * 640., (textureGrad(uMask, um, dx / uMidR.zw, dy / uMidR.zw).r - .502) * 127., inMid);
  bool deep = sea > 15.;
  float n1 = texture2D(uNoise, p / 3.1).r - .5, n2 = texture2D(uNoise, p.yx / 23. + .3).b - .5, n3 = texture2D(uNoise, p / 170.).g - .5;
  // the picture is coarse close up: break it with grit; far off it all comes to its average
  gGrain = textureLod(uDetail, vec2(.5), 12.).rgb * 2.; if (!deep && wide < 5.) gGrain = mix(grain(p), gGrain, smoothstep(2.5, 5., wide));
  vec3 c = vec3(0.); gGloss = 0.; gPave = 0.;
  if (!deep) {
  if (!covered) {
  if (inNear < 1.) { c = texture2D(uFar, inside(p, uFarR)).rgb; if (inMid > 0.) c = mix(c, textureGrad(uMid, um, dx / uMidR.zw, dy / uMidR.zw).rgb, inMid); }
  if (inNear > 0.) c = mix(c, textureGrad(uNear, un, dx / uNearR.zw, dy / uNearR.zw).rgb, inNear);
  c *= 1. + n1 * .42 * shown(.12) + n2 * .22;
  float close = shown(.1);
  if (close > 0.) { float dry = texture2D(uNoise, p / 7.3).b, tuft = texture2D(uNoise, p / .9).r;
    c *= mix(1., .8 + .4 * smoothstep(.3, .7, dry), close); c = mix(c, c * vec3(.78, .84, .6), close * smoothstep(.55, .75, dry) * smoothstep(.4, .7, tuft) * .7); }
  c *= mix(1., gGrain.b, .8);
  if (p.x > 60. && p.x < 1330. && p.y > -900. && p.y < -118. && c.r > c.b + .03) { // the open sand north of the runway: tufts of dry scrub, thicker in places, and old wheel tracks
    float patchy = smoothstep(.38, .62, texture2D(uNoise, p / 61.).g + n1 * .06), tuft = smoothstep(.6, .72, texture2D(uNoise, p / 2.9).r * .7 + texture2D(uNoise, p.yx / .9).b * .35);
    c = mix(c, vec3(.16, .15, .08) * (.8 + .5 * gGrain.r), tuft * patchy * .75 * shown(1.2)); c = mix(c, vec3(.2, .175, .1), patchy * .22); float bend = p.y + 34. * sin(p.x / 137.) + n2 * 6.; c *= 1. - .17 * max(line(mod(bend, 173.) - 80., .3), line(mod(bend, 173.) - 82.1, .3)); }
  float lawn = smoothstep(.01, .05, c.g - max(c.r, c.b)) * shown(.25); if (lawn > 0.) { c *= mix(1., .62 + .5 * texture2D(uNoise, p / .8).r + .3 * texture2D(uNoise, p.yx / 4.7).b, lawn); } // blades and clumps in the parks
  if (p.x > -340. && p.x < -50. && abs(p.y) < 170.) { // the overrun at the bay end, blue in the picture
    float in_ = smoothstep(-340., -320., p.x) * smoothstep(-.012, .012, c.b - c.r + n1 * .01) * (1. - smoothstep(140., 170., abs(p.y)));
    c = mix(c, mix(vec3(.29, .235, .165), vec3(.25, .205, .12), smoothstep(.4, .6, texture2D(uNoise, p / 37.).g)) * mix(1., gGrain.b, .9) * (1. + n2 * .4), in_); }
  { // the town seen from a plane: read the blurred picture as street, yard, slab or garden, and draw that instead
    float north = mix(mix(300., 400., smoothstep(1180., 1240., p.x)), 190., smoothstep(2080., 2120., p.x));
    float town = smoothstep(0., 24., max(max(-110. - p.x, p.x - 2990.), max(-north - p.y, p.y - mix(mix(880., 505., smoothstep(700., 760., p.x)), 330., smoothstep(2100., 2130., p.x))))) * (1. - smoothstep(.7, 3., max(fwidth(p.x), fwidth(p.y))));
    // the picture bleaches the recruit depot and the yards behind the tower: a drill ground of old asphalt, lawns between the barracks, worn tarmac round the freight ramp
    float base = smoothstep(-110., -60., p.x) * (1. - smoothstep(1330., 1360., p.x)) * smoothstep(-1250., -1150., p.y) * (1. - smoothstep(-226., -196., p.y + n2 * 14.)), works = smoothstep(1330., 1360., p.x) * (1. - smoothstep(2080., 2140., p.x)) * smoothstep(-900., -820., p.y) * (1. - smoothstep(-352., -330., p.y));
    float drill = base * smoothstep(545., 560., p.x) * smoothstep(-650., -640., p.y), bleached = 0.; vec3 floor_ = vec3(0.);
    if (base + works > 0.) {
      bleached = smoothstep(.17, .3, dot(c, vec3(.3, .5, .2)) + n3 * .05) * max(base, works); float turf = smoothstep(.41, .55, texture2D(uNoise, p / 83.).g * .65 + texture2D(uNoise, p.yx / 19.).b * .35) * (1. - drill) * base;
      floor_ = vec3(.178, .168, .148) * gGrain.r * (1. + n2 * .22 + n3 * .3) * (1. - .22 * max(stripe(p.x, 12., 0., .12), stripe(p.y, 9., 0., .12)) * shown(.6)); floor_ = mix(floor_, mix(vec3(.17, .15, .075), vec3(.075, .098, .038), clumps(p)) * gGrain.b * (1. + n2 * .4), turf);
      c = mix(c, floor_, bleached * .86);
    }
    if (town > 0.) {
      float ragged = n2 * .7 + n1 * .6 + (texture2D(uNoise, p.yx / .83).r - .5) * .7 * shown(.2), light = dot(c, vec3(.3, .5, .2)), clump = texture2D(uNoise, p / 2.6).r;
      float green = smoothstep(.004, .016, c.g - max(c.r, c.b) + ragged * .014), earth = smoothstep(.095, .115, light + ragged * .05) * smoothstep(-.004, .02, c.r - c.b + ragged * .01), slab = smoothstep(.27, .3, light + ragged * .06);
      vec3 t = vec3(.088, .089, .09) * gGrain.r; float yards = smoothstep(1100., 1300., p.x) * (1. - smoothstep(3000., 3300., p.x)) * smoothstep(-1500., -1350., p.y) * (1. - smoothstep(-420., -350., p.y)) * (1. - smoothstep(10., 18., vWorld.y)); // rail, gravel and old tarmac between the freeway and the field
      t = mix(t, mix(vec3(.27, .215, .145), mix(vec3(.135, .13, .12), vec3(.2, .19, .17), clump), yards * (.6 + .4 * smoothstep(.35, .6, texture2D(uNoise, p / 61.).g))) * gGrain.b, earth); t = mix(t, vec3(.36, .345, .32) * gGrain.g * (1. - .3 * max(stripe(p.x + p.y * .2, 3.1, 0., .05), stripe(p.y - p.x * .2, 3.1, 0., .05)) * shown(.3)), slab);
      t = mix(t, mix(vec3(.05, .075, .03), vec3(.12, .15, .06), clump) * gGrain.b, green); t *= 1. + n2 * .25 + n3 * .3;
      // nobody paves a hillside: what is dark there is scrub, what is pale dry earth
      { vec3 up = inverseTransformDirection(normalize(vNormal), viewMatrix); float wild = smoothstep(.05, .13, length(up.xz) / max(up.y, .1) + n3 * .03);
        vec2 at = (p - uStreetsR.xy) / uStreetsR.zw; if (all(greaterThan(at, vec2(.02))) && all(lessThan(at, vec2(.98)))) wild = max(wild, smoothstep(14., 28., vWorld.y) * (1. - smoothstep(.015, .05, textureLod(uStreets, at, 5.).r + n3 * .01))); // nor is there a street about, up on the mesas
        if (wild > 0.) { float bush = smoothstep(.13, .06, light + ragged * .05 + (clump - .5) * .05); vec3 dry = mix(vec3(.21, .17, .1), vec3(.27, .22, .14), smoothstep(.08, .24, light)) * gGrain.b * (.82 + .36 * texture2D(uNoise, p / 7.3).b);
          vec3 brush = mix(vec3(.05, .06, .028), vec3(.105, .11, .052), clump) * gGrain.b; t = mix(t, mix(dry, brush, max(bush * .85, green * .7)) * (1. + n2 * .3 + n3 * .3), wild); } }
      t = mix(t, floor_, bleached); c = mix(c, mix(t, mix(vec3(light), t, bleached), .22), town * .88); }
  }
  if (p.x > -206. && p.x < 155. && p.y > 630. && p.y < 780.) { // Terminal 2's car park, too coarse in the picture
      float lot = smoothstep(-206., -203., p.x) * (1. - smoothstep(152., 155., p.x)) * smoothstep(661., 663., p.y + p.x * .11) * (1. - smoothstep(735., 738., p.y + p.x * .17));
      vec2 l = mat2(.978, -.208, .208, .978) * p; vec3 tar = vec3(.085, .086, .088) * (1. + n2 * .3 + n3 * .3) * gGrain.r; tar = mix(tar, vec3(.5), stripe(l.y, 2.7, 0., .11) * step(.34, fract(l.x / 16.4)) * .8);
      c = mix(c, tar, lot); }
  if (p.x > -120. && p.x < 780. && p.y > 640. && p.y < 910.) { // the park between Harbor Drive and the bay: lawn, worn thin in places, and the paths the picture shows
    float in_ = smoothstep(815., 819., p.y + (p.x - 230.) * .289) * smoothstep(-120., -80., p.x) * (1. - smoothstep(735., 775., p.x + n2 * 20.)) * (1. - smoothstep(870., 905., p.y)) * (1. - smoothstep(.7, 3., max(fwidth(p.x), fwidth(p.y))));
    float light = dot(c, vec3(.3, .5, .2)), clump = texture2D(uNoise, p / 2.6).r, path = smoothstep(.24, .3, light + n1 * .05), worn = smoothstep(.56, .7, texture2D(uNoise, p / 33.).g + n1 * .08);
    vec3 e = mix(vec3(.055, .085, .03), vec3(.125, .155, .06), clump) * gGrain.b * mix(1., .7 + .6 * texture2D(uNoise, p / .8).r, shown(.25)); e = mix(e, vec3(.27, .22, .15) * gGrain.b, worn * .75); e = mix(e, vec3(.36, .345, .32) * gGrain.g, path);
    c = mix(c, e * (1. + n2 * .2), in_ * .94); }
  if (p.x > 700. && p.x < 1500. && p.y > 490. && p.y < 700.) { // inside the ramps to the car park and on to Harbor Drive: the same dry planting as before the terminal
    float in_ = smoothstep(705., 738., p.x + n2 * 20.) * (1. - smoothstep(1440., 1480., p.x)) * smoothstep(498., 512., p.y + n2 * 4.) * (1. - smoothstep(816., 819., p.y + (p.x - 230.) * .289));
    float bed = texture2D(uNoise, p / 41.).g + n1 * .06, stone = texture2D(uNoise, p / .7).r;
    vec3 e = mix(vec3(.3, .235, .165), vec3(.36, .3, .23), smoothstep(.4, .62, bed)) * mix(1., gGrain.b, .8) * (1. + n2 * .2) * mix(1., .82 + .36 * stone, shown(.2)); c = mix(c, e, in_); }
  if (p.x > -215. && p.x < 740. && p.y > 470. && p.y < 850.) { // from Terminal 2's kerb to Harbor Drive: a paved forecourt, then dry planting round the plaza and the ramps
    float in_ = mix(smoothstep(146., 158., p.x + n2 * 10.), smoothstep(-212., -200., p.x), 1. - smoothstep(661., 664., p.y + min(p.x, 155.) * .11)) * (1. - smoothstep(715., 738., p.x + n2 * 20.)) * smoothstep(586., 588., p.y + (p.x - 230.) * .3 + 110. * (1. - smoothstep(150., 165., p.x))) * (1. - smoothstep(816., 819., p.y + (p.x - 230.) * .289));
    if (in_ > 0.) {
      float bed = texture2D(uNoise, p / 41.).g + n1 * .06, plant = step(.62, texture2D(uNoise, p / 2.6).r) * smoothstep(.4, .5, bed), stone = texture2D(uNoise, p / .7).r;
      vec3 e = mix(vec3(.3, .235, .165), vec3(.36, .3, .23), smoothstep(.4, .62, bed)) * mix(1., gGrain.b, .8) * (1. + n2 * .2) * mix(1., .82 + .36 * stone, shown(.2));
      e = mix(e, mix(vec3(.07, .1, .045), vec3(.13, .15, .08), n1 + .5), plant * .85);
      vec3 slab = vec3(.33, .32, .3) * gGrain.g * (1. + n2 * .2 + n3 * .2); vec2 q = mat2(.967, .255, -.255, .967) * p; slab *= 1. - .35 * max(line(mod(q.x, 3.) - 1.5, .025), line(mod(q.y, 3.) - 1.5, .025));
      c = mix(c, mix(slab, e, smoothstep(646., 646.4, p.y + (p.x - 200.) * .264)), in_); }
  }
  if (p.x > 1430. && p.x < 1590. && p.y > -440. && p.y < -300.) { // the tower's own yard: walks, a car park to the east, dry planting round it
    vec2 q = abs(p - vec2(1508., -374.)) - vec2(66., 50.); float in_ = 1. - smoothstep(-4., 3., max(q.x, q.y) + n2 * 5.);
    vec3 e = mix(vec3(.30, .245, .175), vec3(.255, .21, .115), smoothstep(.4, .62, texture2D(uNoise, p / 37.).g)) * mix(1., gGrain.b, .9) * (1. + n2 * .4);
    vec3 tar = vec3(.10, .10, .1) * (1. + n2 * .3 + n3 * .3) * gGrain.r, slab = vec3(.36, .35, .325) * gGrain.g * (1. + n2 * .2) * (1. - .3 * max(stripe(p.x, 1.6, 0., .04), stripe(p.y, 1.6, 0., .04)));
    vec2 f = abs(p - vec2(1496., -376.)) - vec2(38., 21.), k = abs(p - vec2(1552., -372.)) - vec2(16., 36.);
    e = mix(e, slab, 1. - smoothstep(-.1, .1, max(f.x, f.y))); float lot = 1. - smoothstep(-.1, .1, max(k.x, k.y)); tar = mix(tar, vec3(.52), stripe(p.y + 401., 2.8, 0., .11) * step(4.6, abs(p.x - 1552.)) * step(abs(p.x - 1552.), 10.2) * .85);
    e = mix(e, tar, lot); e = mix(e, vec3(.42, .41, .385), line(max(k.x, k.y) - .1, .16)); c = mix(c, e, in_); }
  if (p.x > 1160. && p.x < 2100. && p.y > -400. && p.y < -110.) { // round the tower: dry grass over pale earth, a paved yard, worn tracks
    float yard = smoothstep(1180., 1215., p.x + n2 * 12.) * (1. - smoothstep(2040., 2085., p.x + n2 * 20.)) * smoothstep(-352., -330., p.y + n2 * 8. + smoothstep(1560., 1640., p.x) * 34.) * (1. - smoothstep(-205., -200., p.y - 80. * (1. - smoothstep(1420., 1430., p.x))));
    yard *= 1. - .75 * smoothstep(.8, 2.2, max(fwidth(p.x), fwidth(p.y))); // from high up the picture is sharp enough, and has no edge
    if (yard > 0.) {
      float straw = smoothstep(.38, .62, texture2D(uNoise, p / 37.).g + n1 * .1), tuft = texture2D(uNoise, p / 3.1).r;
      vec3 e = mix(vec3(.30, .245, .175), vec3(.265, .215, .115) * (.75 + .5 * tuft), straw) * mix(1., gGrain.b, .9) * (1. + n2 * .4);
      e = mix(e, vec3(.12, .13, .055), smoothstep(.66, .8, tuft) * straw * .7 * shown(1.)); e *= 1. - .16 * max(line(p.y + 251. + n2 * 9. + sin(p.x * .02) * 2., .35), line(p.y + 253.1 + n2 * 9. + sin(p.x * .02) * 2., .35));
      vec2 lot = abs(p - vec2(1523., -292.)) - vec2(66., 17.), lot2 = abs(p - vec2(1702., -262.)) - vec2(36., 9.); float paved = 1. - smoothstep(-.1, .3, min(max(lot.x, lot.y), max(lot2.x, lot2.y)));
      vec3 tar = vec3(.10, .10, .1) * (1. + n2 * .3 + n3 * .3) * gGrain.r;
      float bay = p.x < 1600. ? stripe(p.x - 1464. + 1.4, 2.8, 0., .11) * step(1464., p.x) * step(p.x, 1518.) * step(abs(p.y + 281.), 2.6) : stripe(p.x - 1672. + 1.4, 2.8, 0., .11) * step(abs(p.y + 262.), 2.6); e = mix(e, mix(tar, vec3(.55), bay * .8), paved);
      c = mix(c, e, yard); }
  }
  } // not covered
  if (inField > 0.) {
    float taxi = f.g * 6., gate = f.b * 6.;
    if (p.y > 118. && p.y < 186. && p.x > 700.) { // the islands on the ramp: averaging the distance rounds their corners
      float sum = 0.; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; sum += textureLod(uField, uf + vec2(cos(a), sin(a)) * 11. / uFieldR.zw, 0.).r; }
      edge = mix(edge, (sum / 6. * 255. - 128.) / 8., smoothstep(118., 124., p.y) * (1. - smoothstep(180., 186., p.y))); }
    float rw = min(30.5 - abs(p.y), min(p.x, ${RUNWAY.length.toFixed(1)} - p.x));
    float pave = clamp(edge / max(fwidth(edge), .08) + .5, 0., 1.);
    // beside the pavement: dark asphalt islands with green painted margins, as San Diego has them
    float movement = smoothstep(-330., -300., p.y) * (1. - smoothstep(182., 188., p.y + step(p.x, 870.) * 60.)) * step(-60., p.x) * step(p.x, 2930.) * (p.x < 2600. || abs(p.y) < 104. ? 1. : step(-14.5, edge)) * mix(1., step(-8.8, edge), step(2790., p.x));
    if (p.x > 2380. && pave < 1. && p.y > 90. && p.y < 250. || p.x > 2300. && pave < 1. && p.y < -100. && p.y > -330.) { // plain earth where the picture has painted edges of its own
      vec3 earth = mix(vec3(.31, .25, .18), vec3(.25, .205, .12), smoothstep(.4, .6, texture2D(uNoise, p / 37.).g)) * mix(1., gGrain.b, .9) * (1. + n2 * .4);
      c = mix(c, earth, max(smoothstep(-15.8, -13.5, edge), p.y < 0. ? .8 * smoothstep(2300., 2360., p.x) * (1. - smoothstep(-150., -110., p.y)) * smoothstep(-270., -245., p.y) : 0.) * step(p.x, 2900.)); }
    if (pave < 1. && p.x > 2780. && p.x < 2990. && abs(p.y) < 135.) c = mix(c, mix(vec3(.31, .25, .18), vec3(.25, .205, .12), smoothstep(.4, .6, texture2D(uNoise, p / 37.).g)) * mix(1., gGrain.b, .9) * (1. + n2 * .4), 1. - smoothstep(2950., 2990., p.x));
    if (pave < 1. && (p.y < -100. && p.y > -330. && p.x > -60. || p.y > 120. && p.y < 420. && p.x > 2150.) && p.x < 2930.) { // painted ground in the picture, beyond the taxiways
      float paint = smoothstep(-.02, .06, (min(c.g, c.b) - c.r) / max(c.r, .02));
      c = mix(c, mix(vec3(.29, .235, .165), vec3(.25, .205, .12), smoothstep(.4, .6, texture2D(uNoise, p / 37.).g)) * mix(1., gGrain.b, .9) * (1. + n2 * .4), paint); }
    if (movement > 0. && pave < 1.) {
      vec3 tar = vec3(.062, .064, .065) * (1. + n2 * .4 + n3 * .6) * gGrain.r;
      { vec2 pc = floor(vec2(p.x / 31. + hash12(vec2(floor(p.y / 7.), 5.)) * .7, p.y / 7.)); tar *= 1. + (hash12(pc) - .5) * .34 * shown(5.); // laid and patched in strips over the years
        tar *= 1. - .3 * stripe(p.y, 7., 0., .07) * shown(1.); tar = mix(tar, vec3(.15, .14, .115) * gGrain.b, smoothstep(.45, 1.05, texture2D(uNoise, p / 53.).b * .8 + n3 * .5 + n1 * .12) * .4); } // dust gathers
      vec3 green = vec3(.05, .15, .092) * (1. + n2 * .5) * mix(1., gGrain.r, .8);
      green = mix(green, tar * 1.5, smoothstep(.5, .75, texture2D(uNoise, p / 9.).b + n1 * .3) * .5);
      float band = smoothstep(-8.2, -7.8, edge) * (.72 + .5 * n3);
      vec3 isle = mix(tar, green, clamp(band, 0., 1.));
      c = mix(c, isle, movement * max(smoothstep(-9., -8.2, edge), 1. - smoothstep(115.7, 116.3, abs(p.y) + n2 * 1.6 + n1 * .35)));
    }
    // the new Terminal 1 opened after the picture was taken: cover the building site
    float site = smoothstep(516., 530., p.x + (p.y - 150.) * -.16) * (1. - smoothstep(2080., 2120., p.x)) * smoothstep(126., 132., p.y) * (1. - smoothstep(500., 520., p.y));
    if (site > 0.) { vec3 cover = vec3(.10, .10, .102) * (1. + n2 * .35) * gGrain.r;
      cover = mix(cover, vec3(.285, .277, .255) * gGrain.g * (1. + n3 * .2), smoothstep(262., 263., p.y) * (1. - smoothstep(371., 372., p.y)) * (1. - step(p.x, 926.)));
      float bed = texture2D(uNoise, p / 41.).g + n1 * .06, plant = step(.62, texture2D(uNoise, p / 2.6).r) * smoothstep(.4, .5, bed);
      vec3 planted = mix(vec3(.3, .235, .165), vec3(.36, .3, .23), smoothstep(.4, .62, bed)) * mix(1., gGrain.b, .8) * (1. + n2 * .2);
      planted = mix(planted, mix(vec3(.07, .1, .045), vec3(.13, .15, .08), n1 + .5), plant * .85);
      // the next wing's site: turned earth, wheel tracks, wet patches
      float dig = step(556., p.x) * step(p.x, 926.) * step(226., p.y) * step(p.y, 352.); vec3 earth = vec3(.29, .215, .145) * mix(1., gGrain.b, .9) * (1. + n2 * .5 + n3 * .5);
      earth *= 1. - .22 * max(stripe(p.y + n2 * 6., 9., 0., .6), stripe(p.y + n2 * 6., 9., 2.1, 2.7)) * shown(1.); earth *= 1. - .35 * smoothstep(.66, .8, texture2D(uNoise, p / 31. + .2).b);
      cover = mix(cover, earth, dig);
      c = mix(c, mix(cover, planted, smoothstep(372., 380., p.y) * (1. - smoothstep(-4., -2., edge))), site * .94); }
    // the strip between Terminal 2 and its ramp, where the picture shows walls leaning over
    if (p.x < 640. && p.y > 196. && p.y < 600. && pave < 1.) c = mix(c, vec3(.27, .262, .242) * gGrain.g * (1. + n2 * .3), max(smoothstep(-17., -11., edge), 1. - smoothstep(500., 516., p.x)) * .97);
    if (pave > 0.) {
      float runway = clamp(rw / max(fwidth(rw), .05) + .5, 0., 1.);
      // concrete on the aprons, asphalt where planes roll
      float slab = max(smoothstep(131., 133., p.y), max((1. - smoothstep(-152., -150., p.y)), (1. - smoothstep(520., 523., p.x)) * smoothstep(84., 86., p.y)));
      vec2 q = p / 7.62, cell = floor(q);
      vec3 concrete = vec3(0.), asphalt = vec3(0.);
      if (slab > 0.) {
      float own = hash12(cell);
      concrete = vec3(.285, .277, .255) * (1. + (own - .5) * .085 * shown(9.) + (hash12(floor(q / vec2(5., 3.)) + 9.) - .5) * .04 * shown(20.) + n2 * .16 + n3 * .2) * gGrain.g;
      concrete = mix(concrete, concrete * vec3(1.08, 1.07, 1.05), step(.982, own) * shown(9.)); // slabs replaced later
      vec2 inSlab = (abs(fract(q) - .5)) * 7.62; float rim = max(inSlab.x, inSlab.y);
      { vec2 bigger = floor(p / vec2(22.86, 15.24)); concrete = mix(concrete, concrete * vec3(.9, .9, .91), step(.96, hash12(bigger + 31.)) * shown(20.)); } // whole bays relaid in another mix
      concrete *= 1. - .1 * smoothstep(3.2, 3.8, rim) * (.5 + n2) * shown(1.5);
      float joint = max(stripe(p.x + .04, 7.62, 0., .08), stripe(p.y + .04, 7.62, 0., .08));
      concrete *= 1. - joint * .5;
      { float wash = texture2D(uNoise, p / 173.).g * .55 + texture2D(uNoise, p.yx / 71. + .3).r * .45; concrete *= 1. + (wash - .5) * .34; } // weathered in broad soft clouds, not slab by slab
      float stain = smoothstep(.62, .86, texture2D(uNoise, p / 11. + n3).b * .7 + texture2D(uNoise, p / 47.).b * .42);
      concrete *= 1. - stain * .2;
      concrete *= 1. - .34 * exp(-pow(gate / 1.6, 2.)) * smoothstep(.35, .7, texture2D(uNoise, p / 9.).b + .2); // oil under parked noses
      { float worn = texture2D(uNoise, p / 5.3).r * .6 + texture2D(uNoise, p.yx / 1.9).b * .5; // tyres have rolled in along the same three lines for years
        concrete *= 1. - .3 * exp(-pow((gate - 2.85) / .5, 2.)) * smoothstep(.3, .75, worn) - .16 * exp(-pow(gate / .35, 2.)) * smoothstep(.35, .7, worn);
        float drip = smoothstep(.74, .84, texture2D(uNoise, p / 2.3).b * .62 + texture2D(uNoise, p / .7 + .4).r * .38 + .16 * exp(-pow(gate / 5., 2.))); concrete = mix(concrete, vec3(.075, .07, .062), drip * .5 * shown(.4)); }
      if (p.x > 1450. && p.y < -440.) { // the cargo ramp: old asphalt, crossed by concrete lanes with sealed edges
        float lane = min(min(toSegment(p, vec2(1509., -578.), vec2(1631., -494.)), toSegment(p, vec2(1631., -494.), vec2(1700., -441.))), min(min(toSegment(p, vec2(1585., -604.), vec2(1612., -531.)), toSegment(p, vec2(1612., -531.), vec2(1637., -490.))), toSegment(p, vec2(1668., -540.), vec2(1703., -446.)))) + n1 * .5;
        vec3 old = vec3(.165, .156, .146) * (1. + n2 * .24 + n3 * .3) * gGrain.r; old *= 1. - .16 * smoothstep(.4, .85, texture2D(uNoise, p / 23.).b + n1 * .12); float seam = min(abs(mod(p.x * .33 + p.y * .94, 6.1) - 3.05), abs(mod(p.x * .94 - p.y * .33, 31.) - 15.5)); old *= 1. - .35 * (1. - smoothstep(.03, .07 + fwidth(p.x), seam)) * shown(1.);
        old = mix(old, vec3(.045, .046, .047), 1. - smoothstep(12.6, 13.2, lane)); concrete = mix(concrete, old, smoothstep(9.8, 10.1, lane)); }
      }
      if (slab < 1.) {
      asphalt = vec3(.118, .117, .114) * (1. + n2 * .2 + n3 * .35) * gGrain.r;
      asphalt *= 1. - .3 * stripe(p.y + 2., 7.62, 0., .06) * shown(1.); // paving seams
      // sealed cracks: across the lanes at uneven distances, wandering a little, and not everywhere
      vec2 cr = vec2(p.x + (texture2D(uNoise, p.yy / vec2(23., 57.) + .3).r - .5) * 1.6, floor((p.y + 2.) / 7.62)); float bit = floor(cr.x / 13.), where = (bit + .2 + .6 * hash12(vec2(bit, cr.y))) * 13.;
      float crack = step(.72, hash12(vec2(bit, cr.y + 40.))) * (1. - smoothstep(.02, .05 + fwidth(p.x), abs(cr.x - where)));
      asphalt *= 1. - crack * .38 * shown(.5);
      asphalt *= 1. - .2 * exp(-pow((abs(taxi) - 0.) / 3., 2.)); // where the wheels go
      }
      vec3 k = mix(asphalt, concrete, slab);
      if (runway > 0.) {
        float lane = floor((p.y + 200.) / 7.62);
        vec3 r = vec3(.098, .097, .097) * (1. + (hash12(vec2(lane, 3.)) - .5) * .16 + n2 * .2) * gGrain.r;
        r *= 1. - .12 * stripe(p.x, .038, 0., .007) * shown(.03); // grooves
        float rub = rubber(p, vec2(${T09}, ${T27}), vec2(.35, 1.));
        r = mix(r, vec3(.024), min(rub, 1.) * .8);
        float paint = runwayPaint(p, vec2(${T09}, ${T27}), ${RUNWAY.length.toFixed(1)}) * (1. - .62 * min(rub, 1.)) * (.86 + .3 * n1);
        r = mix(r, vec3(.74, .74, .71), paint);
        k = mix(k, r, runway);
      }
      // centrelines are laid over this by apron.ts; the edges are painted here
      float offRunway = 1. - runway;
      vec3 yellow = vec3(.72, .47, .045) * (.9 + .4 * n1);
      // double yellow edge beside the taxiways
      float side = max(line(edge - 1.4, .09), line(edge - 1.75, .09)) * offRunway * step(abs(p.y), 134.) * step(33., abs(p.y));
      k = mix(k, yellow, side * .9);
      c = mix(c, k, pave * inField);
      gPave = pave * inField;
      gGloss = (1. - slab) * .12;
    }
  }
  } // not deep
  gWater = smoothstep(-.8, .8, sea + n2 * 1.2) * (1. - gPave);
  if (gWater > 0.) {
    float depth = smoothstep(0., 90., sea);
    vec3 w = mix(vec3(.035, .075, .072), vec3(.008, .028, .038), depth);
    w = mix(w, c * .5, (1. - smoothstep(0., 14., sea)) * .6);
    // the edge of the shore is in the picture; further out its boats are only blobs, and there are real ones to look at
    float thing = smoothstep(.16, .34, dot(c, vec3(.33))) * inNear * (1. - smoothstep(1., 5., sea));
    c = mix(c, w, gWater * (1. - thing)); gWater *= 1. - thing;
  }
  diffuseColor.rgb = c;
`;
const SURFACE = /* glsl */ `
  // the wind roughens the bay in long lanes
  gSoaks = 1. - gPave;
  float lane = gWater > 0. ? texture2D(uNoise, mat2(.94, .34, -.34, .94) * vWorld.xz / vec2(2600., 420.) + uTime * .0004).g : 0.;
  roughnessFactor = mix(mix(.95, .82 - gGloss, gPave), .15 + .09 * smoothstep(.25, .8, lane) * (1. - smoothstep(2500., 6000., vWorld.z)), gWater);
  metalnessFactor = 0.;
`;
const NORMAL = /* glsl */ `
  float away = length(vWorld - cameraPosition);
  float grainAt = dot(gGrain, vec3(.33)); vec3 bump = vec3(dFdx(grainAt), dFdy(grainAt), 0.); // outside the branch, where derivatives are defined
  if (gWater > .01) { if (gWide < 9.) {
    vec2 q = vWorld.xz; float t = uTime;
    // slopes of long waves and short ones across them
    vec2 fall = texture2D(uWaves, q / 47. + vec2(t * .011, t * .006)).rg * 1.3 + texture2D(uWaves, q.yx / 13. - vec2(t * .021, t * .013)).ab * .5;
    float amp = .55 / (1. + away / 900.) * (1. - smoothstep(5., 9., gWide));
    vec3 wn = normalize(vec3(fall.x * amp, 1., fall.y * amp));
    normal = normalize(mix(normal, normalize((viewMatrix * vec4(wn, 0.)).xyz), gWater)); }
  } else {
    float near = 1. - smoothstep(12., 90., away);
    normal = normalize(normal + bump * .7 * near);
  }
`;
const EMISSIVE = /* glsl */ `
  // what the planes' own lights show of the ground ahead of them
  if (uDark > .01 && abs(vWorld.z - ${ATL ? '900' : SFO ? '400' : '0'}.) < ${ATL ? '1700' : SFO ? '1500' : '700'}.) for (int i = 0; i < 6; i++) {
    vec4 b = uBeams[i]; if (b.w <= 0.) continue; vec2 d = vWorld.xz - b.xy, w = uBeamAt[i].xy; float ahead = dot(d, w), off = dot(d, vec2(-w.y, w.x)), wide = 2.5 + ahead * .2;
    if (ahead > 0. && ahead < b.z * 3.) totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .95, .84) * b.w * uDark * smoothstep(2., 14., ahead) * exp(-ahead / b.z) * (1. - smoothstep(b.z * 1.2, b.z * 3., ahead)) * exp(-off * off / (wide * wide));
  }
  // lamps ashore, drawn out over the water towards the eye
  if (uDark > .01 && gWater > .5) {
    vec2 from = vWorld.xz - cameraPosition.xz; from /= max(length(from), 1.); float sum = 0., rip = texture2D(uNoise, vWorld.xz / 23. + uTime * .012).b - .5, fine = texture2D(uNoise, vWorld.zx / 7. - uTime * .03).b;
    for (int i = 0; i < 11; i++) { // the same lamps as below, each a streak along the line of sight
      vec2 cell = floor((vWorld.xz + from * (float(i) * 30. + 12.)) / 34.), at = (cell + .2 + .6 * vec2(hash12(cell + 3.), hash12(cell + 9.))) * 34.; if (hash12(cell) < .7) continue;
      vec2 to = at - vWorld.xz; float ahead = dot(to, from), off = dot(to, vec2(-from.y, from.x)) + rip * ahead * .12, wide = 1.6 + ahead * .02;
      if (ahead > 0. && ashore(at)${SFO ? ' && (at.x < -250. || at.y > 1900.)' : ''}) sum += exp(-off * off / (wide * wide)) * (1. - ahead / 340.); }
    totalEmissiveRadiance += vec3(1., .72, .42) * min(sum, 1.4) * .36 * (.35 + 1.3 * smoothstep(.35, .75, fine)) * uDark;
  }
  // the city at night: streets and yards glow where the picture is pale
  if (uDark > .01 && gWater < .5 && gPave < .5) {
    float lum = dot(diffuseColor.rgb, vec3(.33)); vec2 cell = floor(vWorld.xz / 34.);
    vec2 at = (cell + .2 + .6 * vec2(hash12(cell + 3.), hash12(cell + 9.))) * 34.;
    float px = max(fwidth(vWorld.x), fwidth(vWorld.z)), r = max(3.2, px * .7);
    vec2 ls = (vWorld.xz - uStreetsR.xy) / uStreetsR.zw; float mapped = step(0., min(min(ls.x, ls.y), min(1. - ls.x, 1. - ls.y))), street = texture2D(uStreets, ls).r * mapped;
    // off the mapped streets a few porch and yard lamps, none on the parade ground
    float some = mix(.45, .72, mapped)${SURVEYED ? '' : ' + step(60., vWorld.x) * step(vWorld.x, 1330.) * step(-800., vWorld.z) * step(vWorld.z, -330.)'};
    if (${SURVEYED ? LAMPS.town : 'vWorld.z > -1500. && vWorld.z < 1350. && (vWorld.x > 2990. && vWorld.x < 7300. || vWorld.x > -4000. && vWorld.x < -330.)'}) some = max(some, .92); // side streets there have lamps of their own
    float lamp = step(some, hash12(cell)) * exp(-pow(length(vWorld.xz - at) / r, 2.)) * smoothstep(.12, .2, lum) * (3.2 / r) * (3.2 / r + .25);
    float outside = 1. - smoothstep(-40., 0., ${SURVEYED ? LAMPS.inside : 'min(min(vWorld.x + 150., 2950. - vWorld.x), min(vWorld.z + 330., 640. - vWorld.z))'});
    // from close by a lamp lights a wide patch of ground; from far off it is a point
    float by = 1. - smoothstep(.12, .6, px), patchy = step(some, hash12(cell)) * smoothstep(.12, .2, lum) / (1. + pow(length(vWorld.xz - at) / 6.5, 2.)) * (1. - smoothstep(8., 17., length(vWorld.xz - at)));
    lamp *= 1. - by; totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .74, .44) * patchy * by * uDark * outside * 1.1;
    totalEmissiveRadiance += (diffuseColor.rgb + .02) * vec3(1., .72, .42) * street * street * 1.5 * uDark;
    totalEmissiveRadiance += (vec3(1., .66, .34) * lamp * 1.5 + diffuseColor.rgb * vec3(1., .72, .42) * mix(.075, .02, smoothstep(${SURVEYED ? '9000., 9900.' : '1500., 2100.'}, vWorld.z))) * uDark * outside;
  }
`;

export interface LandTextures { near: IUniform<Texture>; mid: IUniform<Texture>; far: IUniform<Texture>; mask: Texture; maskFar: Texture; field: IUniform<Texture>; wear?: IUniform<Texture> | undefined; detail: IUniform<Texture> }

/** Which of the grid's lines to keep: all near the airport, every other one beyond it. */
export function sparse(at: ArrayLike<number>, from: number, size: number): number[] {
  const n = at.length; let skipped = false; return Array.from({ length: n }, (_, i) => i).filter((i) => { const out = i > 0 && i < n - 1 && !skipped && (at[i]! < from || at[i]! > from + size); skipped = out; return !out; });
}
export function landMesh(file: ArrayBuffer, t: LandTextures, light = false): { mesh: Mesh; kept: KeptGround; height(x: number, z: number): number } {
  const [ax, az] = new Int32Array(file, 0, 2) as unknown as [number, number], allX = new Float32Array(file, 8, ax), allZ = new Float32Array(file, 8 + ax * 4, az), allH = new Int16Array(file, 8 + (ax + az) * 4, ax * az);
  const across = light ? sparse(allX, RECTS.near.value.x, RECTS.near.value.z) : [...allX.keys()], down = light ? sparse(allZ, RECTS.near.value.y, RECTS.near.value.w) : [...allZ.keys()], nx = across.length, nz = down.length;
  const xs = Float32Array.from(across, (i) => allX[i]!), zs = Float32Array.from(down, (j) => allZ[j]!), hs = new Int16Array(nx * nz); down.forEach((j, b) => { across.forEach((i, a) => { hs[b * nx + a] = allH[j * ax + i]!; }); });
  const position = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) position.set([xs[k]!, hs[i]! / 10, zs[j]!], i * 3);
  const index = new Uint32Array((nx - 1) * (nz - 1) * 6);
  for (let j = 0, i = 0; j < nz - 1; j++) for (let k = 0; k < nx - 1; k++) { const a = j * nx + k; index.set([a, a + nx, a + 1, a + 1, a + nx, a + nx + 1], i); i += 6; }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(new BufferAttribute(index, 1));
  g.computeVertexNormals();
  const uniforms = { uNear: t.near, uMid: t.mid, uFar: t.far, uMask: { value: t.mask }, uMaskFar: { value: t.maskFar }, uField: t.field, uWear: t.wear ?? { value: null }, uDetail: t.detail, uWaves: { value: waves() }, uNearR: RECTS.near, uMidR: RECTS.mid, uFarR: RECTS.far, uFieldR: RECTS.field };
  const ground = (key: string, pars: string, color: string, more: Record<string, IUniform>) => patch(new MeshStandardMaterial({ envMapIntensity: 0.9 }), {
    key, pars, color, surface: SURFACE, normal: NORMAL, emissive: EMISSIVE,
    shine: 'float dull = mix(.32, 1., max(gWater, uWet * gPave)); material.specularF90 *= dull; material.specularColor *= dull;', // rough ground throws little light back at a low sun, water all of it
    lit: 'reflectedLight.directSpecular *= 1. - gWater * uVeil;', uniforms: { ...uniforms, ...more },
  });
  const mesh = new Mesh(g, ground('land', thrifty(PARS), thrifty(COLOR), {})); mesh.receiveShadow = true; mesh.renderOrder = 1; // after everything solid, so what stands on it hides it for nothing
  const keeper = new KeptGround(mesh, thrifty(PARS), thrifty(COLOR), uniforms, (from) => ground('land-kept', KEPT_PARS + thrifty(PARS), kept(GRAIN), { uKept: { value: from } }));
  const find = (v: Float32Array, a: number) => { let lo = 0, hi = v.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (v[m]! <= a) lo = m; else hi = m - 1; } return lo; };
  const height = (x: number, z: number) => {
    const i = find(xs, x), j = find(zs, z), u = (x - xs[i]!) / (xs[i + 1]! - xs[i]!), v = (z - zs[j]!) / (zs[j + 1]! - zs[j]!), at = (a: number, b: number) => hs[b * nx + a]! / 10, B = at(i + 1, j), C = at(i, j + 1);
    // on the very triangle that is drawn, so nothing laid on the ground sinks into it
    if (u + v <= 1) { const A = at(i, j); return A + u * (B - A) + v * (C - A); }
    const D = at(i + 1, j + 1); return D + (1 - u) * (C - D) + (1 - v) * (B - D);
  };
  return { mesh, kept: keeper, height };
}
