// What the surveyed buildings are made of. The numbers of the kinds are those of tools/flightline/structures.py.
import { type Material, MeshStandardMaterial, type Texture } from 'three';
import { PARS as GLASS } from './facade.ts';
import { patch } from './shared.ts';
import { ATL } from './site.ts';

const VERTEX = 'attribute vec4 made; varying float vKind;', KIND = 'vKind = made.w;';
const PLAIN = /* glsl */ `varying float vKind; float gRough = .8, gMetal = 0., gGlow = 0.;
const vec3 COAT[15] = vec3[15](vec3(.66, .67, .66), vec3(.045, .05, .055), vec3(.3, .31, .32), vec3(.4, .385, .35), vec3(.42, .45, .47), vec3(.27, .265, .255), vec3(.17, .163, .15), vec3(.74, .74, .71), vec3(.5, .045, .03), vec3(.74, .47, .03), vec3(.5, .5, .48), vec3(.062, .074, .098), vec3(.46, .455, .43), vec3(.012, .15, .085), ${ATL ? 'vec3(.78, .78, .75)' : 'vec3(.56, .61, .66)'});
const vec2 SHEEN[15] = vec2[15](vec2(.42, .08), vec2(.48, .5), vec2(.46, .45), vec2(.85, 0.), vec2(.45, .5), vec2(.4, .7), vec2(.86, 0.), vec2(.8, 0.), vec2(.8, 0.), vec2(.8, 0.), vec2(.35, .3), vec2(.3, .25), vec2(.86, 0.), vec2(.5, 0.), ${ATL ? 'vec2(.6, 0.)' : 'vec2(.3, .35)'});`;
export function plainLook(): Material {
  return patch(new MeshStandardMaterial(), {
    key: 'sfo-plain', vertexPars: VERTEX, vertex: KIND, pars: PLAIN,
    color: `int k = int(vKind + .5); diffuseColor.rgb = COAT[k]; gRough = SHEEN[k].x; gMetal = SHEEN[k].y; gGlow = k == 10 ? 1. : 0.;
      float grime = texture2D(uNoise, (vWorld.xz + vWorld.yy) / 7.).b - .5; diffuseColor.rgb *= 1. + grime * (k == 14 ? .07 : .22);
      if (k == 3 || k == 6) diffuseColor.rgb *= 1. + (texture2D(uNoise, (vWorld.xz + vWorld.yx) / 1.7).r - .5) * .16 * shown(.25) - .2 * stripe(vWorld.y, 3.05, 0., .05) * (1. - abs(vWorldN.y));
      if (k == 4) diffuseColor.rgb *= 1. - .3 * stripe(vWorld.x + vWorld.z, .62, 0., .07);`,
    surface: 'roughnessFactor = gRough; metalnessFactor = gMetal;', emissive: 'totalEmissiveRadiance += vec3(1., .8, .5) * 2.2 * uDark * gGlow * (1. - smoothstep(.2, .4, vWorldN.y));',
  });
}

/** Places on the roofs' sheet are kept as -1..1. */
export function onSheet(sheet: Texture): void { sheet.repeat.set(0.5, 0.5); sheet.offset.set(0.5, 0.5); }
/** The picture of a garage's roof shows the cars of one day; here it is bare, with its bays painted, for cars of our own. */
const DECK = /* glsl */ `
      if (gHigh > .5) { diffuseColor.rgb = vec3(.36, .355, .335) * (1. + stain * .3 + broad * .25) * (.9 + .2 * texture2D(uNoise, p / 3.3).r); diffuseColor.rgb *= 1. - .3 * max(stripe(p.x, 18.3, 0., .1), stripe(p.y, 18.3, 0., .1)) * shown(1.); }`;
