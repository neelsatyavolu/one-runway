// San Francisco's ground: four runways, wide concrete ramps, asphalt taxiways and the dry grass between them.
// Runs in place of the San Diego part of land.ts, with the same names around it.
import { LINES } from '../sim/network.ts';

const f = (n: number): string => n.toFixed(4);
/** Each runway in its own measure: metres along from its low end, metres across. Worn where most planes land or start. */
const USED: Readonly<Record<string, string>> = { '10L/28R': 'vec2(.2, 1.)', '10R/28L': 'vec2(.2, 1.)', '01L/19R': 'vec2(.3, .35)', '01R/19L': 'vec2(.3, .35)', '08L/26R': 'vec2(.6, 1.)', '08R/26L': 'vec2(.15, .2)' };
export const RUNWAYS = LINES.map((l) => `
    { vec2 a = p - vec2(${f(l.origin[0])}, ${f(l.origin[1])}), k = vec2(dot(a, vec2(${f(l.u[0])}, ${f(l.u[1])})), dot(a, vec2(${f(-l.u[1])}, ${f(l.u[0])}))); float d = min(${f(l.width / 2)} - abs(k.y), min(k.x, ${f(l.length)} - k.x));
      if (d > rw) { rw = d; if (d > -1.) { q = k; ends = vec2(${f(l.thresholds[l.low]!)}, ${f(l.thresholds[l.high]!)}); L = ${f(l.length)}; used = ${USED[l.id]}; } } }`).join('');

/** Lamps in the town, and how far a point lies inside the airport's own ground. */
export const SFO_LAMPS = { town: 'vWorld.x < -250. || vWorld.z > 1900.', inside: 'min(min(vWorld.x + 250., 3700. - vWorld.x), min(vWorld.z + 1000., 1900. - vWorld.z))' };

/** Paint is worn off a runway where the wheels come down: how much rubber lies at a point of it. */
export const SFO_RUBBER = `vec2 p = vWorld.xz; float rw = -1e4, L = 1.; vec2 q = vec2(0.), ends = vec2(0.), used = vec2(0.);${RUNWAYS}
  float soot = rw > 0. ? min(rubber(q, ends, used), 1.) : 0.;`;

