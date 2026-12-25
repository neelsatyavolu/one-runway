// Building fronts: a profile swept round an outline, frames set into it, and the material that dresses them.
// Glass shows a lit hall behind it, worked out from the eye's direction, with the sky and ramp reflected over it.
import { MeshStandardMaterial, ShapeUtils, Vector2, Vector3 } from 'three';
import { patch } from './shared.ts';
import { SURVEYED } from './site.ts';
import { type Builder, type RGB, outset } from './solids.ts';

export type Outline = readonly (readonly [number, number])[];
/** Surfaces the shader knows. The number rides in the colour's fourth place, over 32. */
export const SKIN = { plain: 0, hall: 1, base: 2, panel: 3, roof: 4, deck: 5, soffit: 6, hangar: 7, teal: 8, lobby: 9, office: 10, louvre: 11, cab: 12, park: 13, paving: 14 } as const;
export type Skin = keyof typeof SKIN;
export const skin = (s: Skin): number => SKIN[s] / 32;

/** From (out, y) of the last step to this one: how far out from the outline, how high, and what the strip is made of. */
export interface Step { out: number; y: number; skin: Skin; colour: RGB }

const anticlockwise = (o: Outline): Outline => (ShapeUtils.area(o.map(([x, z]) => new Vector2(x, z))) < 0 ? [...o].reverse() : o);

/** Sweeps the profile round the outline. Wall uv: metres along, metres above the hall's floor. */
export function sweep(b: Builder, outline: Outline, start: readonly [number, number], steps: readonly Step[], floor: number, from = 0): void {
  const o = anticlockwise(outline), rings = [start[0], ...steps.map((s) => s.out)].map((d) => (Math.abs(d) < 0.01 ? o : outset(o, d)));
  const ys = [start[1], ...steps.map((s) => s.y)], keep = b.tag;
  steps.forEach((s, k) => {
    b.tag = skin(s.skin); let along = from; const lo = rings[k]!, hi = rings[k + 1]!, y0 = ys[k]!, y1 = ys[k + 1]!;
    if (Math.abs(y1 - y0) < 0.005 && Math.abs((k ? steps[k - 1]!.out : start[0]) - s.out) < 0.005) return;
    for (let i = 0; i < o.length; i++) {
      const j = (i + 1) % o.length, a = o[i]!, c = o[j]!, L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.02) continue;
      const nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L, rise = y1 - y0, run = s.out - (k ? steps[k - 1]!.out : start[0]), R = Math.hypot(rise, run) || 1;
      b.quad(new Vector3(lo[i]![0], y0, lo[i]![1]), new Vector3(hi[i]![0], y1, hi[i]![1]), new Vector3(hi[j]![0], y1, hi[j]![1]), new Vector3(lo[j]![0], y0, lo[j]![1]),
        new Vector3((nx * rise) / R, -run / R, (nz * rise) / R), s.colour, [along, y0 - floor, along, y1 - floor, along + L, y1 - floor, along + L, y0 - floor]);
      along += L;
    }
  });
  b.tag = keep;
}
/** A flat lid. Its uv is the ground plan, so roofs can carry seams. */
export function lid(b: Builder, outline: Outline, y: number, colour: RGB, s: Skin = 'roof'): void {
  const o = anticlockwise(outline), keep = b.tag; b.tag = skin(s); b.face(o, y, colour); b.tag = keep;
}
/** Every `gap` metres along the outline: the place, the way along and the way out. `where` picks which walls. */
export function along(outline: Outline, gap: number, each: (x: number, z: number, heading: number, nx: number, nz: number, i: number) => void, where: (x: number, z: number, nx: number, nz: number) => boolean = () => true): void {
  const o = anticlockwise(outline); let left = gap / 2, n = 0;
  for (let i = 0; i < o.length; i++) {
    const a = o[i]!, c = o[(i + 1) % o.length]!, L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.02) continue;
    const dx = (c[0] - a[0]) / L, dz = (c[1] - a[1]) / L;
    for (; left < L; left += gap, n++) { const x = a[0] + dx * left, z = a[1] + dz * left; if (where(x, z, dz, -dx)) each(x, z, Math.atan2(dz, dx), dz, -dx, n); }
    left -= L;
  }
}
/** Upright bars set out from the wall. */
export function bars(b: Builder, outline: Outline, gap: number, out: number, y0: number, y1: number, wide: number, deep: number, colour: RGB, where?: (x: number, z: number, nx: number, nz: number) => boolean): void {
  const keep = b.tag; b.tag = skin('plain');
  along(outline, gap, (x, z, h, nx, nz) => { b.box(x + nx * out, y0, z + nz * out, wide, y1 - y0, deep, colour, h); }, where);
  b.tag = keep;
}