export function roofLook(sheet: Texture): MeshStandardMaterial {
  onSheet(sheet);
  return patch(new MeshStandardMaterial({ map: sheet, roughness: 0.86, envMapIntensity: 0.8 }), {
    key: 'sfo-roof', vertexPars: VERTEX, vertex: KIND, pars: 'varying float vKind;',
    color: `vec2 p = vWorld.xz; float stain = texture2D(uNoise, p / 19.).b - .5, broad = texture2D(uNoise, p.yx / 67. + .37).g - .5;
      diffuseColor.rgb *= 1. + (texture2D(uNoise, p / .83).r - .5) * .3 * shown(.12) + (texture2D(uNoise, p / 4.1).r - .5) * .2 * shown(.6) + stain * .15 + broad * .1;
      diffuseColor.rgb *= 1. - .12 * smoothstep(.66, .84, texture2D(uNoise, p / 31. + .11).g) * smoothstep(.7, .98, vWorldN.y); gHigh = step(.5, vKind);${ATL ? DECK : ''}`, // a car park's deck has lamps of its own
    emissive: 'totalEmissiveRadiance += vec3(.0076, .0086, .0104) * uDark * smoothstep(.2, .8, vWorldN.y);',
  });
}

const WALLS = /* glsl */ `
  int k = int(vKind + .5); float u = vSurf.x / 32., v = vSurf.y / 32., glass = 0., frame = 0.; vec2 pane = vec2(0.), room = vec2(7.2, 3.4); float share = .5; vec3 lamp = vec3(1., .8, .55);
  vec3 wall = vec3(.55), rim = vec3(.42, .44, .46), tint = vec3(.12, .17, .21);
  if (k <= 1) { // curtain wall
    float slab = stripe(v, 3.9, 0., .95); frame = max(stripe(u, 1.52, 0., .075), stripe(v - 2.5, 3.9, 0., .06)); glass = (1. - frame) * (1. - slab * .55) * step(.5, v);
    pane = vec2(floor(u / 1.52), floor(v / 3.9)); wall = vec3(.30, .33, .36); tint = mix(vec3(.17, .26, .35), vec3(.23, .30, .32), hash12(floor(vWorld.xz / 90.)));
    room = vec2(9.12, 3.9); share = .98; lamp = vec3(.9, .9, .7) * .42;
  } else if (k == 2) {
    float low = step(v, 4.4), up = v - 4.4, slab = stripe(up, 5.1, 0., .75), column = stripe(u, 14.4, 0., .55), fin = stripe(up - 4.2, 5.1, 0., .16), sheet = (1. - slab) * (1. - column) * (1. - low);
    frame = max(max(stripe(u, 1.8, 0., .08), stripe(up - 2.6, 5.1, 0., .07)), fin) * sheet; glass = sheet * (1. - frame); pane = vec2(floor(u / 1.8), floor(up / 2.55)); wall = mix(vec3(.56), vec3(.70), max(column, fin));
    float door = stripe(u, 7.2, 1.2, 5.) * step(v, 3.1) * step(.45, hash12(vec2(floor(u / 7.2), 3.))); wall = mix(wall, wall * .62, low); wall = mix(wall, vec3(.035, .04, .045), door); rim = vec3(.55, .57, .58); tint = vec3(.14, .27, .31); room = vec2(14.4, 5.1); share = 1.3; lamp = vec3(1., .74, .45) * .5;
  } else if (k == 3) {
    float seam = max(stripe(u, 3.05, 0., .04), stripe(v, 1.45, 0., .035)), door = stripe(u, 11., 2., 6.2) * step(v, 3.3) * step(.5, hash12(vec2(floor(u / 11.), 9.)));
    glass = stripe(u, 3.6, .85, 2.75) * stripe(v, 3.4, 1.15, 2.6) * step(3.4, v) * step(.18, hash12(vec2(floor(u / 14.4), floor(v / 3.4)))); pane = vec2(floor(u / 3.6), floor(v / 3.4)); wall = mix(vec3(.52, .51, .49) * (1. - seam * .28), vec3(.09, .095, .1), door); tint = vec3(.06, .085, .09); lamp = mix(vec3(1., .74, .44), vec3(.82, .9, 1.), step(.6, hash12(floor(vWorld.xz / 37.)))) * .6;
  } else if (k == 4) { // open car park decks
    float column = stripe(u, 8.1, 0., .6), open = stripe(v, 3.25, 1.25, 2.9) * (1. - column), deep = texture2D(uNoise, vec2(u / 5., floor(v / 3.25) * .37)).b;
    wall = vec3(.41, .39, .355) * (1. - stripe(v, 3.25, 0., .05) * .3) * (.92 + .16 * texture2D(uNoise, vec2(u / 9., v / 4.)).b);
    float car = step(.12, fract(u / 2.7)) * step(fract(u / 2.7), .88) * step(.3, hash12(vec2(floor(u / 2.7), floor(v / 3.25)))) * step(mod(v, 3.25), 1.95) * shown(2.);
    wall = mix(wall, mix(vec3(.02, .019, .018) + .05 * smoothstep(.55, .9, deep), vec3(.05, .055, .065) * (.5 + 2. * hash12(vec2(floor(u / 2.7), floor(v / 3.25) + 3.))), car), open); wall = mix(wall, vec3(.45), stripe(v, 3.25, 1.55, 1.62) * (1. - column));
    gGlow = vec3(.86, .93, .8) * .3 * open * (.45 + 1.1 * smoothstep(.55, 1., fract(v / 3.25))) * uDark;
  } else if (k == 5) { // hangar cladding
    float band = stripe(v, 24., 19., 20.6); glass = band * (1. - stripe(u, 1.4, 0., .12)) * .9; pane = vec2(floor(u / 1.4), 1.); wall = vec3(.55, .56, .55) * (1. - stripe(u, .42, 0., .14) * .16 - stripe(v, 6.1, 0., .12) * .2 - stripe(u, 11.5, 0., .22) * step(v, 18.) * .55); wall *= mix(.55, 1., step(1.1, v)); room = vec2(23., 24.); share = .8; lamp = vec3(.9, .95, 1.) * .5;
  } else if (k == 6) { // flat metal panels
    vec2 id = vec2(floor(u / 1.5), floor(v / 1.2)); wall = vec3(.58, .595, .6) * (1. - .24 * max(stripe(u, 1.5, 0., .035), stripe(v, 1.2, 0., .03))) * (1. + (hash12(id) - .5) * .08 * shown(1.)); gRough = .5;
  } else if (k == 7) { // milky channel glass
    frame = max(stripe(u, 1.5, 0., .07), stripe(v - .4, 3.4, 0., .08)); pane = vec2(floor(u / 1.5), floor((v - .4) / 3.4)); wall = vec3(.55, .6, .58) * (1. + (hash12(pane) - .5) * .14 * shown(1.) + (stripe(u, .25, 0., .12) - .48) * .12 + (texture2D(uNoise, vec2(u / 23., v / 41.)).b - .5) * .16); tint = vec3(.38, .47, .52); glass = (1. - frame) * .3; rim = vec3(.07, .085, .095);
    gGlow = vec3(1., .8, .56) * .22 * (1. - frame) * uDark;
  } else if (k == 8) { // brick
    float course = stripe(v, .078, 0., .012), high = step(.9, v), hole = stripe(u, 3.2, .95, 2.15) * stripe(v, 3.1, 1.05, 2.45) * high; glass = hole; frame = clamp(stripe(u, 3.2, .85, 2.25) * stripe(v, 3.1, .94, 2.56) * high - hole, 0., 1.); pane = vec2(floor(u / 3.2), floor(v / 3.1)); wall = vec3(.34, .17, .115) * (1. + course * .35) * (.85 + .3 * texture2D(uNoise, vec2(u, v) / 3.1).b); rim = vec3(.62, .6, .55); room = vec2(3.2, 3.1); lamp = vec3(1., .68, .36) * .62;
  } else if (k == 9) { // the control tower's glass
    frame = stripe(u, 1.65, 0., .1); glass = 1. - frame; pane = vec2(floor(u / 1.65), 1.); tint = vec3(.025, .07, .075); rim = vec3(.16); room = vec2(8.25, 3.4); share = vWorld.y > 38. ? .0 : 1.2; lamp = vec3(.5, .4, .26); gGlow = vec3(.012, .05, .04) * glass * uDark * step(38., vWorld.y);
  } else { // skylights
    frame = max(stripe(vWorld.x * .7071 + vWorld.z * .7071, 1.5, 0., .08), stripe(vWorld.x * .7071 - vWorld.z * .7071, 2.4, 0., .08)); glass = 1. - frame; tint = vec3(.075, .17, .158); gGlow = vec3(.5, .39, .23) * uDark * glass; share = 0.;
  }
  ${ATL ? 'if (k == 5) wall *= 1.34; else if (k == 3 || k == 6) wall *= 1.16;' : ''} // Atlanta's sheds are painted white
  if (k != 9 && k != 10) wall *= (.9 + .2 * texture2D(uNoise, vec2(u / 13., v / 31.)).b) * mix(.72, 1., smoothstep(0., 2.4, v)); // grime gathers at the foot
  float which = hash12(pane + floor(vWorld.xz / 60.)), sharp = shown(1.4), blind = step(.94, which) * sharp;
  vec3 seen = mix(tint * (1. + (which - .5) * .28 * sharp), vec3(.3, .29, .26), blind * .4) * (.82 + .3 * fract(v / 2.55) * sharp);
  diffuseColor.rgb = mix(mix(wall, rim, frame), seen * .25, glass); gGlass = glass * (1. - blind * .7); gRough = mix(mix(gRough, .42, frame), .1, gGlass);
  if (gGlass > .01) { // the sky in the panes, each hung a hair out of true
    vec3 n = normalize(vWorldN), d = normalize(vWorld - cameraPosition), side = normalize(vec3(n.z, 0., -n.x) + vec3(1e-5)); vec2 tilt = (vec2(which, fract(which * 7.31)) - .5) * .03;
    float f = .07 + .93 * pow(1. - clamp(-dot(d, n), 0., 1.), 5.); vec3 sky = skyAt(reflect(d, normalize(n + side * tilt.x + vec3(0., tilt.y, 0.)))); sky = mix(vec3(dot(sky, vec3(.3, .6, .1))) * vec3(.72, 1., .98), sky, .35 + .5 * f); // coated glass: greenish head on, a mirror at a slant
    gSeen = (sky * f + seen * .22 * texture2D(uSkyMap, vec2(.5, .75)).rgb) * gGlass;
  }
  if (uDark > .001 && share > 0.) {
    vec2 at = floor(vec2(u, v) / room) + floor(vWorld.xz / 60.) * 17.; float chance = clamp(uWindows * share, 0., .97), crisp = 1. - smoothstep(.25, .8, max(fwidth(u) / room.x, fwidth(v) / room.y));
    float on = mix(chance, step(hash12(at), chance), crisp), low = 1. - smoothstep(.2, .38, fract(v / room.y)), thing = step(.55, hash12(vec2(floor(u / .75), floor(v / room.y)) + at));
    gGlow += lamp * glass * on * (1. + (hash12(at + 7.) - .5) * .7 * crisp) * (1. + ((texture2D(uNoise, vec2(u / 11., v / 7.)).b - .5) * .7 - low * (.25 + .45 * thing)) * sharp) * (1. - blind * .75) * uDark;
  }
`;
export function wallLook(): Material {
  return patch(new MeshStandardMaterial({ roughness: 0.75, envMapIntensity: 0.9 }), {
    key: 'sfo-wall', vertexPars: VERTEX, vertex: KIND, pars: `${GLASS} varying float vKind; vec3 gGlow = vec3(0.);`, color: WALLS,
    surface: 'roughnessFactor = gRough; metalnessFactor = 0.;', emissive: 'totalEmissiveRadiance += gSeen + gGlow;',
  });
}