/** Slabs of concrete and laid asphalt, with their joints, oil and rubber: `concrete` and `asphalt` at a point p, `ramp` between them. */
export const PAVED = /* glsl */ `      vec2 s = p / 7.62, cell = floor(s); vec3 concrete = vec3(0.), asphalt = vec3(0.);
      if (ramp > 0.) {
        float own = hash12(cell);
        concrete = vec3(.325, .32, .302) * (1. + (own - .5) * .085 * shown(9.) + (hash12(floor(s / vec2(5., 3.)) + 9.) - .5) * .045 * shown(20.) + n2 * .16 + n3 * .24) * gGrain.g * mix(1., tone, .8);
        concrete = mix(concrete, concrete * vec3(1.09, 1.08, 1.055), step(.982, own) * shown(9.));
        { vec2 bigger = floor(p / vec2(22.86, 15.24)); concrete = mix(concrete, concrete * vec3(.89, .89, .9), step(.955, hash12(bigger + 31.)) * shown(20.)); }
        concrete *= 1. - .5 * max(stripe(p.x + .04, 7.62, 0., .08), stripe(p.y + .04, 7.62, 0., .08));
        concrete *= 1. - .22 * smoothstep(.62, .86, texture2D(uNoise, p / 11. + n3).b * .7 + texture2D(uNoise, p / 47.).b * .42);
        if (gate < 5.) concrete *= 1. - .34 * exp(-pow(gate / 1.6, 2.)) * smoothstep(.35, .7, texture2D(uNoise, p / 9.).b + .2);
        concrete *= 1. - .2 * exp(-pow(taxi / 3.2, 2.)); // the lanes between the piers are dark with rubber
        { float wash = texture2D(uNoise, p / 173.).g * .55 + texture2D(uNoise, p.yx / 71. + .3).r * .45; concrete *= 1. + (wash - .5) * .34; } // weathered in broad soft clouds, not slab by slab
        if (gate < 5.) { float scuff = texture2D(uNoise, p / 5.3).r * .6 + texture2D(uNoise, p.yx / 1.9).b * .5; // further from the lines there is nothing of either
        concrete *= 1. - .3 * exp(-pow((gate - 2.85) / .5, 2.)) * smoothstep(.3, .75, scuff) - .16 * exp(-pow(gate / .35, 2.)) * smoothstep(.35, .7, scuff); }
        // the crushable beds past the runway ends: pale blocks, with none of a ramp's oil and rubber
        if (tone > 1.3) { float bed = smoothstep(1.3, 1.37, tone); vec2 b = p / 2.44; vec3 block = vec3(.41, .405, .385) * (1. + (hash12(floor(b)) - .5) * .07 * shown(3.) + n2 * .08) * mix(1., gGrain.g, .35) * (1. - .16 * max(stripe(p.x, 2.44, 0., .05), stripe(p.y, 2.44, 0., .05)) * shown(.6)); concrete = mix(concrete, block, bed); if (bed > .5) gate = 99.; }
        if (gate < 90. && shown(.4) > 0.) { float drip = smoothstep(.74, .84, texture2D(uNoise, p / 2.3).b * .62 + texture2D(uNoise, p / .7 + .4).r * .38 + .16 * exp(-pow(gate / 5., 2.))); concrete = mix(concrete, vec3(.075, .07, .062), drip * .5 * shown(.4)); }
      }
      if (ramp < 1.) {
        asphalt = vec3(.142, .143, .14) * (1. + n2 * .2 + n3 * .3) * gGrain.r * mix(tone * sqrt(max(tone, 1.)), 1., runway);
        asphalt *= 1. + (hash12(floor(p / vec2(61., 61.)) + 5.) - .5) * .12; // relaid piece by piece
        asphalt *= 1. - .3 * stripe(p.y + 2., 7.62, 0., .06) * shown(1.);
        if (shown(.5) > 0.) { vec2 cr = vec2(p.x + (texture2D(uNoise, p.yy / vec2(23., 57.) + .3).r - .5) * 1.6, floor((p.y + 2.) / 7.62)); float bit = floor(cr.x / 13.), where = (bit + .2 + .6 * hash12(vec2(bit, cr.y))) * 13.;
        asphalt *= 1. - step(.72, hash12(vec2(bit, cr.y + 40.))) * (1. - smoothstep(.02, .05 + fwidth(p.x), abs(cr.x - where))) * .38 * shown(.5); }
        asphalt *= 1. - .22 * exp(-pow(taxi / 3., 2.));
        if (leaf > 0.) { float scuff = texture2D(uNoise, p / 7.9).b * .6 + texture2D(uNoise, p / 1.3).r * .4; asphalt = mix(asphalt, mix(vec3(.077, .147, .088) * (1. + n2 * .3) * gGrain.r, asphalt, mix(smoothstep(.55, .85, scuff), .18, smoothstep(.1, .6, wide)) * .6), leaf); }
      }
`;