export const PARS = /* glsl */ `
vec3 gFrame = vec3(0.); float gGlass = 0.; float gRough = .75; vec3 gSeen = vec3(0.);
/** The sky seen in a direction; below the horizon, sunlit ground. */
vec3 skyAt(vec3 d) {
  vec3 s = texture2D(uSkyMap, vec2(atan(d.z, d.x) / 6.2831853 + .5, sqrt(max(d.y, .012) / 1.5707963) * .995 + .0025)).rgb;
  vec3 up = texture2D(uSkyMap, vec2(.5, .75)).rgb;
  return mix(up * vec3(.62, .58, .5), s, smoothstep(-.03, .05, d.y));
}
/** A hall behind the glass: at (u, v) on the pane, looking along r in wall space (along, up, in). H high, deep, bay wide. */
vec3 hallBehind(vec2 at, vec3 r, float H, float deep, float bay, vec3 day, float lit, vec3 back) {
  r = normalize(r + vec3(1e-4)); float bayAt = floor(at.x / bay); vec3 p = vec3(at.x, at.y, 0.);
  float tz = deep / max(r.z, .001), ty = (r.y > 0. ? H - p.y : -p.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y), t = min(tz, ty);
  vec3 q = p + r * t; vec3 c;
  vec3 warm = vec3(1., .86, .66);
  float wide = fwidth(q.x), w = wide + fwidth(q.z), rows = stripe(q.z, 4.2, 0., .32); // outside the branches below, where derivatives are undefined
  float fall = exp(-q.z / 9.); // daylight from the window dies away inside
  if (ty < tz) {
    if (r.y > 0.) { float lamp = rows * step(.22, fract(q.x / 6.)) * (1. - smoothstep(1.5, 5., w)); c = vec3(.62, .6, .56) * (day * (.18 + .5 * fall) + warm * lit * .34) + warm * lamp * (1.1 * lit + .5); }
    else { vec3 floorC = mix(vec3(.46, .43, .38), vec3(.3, .32, .34), step(3.4, q.z) * step(q.z, 9.)); c = floorC * (day * (.2 + .7 * fall) + warm * lit * .42); }
  } else {
    float shop = hash12(vec2(floor(q.x / 7.3), 4.)); float at7 = fract(q.x / 7.3); float sign = step(3.1, q.y) * step(q.y, 3.7) * step(.45, shop) * step(.25, at7) * step(at7, .25 + .4 * shop);
    vec3 b2 = mix(back, vec3(.2, .2, .21), step(.7, shop)); b2 *= 1. - .45 * step(q.y, 2.9) * step(.12, at7) * step(at7, .88); // shopfronts are darker than the wall over them
    b2 *= 1. + .35 * smoothstep(H - 3., H, q.y); b2 *= .96 + .08 * step(.5, fract(q.x / 1.2)) * (1. - smoothstep(.2, .8, wide));
    // each waiting room has its own light: some bright, some dimmed after the last flight, some cooler; and at night the shops glow from inside
    float hall = floor(q.x / 29.2), dim = .45 + .75 * hash12(vec2(hall, 21.)); vec3 tone = mix(vec3(1., .82, .58), vec3(.86, .95, 1.), step(.66, hash12(vec2(hall, 8.))));
    float open = step(q.y, 2.9) * step(.12, at7) * step(at7, .88) * step(.4, shop); vec3 goods = mix(vec3(.75, .5, .3), vec3(.5, .62, .7), hash12(vec2(floor(q.x * 1.7), floor(q.y * 2.2)))) * (.35 + .8 * hash12(vec2(floor(q.x * 3.1), floor(q.y * 2.2) + 3.)));
    c = b2 * (day * .2 + tone * lit * .5 * dim * (.55 + .6 * smoothstep(0., H, q.y))) + goods * open * lit * .75 + mix(vec3(1., .75, .4), vec3(.5, .8, 1.), step(.6, shop)) * sign * (.16 + .7 * lit) * step(q.y, H - .5);
  }
  { // round columns down the middle of the hall
    float z = 6.6, k = z / max(r.z, .001); if (k < t) { vec2 s = p.xy + r.xy * k; float off = (fract(s.x / 9.1) - .5) * 9.1; if (abs(off) < .42 && s.y > 0. && s.y < H) c = vec3(.6, .58, .54) * (.45 + .55 * sqrt(1. - off * off / .18)) * (day * (.2 + .5 * exp(-z / 9.)) + warm * lit * .5); }
  }
  // seats and people stand on three planes inside
  for (int i = 0; i < 3; i++) {
    float z = i == 0 ? 2.2 : i == 1 ? 4.6 : 8.4, k = z / max(r.z, .001); if (k >= t) continue;
    vec2 s = p.xy + r.xy * k; if (s.y < 0. || s.y > 2.) continue;
    float seat = step(s.y, .85) * step(.18, fract(s.x / .62)) * step(.34, hash12(vec2(floor(s.x / 6.2), float(i) + 2.)));
    float id = floor(s.x / 1.15 + float(i) * .37); float who = hash12(vec2(id, float(i) + 11.)); vec2 g = vec2(fract(s.x / 1.15 + float(i) * .37) - .5, s.y);
    float tall = 1.55 + .25 * hash12(vec2(id, 5.)), body = step(abs(g.x), .17 - .06 * step(tall * .8, g.y)) * step(g.y, tall) * step(who, .22);
    float m = max(seat, body); if (m < .5) continue;
    vec3 cloth = vec3(.06, .065, .08); if (body > .5) { cloth = mix(vec3(.03, .035, .05), mix(vec3(.34, .32, .29), vec3(.2, .07, .05), step(.85, hash12(vec2(id, 1.)))), hash12(vec2(id, 2.)) * hash12(vec2(id, 9.))) * (g.y < tall * .5 ? .6 : 1.); if (body > .5 && g.y > tall * .87) cloth = mix(vec3(.05, .03, .02), vec3(.34, .22, .15), hash12(vec2(id, 6.))); }
    c = cloth * (day * (.2 + .55 * exp(-z / 9.)) + warm * lit * .4);
  }
  return c;
}
/** Glass: what is behind, tinted, under a reflection that grows toward grazing. */
void glaze(vec2 uv, float H, float deep, vec3 back, vec3 tint, vec2 pane, float mirror) {
  vec3 n = normalize(vWorldN), d = normalize(vWorld - cameraPosition), t = normalize(vec3(n.z, 0., -n.x) + vec3(1e-5));
  if (dot(dFdx(vWorld), t) * dFdx(uv.x) + dot(dFdy(vWorld), t) * dFdy(uv.x) < 0.) t = -t;
  vec2 id = floor(uv / pane); vec2 bend = (vec2(hash12(id + 2.), hash12(id + 7.)) - .5) * .009; // no two panes sit quite flat
  vec3 up = texture2D(uSkyMap, vec2(.5, .75)).rgb, r = reflect(d, normalize(n + t * bend.x + vec3(0., bend.y, 0.)));
  float cosine = clamp(-dot(d, n), 0., 1.), f = mirror + (1. - mirror) * pow(1. - cosine, 4.);
  float lit = uDark * .95 + .12;
  vec3 inside = hallBehind(uv, vec3(dot(d, t), d.y, -dot(d, n)), H, deep, pane.x * 4., up * 1.5, lit, back) * tint;
  float frame = max(stripe(uv.x, pane.x, 0., .075), stripe(uv.y, pane.y, 0., .085));
  gGlass = 1. - frame; gSeen = mix(inside, skyAt(r), f) * gGlass;
  gFrame = mix(vec3(.012), vec3(.42, .43, .43), frame);
}
`;
const COLOR = /* glsl */ `
  int kind = int(floor(vColor.a * 32. + .5)); vec2 uv = vSurf; vec2 fw = fwidth(uv);
  float grime = texture2D(uNoise, vec2(uv.x / 17., uv.y / 9.)).b;
  if (kind == 1) glaze(uv, 10., 17., vec3(.5, .36, .24), vec3(.86, .93, .92), vec2(1.52, 2.35), .16);
  else if (kind == 9) glaze(uv, 14.5, 24., vec3(.55, .42, .29), vec3(.95, .97, .95), vec2(2.4, 4.3), .13);
  else if (kind == 8) glaze(uv, 4.1, 9., vec3(.3, .3, .3), vec3(.12, .62, .62), vec2(1.6, 2.05), .24);
  else if (kind == 10) { float level = floor(uv.y / 4.); vec2 q = vec2(uv.x + level * 41.3, mod(uv.y, 4.)); glaze(q, 3.4, 8., vec3(.42, .4, .37), vec3(.62, .74, .78), vec2(1.5, 1.7), .22);
    float suite = floor(q.x / 6.), pane = floor(q.x / 1.5), r = hash12(vec2(suite, level + 5.)), down = r < .35 ? 0. : (.25 + .75 * r) * (.8 + .3 * hash12(vec2(pane, level))); // blinds, let down to where each office likes them
    float blind = step(3.4 * (1. - down), q.y) * step(q.y, 3.4) * gGlass; gSeen = mix(gSeen, gSeen * .5 + mix(vec3(.1, .125, .15), vec3(.3, .29, .27), uDark) * (1. - .2 * stripe(q.y, .12, 0., .03) * shown(.1)) * mix(.55, .75 * step(.4, fract(r * 7.)), uDark), blind); }
  if (kind == 1 || kind >= 8 && kind <= 10) diffuseColor.rgb = gFrame;
  else if (kind == 12) { diffuseColor.rgb = vec3(.02, .035, .035); gRough = .06; }
  else if (kind == 2) {
    // the working level: cast panels with doors, vents, bumper rails and years of ramp dirt
    float u = uv.x / 6.1, id = floor(u), f = fract(u) * 6.1, y = vWorld.y, r = hash12(vec2(id, 9.)), show = 1. - smoothstep(.05, .3, fw.x / 6.);
    diffuseColor.rgb *= .92 + .14 * hash12(vec2(id, 2.)) * show; diffuseColor.rgb *= 1. - .35 * stripe(uv.x, 6.1, 0., .045) - .25 * stripe(y - .02, 2.3, 0., .03);
    float wide = r < .3 ? 3.6 : 1.1, high = r < .3 ? 3.7 : 2.2, door = step(1.1, f) * step(f, 1.1 + wide) * step(.02, y) * step(y, high) * step(r, .62) * show;
    vec3 leaf = r < .3 ? vec3(.44, .45, .45) * (1. - .22 * stripe(y, .34, 0., .05)) : vec3(.16, .2, .23); diffuseColor.rgb = mix(diffuseColor.rgb, leaf, door);
    float frame = max(line(f - 1.1, .05), line(f - 1.1 - wide, .05)) * step(y, high) * step(r, .62) * show; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.08), frame * .8);
    float vent = step(.72, r) * step(1.4, f) * step(f, 3.4) * step(2.5, y) * step(y, 3.7) * show; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13) * (1. - .5 * stripe(y, .16, 0., .07)), vent);
    float rail = step(.55, y) * step(y, .78); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.02), vec3(.62, .42, .03), step(.5, fract((uv.x + y) / .9))), rail * show * .85);
    diffuseColor.rgb *= 1. - (.32 * (1. - smoothstep(0., 1.5, y)) + .16 * grime) * (.6 + .6 * grime);
  } else if (kind == 3) {
    float seam = stripe(uv.x, 3.04, 0., .025) + stripe(uv.y, 1.52, 0., .025); vec2 id = floor(uv / vec2(3.04, 1.52));
    diffuseColor.rgb *= (1. - .3 * min(seam, 1.)) * (.97 + .05 * hash12(id)); diffuseColor.rgb *= 1. - .1 * smoothstep(.55, .9, texture2D(uNoise, vec2(uv.x / 2.3, uv.y / 40.)).r); gRough = .42;
  } else if (kind == 4) {
    vec2 p = vWorld.xz; diffuseColor.rgb *= .86 + .22 * texture2D(uNoise, p / 31.).g; diffuseColor.rgb *= 1. - .14 * stripe(p.x, 3.05, 0., .06);
    diffuseColor.rgb *= 1. - .2 * smoothstep(.6, .85, texture2D(uNoise, p / 73. + .4).b); gRough = .88;
  } else if (kind == 5) {
    float v = mod(vWorld.y + 3.1, 3.2), open = step(1.15, v) * step(v, 2.85); float x = fract(uv.x / 8.2); vec2 bay = vec2(floor(uv.x / 8.2), floor((vWorld.y + 3.1) / 3.2));
    // whole bays are either screened or open; an open one shows the lit ceiling and the backs of parked cars
    float slat = stripe(uv.x, .52, 0., .3) * step(.3, hash12(bay + 7.)); float car = step(.12, x) * step(x, .88) * step(.25, hash12(vec2(floor(uv.x / 2.73), bay.y)));
    vec3 dark = mix(vec3(.022, .023, .025), vec3(.075, .074, .07), smoothstep(2.1, 2.85, v)) + vec3(.1) * step(.93, x);
    float body = car * (1. - smoothstep(.9, 1.16, abs(mod(uv.x, 2.73) - 1.365))) * step(v, 1.75 - .25 * smoothstep(.7, 1.1, abs(mod(uv.x, 2.73) - 1.365)));
    dark = mix(dark, vec3(.05, .055, .065) * (.5 + 2. * hash12(vec2(floor(uv.x / 2.73), bay.y + 3.))), body);
    diffuseColor.rgb = mix(diffuseColor.rgb * (.9 + .15 * grime), mix(dark, vec3(.66, .66, .64), slat * .9), open);
  } else if (kind == 6) { diffuseColor.rgb *= (1. - .28 * stripe(uv.x, .3, 0., .035)) * (.95 + .08 * grime); gRough = .5; }
  else if (kind == 7) { // ribbed cladding, and sliding doors in leaves with a row of panes along the top
    diffuseColor.rgb *= .84 + .16 * stripe(uv.x, .32, 0., .16) * shown(.2); float bay = fract(uv.x / 46.) * 46.;
    if (vWorld.y < 10.5 && bay > 7.4) { float leaf = stripe(uv.x, 5.4, 0., .2), rib = stripe(vWorld.y, 1.3, 0., .08) * shown(.2);
      diffuseColor.rgb = vec3(.17, .2, .225) * (1. - .45 * leaf - .15 * rib) * (.92 + .16 * hash12(vec2(floor(uv.x / 5.4), 3.)));
      if (vWorld.y > 7.6 && vWorld.y < 9.2 && leaf < .5) { diffuseColor.rgb = mix(vec3(.05, .065, .08), vec3(.75, .68, .5), uDark * .35); gRough = .2; } else gRough = .55;
    } else { gRough = .5; if (vWorld.y > 10.5 && vWorld.y < 10.9) diffuseColor.rgb *= .6; }
    diffuseColor.rgb *= 1. - .2 * (1. - smoothstep(0., 2., vWorld.y)) - .14 * grime; }
  else if (kind == 14) { vec2 p = vWorld.xz / vec2(1.2, .6); vec2 id = floor(vec2(p.x + .5 * mod(floor(p.y), 2.), p.y)); diffuseColor.rgb *= (.86 + .2 * hash12(id) * shown(1.)) * (1. - .3 * max(stripe(vWorld.z, .6, 0., .02), stripe(vWorld.x + .6 * mod(id.y, 2.), 1.2, 0., .02))); diffuseColor.rgb *= .8 + .3 * grime; gRough = .85; }
  else if (kind == 13) { gHigh = 1.; vec2 p = vWorld.xz${SURVEYED ? ' - vec2(277.5, 273.3)' : ''}; // the garage roof: rows of bays every 17 m, tyre lanes between them, oil where engines stand, slab joints and patches
    float row = mod(p.y - 515. + 8.5, 17.) - 8.5, inBay = 1. - step(2.7, abs(row)), mid = texture2D(uNoise, p / 13.).b, fine = texture2D(uNoise, p / 2.3).r, bay = mod(p.x - 884., 2.7) - 1.35, which = hash12(vec2(floor((p.x - 884.) / 2.7), floor((p.y - 506.5) / 17.)));
    diffuseColor.rgb *= .72 + .34 * texture2D(uNoise, p / 61.).g + .22 * mid; diffuseColor.rgb *= mix(1., .82 + .34 * fine, shown(.3));
    diffuseColor.rgb *= 1. - .3 * (1. - inBay) * (exp(-pow((abs(abs(row) - 6.) - .85) / .32, 2.)) * .8 + .4) * (.45 + mid);
    diffuseColor.rgb *= 1. - .55 * step(.3, which) * inBay * (1. - smoothstep(.1, .8, length(vec2(bay, (abs(row) - 1.2) * .7)) + .4 * (mid - .5)));
    diffuseColor.rgb *= 1. - .45 * max(line(mod(p.x, 8.1) - 4.05, .03), line(mod(p.y, 8.5) - 4.25, .03)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05), .55 * (1. - smoothstep(.004, .012, abs(texture2D(uNoise, p / 90.).b - .5))) * shown(.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55), .8 * inBay * stripe(p.x - 884., 2.7, 0., .11)); }
  else if (kind == 11) { diffuseColor.rgb *= 1. - .55 * stripe(vWorld.y, .24, 0., .12); }
`;
export function facade(): MeshStandardMaterial {
  return patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.9 }), {
    key: 'facade', pars: PARS, color: COLOR,
    surface: 'roughnessFactor = mix(gRough, .09, gGlass); metalnessFactor = 0.;',
    emissive: /* glsl */ `totalEmissiveRadiance += gSeen; int kind = int(floor(vColor.a * 32. + .5));
      if (uDark > .01) {
        if (kind == 2) totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .82, .55) * uDark * .5 * (1. - smoothstep(0., .5, abs(fract(vSurf.x / 12.2) - .5))) * smoothstep(0., 4.4, vWorld.y);
        if (kind == 13) { vec2 q = vec2(mod(vWorld.x - 884., 32.4) - 16.2, 0.); float a = q.x * q.x + (vWorld.z - 532.) * (vWorld.z - 532.), b = q.x * q.x + (vWorld.z - 566.) * (vWorld.z - 566.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .93, .8) * uDark * .75 * (1. / (1. + a / 40.) + 1. / (1. + b / 40.) + .04); }
        if (kind == 6) totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .8, .55) * uDark * .5;
        if (kind == 5) totalEmissiveRadiance += vec3(1., .88, .66) * .13 * uDark * step(1.9, mod(vWorld.y + 3.1, 3.2));
        if (kind == 12) totalEmissiveRadiance += vec3(.5, .75, .8) * .05 * uDark; }`,
  });
}