export const SFO_COLOR = /* glsl */ `
  vec2 p = vWorld.xz;
  vec2 un = inside(p, uNearR), um = inside(p, uMidR), uf = inside(p, uFieldR);
  float inNear = within(un), inMid = within(um), inField = within(uf);
  vec2 dx = dFdx(p), dy = dFdy(p);
  float wide = max(max(abs(dx.x), abs(dy.x)), max(abs(dx.y), abs(dy.y))) * 1.4; /*GRAIN*/
  vec4 f = vec4(0.), worn = vec4(0.); if (inField > 0.) { vec2 fx = dx / uFieldR.zw, fy = dy / uFieldR.zw; f = textureGrad(uField, uf, fx, fy); worn = textureGrad(uWear, uf, fx, fy);
    if (wide < .7 && f.r > .4 && max(f.g, f.b) < .6) { // old and new paving meet in a joint, not a haze: what lies between two tones goes to the nearer one, along the line half-way
      vec2 t = 1.25 / vec2(textureSize(uWear, 0)); float a = textureLod(uWear, uf + vec2(t.x, 0.), 0.).b, b = textureLod(uWear, uf - vec2(t.x, 0.), 0.).b, c = textureLod(uWear, uf + vec2(0., t.y), 0.).b, d = textureLod(uWear, uf - vec2(0., t.y), 0.).b;
      float low = min(min(a, b), min(c, d)), high = max(max(a, b), max(c, d)), step2 = high - low; worn.b = mix(worn.b, mix(low, high, smoothstep(.32, .68, (worn.b - low) / max(step2, .001))), smoothstep(.03, .08, step2) * (1. - smoothstep(.45, .7, wide)));
    } }
  float edge = (f.r * 255. - 128.) / 8.;
  bool covered = inField >= 1. && edge > 3. + wide;
  vec3 coast = covered ? vec3(0.) : textureGrad(uMask, um, dx / uMidR.zw, dy / uMidR.zw).rgb; float rocky = coast.g * 21.25; // how wide the bank of rock is here
  float sea = covered ? -60. : mix((texture2D(uMaskFar, inside(p, uFarR)).r - .502) * 640., (coast.r - .502) * 127., inMid);
  bool deep = sea > 15.;
  float n1 = texture2D(uNoise, p / 3.1).r - .5, n2 = texture2D(uNoise, p.yx / 23. + .3).b - .5, n3 = texture2D(uNoise, p / 170.).g - .5;
  gGrain = textureLod(uDetail, vec2(.5), 12.).rgb * 2.; if (!deep && wide < 5.) gGrain = mix(grain(p), gGrain, smoothstep(2.5, 5., wide));
  vec3 c = vec3(0.); gGloss = 0.; gPave = 0.;
  if (!deep) {
  float yard = 1. - smoothstep(-30., 0., max(max(-250. - p.x, p.x - 3700.), max(-1030. - p.y, p.y - 1850.))); // the airport's own land
  if (!covered) {
    if (inNear < 1.) { c = texture2D(uFar, inside(p, uFarR)).rgb; if (inMid > 0.) c = mix(c, textureGrad(uMid, um, dx / uMidR.zw, dy / uMidR.zw).rgb, inMid); }
    if (inNear > 0.) c = mix(c, textureGrad(uNear, un, dx / uNearR.zw, dy / uNearR.zw).rgb, inNear);
    c *= 1. + n1 * .42 * shown(.12) + n2 * .22; c *= mix(1., gGrain.b, .8);
    float lawn = smoothstep(.01, .05, c.g - max(c.r, c.b)) * shown(.25); if (lawn > 0.) c *= mix(1., .62 + .5 * texture2D(uNoise, p / .8).r + .3 * texture2D(uNoise, p.yx / 4.7).b, lawn);
    // inside the freeway's loops and round the roads to the terminals: ground cover and dry grass, which the picture shows bleached; west of them, the yards of the workshops
    float loops = smoothstep(150., 260., p.x) * (1. - smoothstep(1240., 1300., p.x)) * smoothstep(0., 80., p.y - mix(380., 900., smoothstep(700., 740., p.x))) * (1. - smoothstep(1930., 2010., p.y));
    float yards = (1. - smoothstep(150., 260., p.x)) * smoothstep(-520., -420., p.x) * smoothstep(380., 420., p.y) * (1. - smoothstep(1050., 1120., p.y));
    float bleached = smoothstep(.2, .36, dot(c, vec3(.3, .5, .2)) + n3 * .06); c = mix(c, vec3(.125, .125, .06) * (1. + n3 * .5 + n2 * .4), bleached * loops * .9); c = mix(c, c * .62, bleached * yards);
    float town = 1. - smoothstep(.7, 3., wide);
    if (town > 0.) { // the town from a plane: the blurred picture read as street, yard, slab or garden
      float ragged = n2 * .7 + n1 * .6, light = dot(c, vec3(.3, .5, .2)), clump = texture2D(uNoise, p / 2.6).r;
      float shops = smoothstep(-700., -680., p.x) * (1. - smoothstep(-342., -330., p.x)) * smoothstep(-480., -460., p.y) * (1. - smoothstep(60., 80., p.y)); // paved all over, round the maintenance base
      float green = smoothstep(.004, .016, c.g - max(c.r, c.b) + ragged * .014) * (1. - shops), earth = smoothstep(.095, .115, light + ragged * .05) * smoothstep(-.004, .02, c.r - c.b + ragged * .01), slab = max(smoothstep(.27, .3, light + ragged * .06), bleached * max(loops, yards));
      vec3 t = vec3(.088, .089, .09) * gGrain.r; t = mix(t, mix(mix(mix(vec3(.172, .134, .097), vec3(.115, .114, .062), smoothstep(.44, .6, texture2D(uNoise, p / 83.).g * .6 + clump * .4)), vec3(.25, .21, .145), yards), mix(vec3(.178, .164, .128), vec3(.108, .118, .07), smoothstep(.42, .62, texture2D(uNoise, p / 37.).b * .6 + clump * .4)), max(smoothstep(-180., -330., p.x), smoothstep(2060., 2180., p.y + p.x * .55 * step(0., p.x)))) * gGrain.b, earth); // brown and olive meadows by the freeway; past them gardens, with pale paving and dull grass 
      float tufts = texture2D(uNoise, p / 5.1).b * .6 + texture2D(uNoise, p.yx / 1.7).r * .4;
      vec3 cover = mix(vec3(.15, .135, .07), vec3(.062, .088, .034), smoothstep(.4, .62, texture2D(uNoise, p / 61.).g * .6 + texture2D(uNoise, p.yx / 17.).b * .4)) * (.6 + .75 * tufts) * gGrain.b;
      t = mix(t, mix(mix(vec3(.235, .226, .208), vec3(.15, .148, .142), yards) * gGrain.g, cover, loops), slab);
      t = mix(t, vec3(.142, .138, .129) * gGrain.r * (.9 + .2 * smoothstep(.12, .2, light)), shops); t = mix(t, mix(vec3(.05, .075, .03), vec3(.12, .15, .06), clump) * gGrain.b, green); t *= 1. + n2 * .25 + n3 * .3; c = mix(c, mix(t, mix(vec3(light), t, loops), .22), town * mix(.85, .97, loops)); }
  }
  if (inField > 0.) {
    float taxi = worn.r * 6., gate = worn.g * 6., tone = worn.b * 1.992, rw = -1e4, L = 1.; vec2 q = vec2(0.), ends = vec2(0.), used = vec2(0.);${RUNWAYS}
    float pave = clamp(edge / max(fwidth(edge), .08) + .5, 0., 1.), runway = clamp(rw / max(fwidth(rw), .05) + .5, 0., 1.);
    #define SIDE(v) clamp(((v) * 255. - 128.) / 8. / max(wide * .7, .1) + .5, 0., 1.)
    float ramp = SIDE(f.g) * (1. - runway), leaf = SIDE(f.b) * (1. - runway); // concrete where planes stand; painted green between the taxiways
    if (pave < 1.) { // the infield: straw and bare earth, greener where water stands, as dark and pale as it was measured
      float shore = smoothstep(4., -10., sea), blot = texture2D(uNoise, p / 200. + .41).b * .6 + texture2D(uNoise, p.yx / 80. + .17).b * .4, dry = texture2D(uNoise, p / 170. + .63).b * .55 + texture2D(uNoise, p.yx / 70. + .11).b * .45, tuft = texture2D(uNoise, p / 2.7).r;
      float close = 1. - smoothstep(1.5, 9., wide), green = clamp((blot - .5) * 6., 0., 1.) * close, straw = smoothstep(.4, .66, texture2D(uNoise, p / 47. + .29).r * .45 + texture2D(uNoise, p.yx / 13.).r * .3 + tuft * .25) * (1. - smoothstep(1., 8., wide)), bare = smoothstep(.5, .68, dry + (n1 + n2) * .12) * (1. - green) * close, rust = clamp((.44 - blot) * 6., 0., 1.) * (1. - bare) * close;
      vec3 grass = mix(vec3(.27, .228, .135), vec3(.19, .195, .09), green * .6); grass = mix(grass, vec3(.2, .158, .09), max(rust * .5, .75 * smoothstep(.86, .62, tone))); grass *= 1. + (blot - .5) * .75 * close; grass = mix(grass * (1. - .22 * (1. - smoothstep(1., 6., wide))), vec3(.38, .335, .23), straw * .5); grass = mix(grass, vec3(.4, .36, .29), max(bare * .75, .8 * smoothstep(1.02, 1.4, tone + n2 * .35)));
      grass *= mix(1., clamp(tone, .45, 1.8), .75) * (.87 + .24 * tuft * mix(1., .6, smoothstep(1., 5., wide))) * mix(1., gGrain.b, .9) * (1. + n2 * .3) * mix(vec3(.98, .9, .7), vec3(.97, .92, .82), smoothstep(1.02, 1.4, tone + n2 * .35));
      grass = mix(grass, dot(grass, vec3(.3, .6, .1)) * vec3(1.06, 1.05, .56), smoothstep(.4, .64, blot + (tuft - .5) * .16) * .55 * (1. - bare)); // olive where it held its water
      grass *= 1. - .07 * stripe(p.y + n2 * 3., 11., 0., 5.5) * shown(4.); // mown in strips
      // the bay's edge is heaped with broken rock
      float rock = .5, gap = .3; if (rocky > .3 && wide < 1.6) { vec2 rk = p / 1.1 + n1 * .7, rc = floor(rk); float one = 9., two = 9.; for (int i = 0; i < 9; i++) { vec2 at = rc + vec2(float(i % 3), float(i / 3)) - 1., d = at + .15 + .7 * vec2(hash12(at), hash12(at + 41.)) - rk; float l = length(d); if (l < one) { two = one; one = l; rock = hash12(at + 17.); } else two = min(two, l); } gap = two - one; }
      vec3 stone = mix(vec3(.19, .172, .142), vec3(.105, .1, .06), smoothstep(.5, .66, texture2D(uNoise, p / 37.).b * .6 + texture2D(uNoise, p.yx / 9.).r * .4) * .8) * (.5 + .85 * mix(rock, .5, smoothstep(.4, 1.6, wide))) * mix(.5 + .5 * smoothstep(0., .5, gap), .78, smoothstep(.3, 1.2, wide)); stone = mix(stone, vec3(.034, .042, .026), smoothstep(-.42 * rocky, -.1 * rocky, sea + n2) * .85); // scrub along the top, weed where the tide reaches
      float bank = smoothstep(.5, 1.5, rocky) * smoothstep(-rocky - .8 - wide, -rocky + .4 + wide, sea + n2 * 1.2) * (1. - smoothstep(1., 2., sea)) * (1. - coast.b);
      float hedge = SIDE(f.b); if (hedge > 0.) { // planted: ivy, clipped shrubs and bark between the roads
        float clump = texture2D(uNoise, p / 3.7).b * .6 + texture2D(uNoise, p.yx / 1.3).r * .4; vec3 ivy = mix(vec3(.15, .118, .078), mix(vec3(.052, .078, .03), vec3(.1, .125, .046), clump), smoothstep(.22, .46, clump + n2 * .2)) * mix(1., gGrain.b, .8) * (1. + n3 * .5);
        grass = mix(grass, ivy, hedge); }
      c = mix(c, grass, max(smoothstep(.12, .3, tone) * yard, hedge) * shore); 
      if (coast.b > 0.) { // the salt marsh: a white crust, and dark red weed towards the water
        float weed = smoothstep(.42, .52, texture2D(uNoise, p / 130.).b * .62 + texture2D(uNoise, p.yx / 31.).b * .28 + texture2D(uNoise, p / 5.).r * .1 + .42 * smoothstep(-38., -12., sea) - .14), clump = texture2D(uNoise, p / 2.1).r;
        vec3 salt = vec3(.47, .44, .39) * (1. + n2 * .3 + n1 * .12) * mix(1., gGrain.b, .5), plant = mix(mix(vec3(.095, .058, .038), vec3(.12, .108, .046), smoothstep(.25, .75, texture2D(uNoise, p.yx / 57.).b * .7 + texture2D(uNoise, p / 7.).r * .3)), vec3(.115, .108, .06), smoothstep(-16., -3., sea) * .8) * (.55 + .9 * clump) * mix(1., gGrain.b, .8);
        c = mix(c, mix(salt, plant, weed), coast.b * (1. - smoothstep(-1., 1., sea))); }
      c = mix(c, stone, bank * inField);
    }
    if (pave > 0.) {
${PAVED}      vec3 k = mix(asphalt, concrete, ramp);
      if (runway > 0.) {
        float laid = clamp(tone, .12, 1.5), drag = texture2D(uNoise, vec2(q.x / 310., q.y / 9.)).r * .6 + texture2D(uNoise, vec2(q.x / 47., q.y / 1.7)).b * .4; // each stretch as dark as it was measured, with the rubber on it drawn out lengthwise
        vec3 r = vec3(.142, .143, .141) * laid * (1. + (drag - .5) * mix(.9, .25, smoothstep(.3, .8, laid))) * (1. + (hash12(vec2(floor((q.y + 200.) / 7.62), 3.)) - .5) * .16 + n2 * .16) * gGrain.r; r *= 1. - .12 * stripe(q.x, .038, 0., .007) * shown(.03);
        k = mix(k, mix(r, vec3(.024), min(rubber(q, ends, used), 1.) * .3 * shown(1.2)), runway);
      }
      c = mix(c, k, pave * inField); gPave = pave * inField; gGloss = (1. - ramp) * .12;
    }
  }
  } // not deep
  c = mix(c, c * vec3(1.075, 1., .9), max(inMid, inField) * (1. - gPave)); // the low sun of the bay, on ground that is a little brown to begin with
  gWater = smoothstep(-.8, .8, sea + n2 * 1.2) * (1. - gPave);
  if (gWater > 0.) { // the bay here is shallow: green-brown over the mud, grey-green further out
    float depth = smoothstep(0., 260., sea);
    vec3 w = mix(vec3(.056, .076, .078), vec3(.02, .043, .056), depth); w = mix(w, c * .5, (1. - smoothstep(0., 14., sea)) * .6);
    c = mix(c, w, gWater);
  }
  diffuseColor.rgb = c;
`;
