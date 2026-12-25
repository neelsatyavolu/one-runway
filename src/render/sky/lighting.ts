// How the airport is lit at a moment: from the height of the sun and moon, the weather
// and the hour. Every number the renderer needs, and nothing of the renderer. A sun 22
// degrees up in fair weather gives the look the airport was first approved in.
import type { Conditions } from './conditions.ts';
import { type Colour, clamp01, mix, mixColour, ramp, scaleColour, smooth } from './ramp.ts';
import type { MoonPosition, SkyPosition } from './conditions.ts';

export interface Lighting {
  /** The one light that casts shadows: the sun, or the moon at night. */
  key: { azimuth: number; elevation: number; colour: Colour; intensity: number };
  shadowStrength: number;
  /** Light from the whole sky above and the ground below. */
  fill: { sky: Colour; ground: Colour; intensity: number };
  envIntensity: number;
  exposure: number;
  lamps: number; // airfield and street lamps, 0 off .. 1 full night
  dark: number; // how much lit things (windows, signs) stand out, 0..1
  flood: number; // how much the floodlights show on the ground against the sky's light, 0..1
  windows: number; // share of rooms with their lights on, after dark
  stars: number;
  sky: {
    gain: number; // multiplies the scattered light, as the eye adapts at twilight
    marine: number; // strength of the pale blue haze low over the horizon
    night: Colour; // the sky's own light after dark, overhead
    glow: Colour; // the city's glow low in the night sky
    overcast: number;
    overcastColour: Colour;
  };
  cloud: { lit: Colour; shade: Colour; veil: number };
  air: { fogColour: Colour; sunGlow: number };
  bloom: { intensity: number; threshold: number };
  contrast: number; // of the finished picture: thick air flattens it, the grade gives some back
}

export interface Moment {
  sun: SkyPosition;
  moon: MoonPosition;
  conditions: Conditions;
  minutes: number; // after the airport's midnight
}

// sun elevation, colour r g b, intensity
const SUN = [
  [-1, 1.0, 0.34, 0.12, 0], [0, 1.0, 0.42, 0.16, 1.4], [3, 1.0, 0.56, 0.26, 5.2], [8, 1.0, 0.70, 0.42, 6.6],
  [15, 1.0, 0.82, 0.62, 6.0], [22, 1.0, 0.885, 0.74, 5.7], [35, 1.0, 0.94, 0.86, 5.6], [75, 1.0, 0.97, 0.93, 5.6],
];
// sun elevation, sky r g b, ground r g b, intensity
const FILL = [
  // civil twilight is lit by a bright blue sky: the field stays readable after the sun has gone,
  // yet never brighter than it was while the sun was still up
  [-12, 0.27, 0.40, 0.72, 0.34, 0.32, 0.34, 0.66], [-8, 0.35, 0.44, 0.72, 0.38, 0.31, 0.30, 0.78],
  [-4.5, 0.44, 0.56, 0.92, 0.44, 0.36, 0.34, 0.88], [-3, 0.48, 0.60, 0.94, 0.48, 0.38, 0.34, 0.94],
  // the shadows of a low sun are blue: only the sun itself is gold
  [0, 0.56, 0.58, 0.84, 0.56, 0.42, 0.36, 0.98], [3, 0.58, 0.62, 0.86, 0.62, 0.46, 0.36, 0.78],
  [8, 0.58, 0.67, 0.90, 0.64, 0.50, 0.38, 0.56], [15, 0.57, 0.69, 0.92, 0.62, 0.51, 0.39, 0.42],
  [22, 0.56, 0.70, 0.94, 0.62, 0.53, 0.41, 0.36],
];
// sun elevation, exposure, sky gain: the camera opens as the sun sinks, and the sky's gain is
// held down by as much so that it keeps its colour
const EXPOSURE = [
  [-18, 1.18, 3], [-9, 1.28, 3.4], [-4, 1.62, 2.1], [0, 1.95, 0.95], [5, 1.90, 0.60], [10, 1.60, 0.66],
  [15, 1.30, 0.80], [22, 1.04, 0.95], [45, 0.90, 1], [75, 0.84, 1],
];
// sun elevation, brightness of cloud lit by the sky and sun: it stays grey well into twilight
const CLOUD_LEVEL = [[-10, 0], [-6, 0.09], [-3, 0.2], [0, 0.32], [6, 0.46], [12, 0.68], [25, 1]];

// sun elevation, share of the sky behind that shows through high and broken cloud: twilight
// cloud is soft and thin to the eye, not a dark patch
const CLOUD_VEIL = [[-18, 0.34], [-9, 0.45], [-5, 0.42], [-1, 0.15], [2, 0]];
// sun elevation, share of the floodlights that tells against what is left of the sky
const FLOOD = [[-10, 1], [-8, 0.8], [-6, 0.62], [-4.5, 0.52], [-3, 0.42], [-1, 0.22], [0, 0.11], [2, 0]];
const NIGHT_SKY: Colour = [0.0056, 0.0128, 0.0340];
const CITY_GLOW: Colour = [0.050, 0.043, 0.043];
const NIGHT_CLOUD: Colour = [0.030, 0.027, 0.028];
const NIGHT_FOG: Colour = [0.032, 0.034, 0.040];
const MOONLIGHT: Colour = [0.50, 0.62, 0.95];
const MOON_INTENSITY = 0.36;
const MOON_PHASE_POWER = 2;
const FOG_TINT: Record<Conditions['tint'], Colour> = {
  water: [0.31, 0.34, 0.375], haze: [0.52, 0.49, 0.44], smoke: [0.60, 0.43, 0.26],
};
/** Lamps shadow maps can still follow. */
const LOWEST_KEY_DEG = 3;
/** How much of the low sun's colour each kind of thick air takes: fog and rain stay grey. */
/** The picture's contrast in clear air, and what a solid murk adds to it. */
const CONTRAST = 0.04;
const MURK_CONTRAST = 0.1;
/** How much darker a heavy rain makes the air and the cloud. */
const RAIN_DARKENS = 0.58;
/** Share of the sun's shadow that the warm scattered light of a low sun fills in. */
const LOW_SUN_FILL = 0.2;
const AIR_WARMTH: Record<Conditions['tint'], number> = { water: 0.08, haze: 0.35, smoke: 0.9 };
/** Sky and ground fill under a solid layer: as grey and blue at a low sun as at noon. */
const CLOUD_SKY: Colour = [0.68, 0.74, 0.86];
const CLOUD_GROUND: Colour = [0.52, 0.48, 0.44];

/** Share of rooms still lit at this hour. */
export function lateness(minutes: number): number {
  const hour = minutes / 60;
  return ramp([[0, 0.55], [2, 0.4], [4.5, 0.42], [6.5, 1], [22, 1], [24, 0.55]], hour)[0]!;
}

function keyLight({ sun, moon, conditions }: Moment): Lighting['key'] {
  // scattered cloud leaves the sun alone; a mostly cloudy sky dims it a little
  const clouded = (1 - 0.86 * conditions.overcast) * (1 - 0.7 * conditions.fog)
    * (1 - 0.3 * Math.max(0, conditions.cumulus - 0.45))
    * (1 - 0.9 * Math.min(1, conditions.rain * 1.6)); // no sun comes through a cloud that rains, and wet ground would show it
  // a half moon gives far less than half the light of a full one
  const moonlight = MOON_INTENSITY * moon.fraction ** MOON_PHASE_POWER * smooth(3, 20, moon.elevation) * smooth(-4, -9, sun.elevation)
    * (1 - 0.92 * conditions.overcast) * (1 - 0.8 * conditions.fog);
  if (moonlight > 0) {
    return { azimuth: moon.azimuth, elevation: Math.max(LOWEST_KEY_DEG, moon.elevation), colour: MOONLIGHT, intensity: moonlight };
  }
  const [r, g, b, intensity] = ramp(SUN, sun.elevation);
  return {
    azimuth: sun.azimuth, elevation: Math.max(LOWEST_KEY_DEG, sun.elevation), colour: [r!, g!, b!],
    intensity: intensity! * clouded,
  };
}

/** Share of the twilight a solid layer takes before it reaches the ground. */
const TWILIGHT_LOST = 0.22;

function fillLight({ sun, conditions }: Moment): Lighting['fill'] {
  const [sr, sg, sb, gr, gg, gb, intensity] = ramp(FILL, sun.elevation);
  const day = smooth(-4, 12, sun.elevation);
  // under cloud the sky is one broad grey lamp
  const cloud = Math.max(conditions.overcast, conditions.fog);
  const flat = cloud * day;
  // after sunset it lets less of the sky through; by night the city below lights it
  const twilight = smooth(-12, -4, sun.elevation) * (1 - day);
  // cloud takes the colour of the low sun out of the light
  const hidden = cloud * smooth(-9, -2, sun.elevation);
  const sky = mixColour([sr!, sg!, sb!], CLOUD_SKY, hidden);
  return {
    sky: mixColour(sky, [0.74, 0.77, 0.82], flat),
    ground: mixColour([gr!, gg!, gb!], CLOUD_GROUND, hidden),
    intensity: intensity! * (1 + 0.62 * flat) * (1 - 0.36 * conditions.rain * day) * (1 - TWILIGHT_LOST * cloud * twilight),
  };
}

/** Cloud and fog colours: lit by the day above, or by the city below at night. */
function airColours({ sun, conditions }: Moment) {
  const level = ramp(CLOUD_LEVEL, sun.elevation)[0]!;
  const night = smooth(-1, -9, sun.elevation);
  const [r, g, b] = ramp(SUN, sun.elevation);
  // thin cloud catches the low sun from underneath, and loses it soon after it has set
  const warmth = smooth(12, 1, sun.elevation) * smooth(-6, -1, sun.elevation);
  const tinted = (c: Colour, share = 1) =>
    mixColour(c, [c[0] * r! * 1.25, c[1] * g! * 1.05, c[2] * b!], warmth * share);
  const wet = 1 - RAIN_DARKENS * conditions.rain;
  // a solid layer hides the colour of the low sun and is blue once the sun is down
  const blue = smooth(6, -2, sun.elevation);
  const deck = mixColour([0.60, 0.64, 0.72], [0.52, 0.62, 0.84], blue);
  const overcast = mixColour(scaleColour(tinted(deck, 0.15), level * wet), NIGHT_CLOUD, night);
  // broken cloud under a sky that rains is as grey as the rest of it
  const sullen = conditions.overcast * Math.min(1, conditions.rain * 1.5);
  const lit = mixColour(mixColour(scaleColour(tinted([1.12, 1.08, 1.02]), level), scaleColour(overcast, 1.12), sullen), scaleColour(NIGHT_CLOUD, 0.8), night);
  const shade = mixColour(mixColour(scaleColour(tinted([0.50, 0.55, 0.66]), level), scaleColour(overcast, 0.6), sullen), scaleColour(NIGHT_CLOUD, 0.34), night);
  const warmed = AIR_WARMTH[conditions.tint] * (conditions.tint === 'smoke' ? 1 : 1 - 0.7 * conditions.overcast);
  const fog = mixColour(scaleColour(tinted(FOG_TINT[conditions.tint], warmed), level * wet), NIGHT_FOG, night);
  return { overcast, lit, shade, fog, night };
}

export function lightingFor(moment: Moment): Lighting {
  const { sun, conditions, minutes } = moment;
  const elevation = sun.elevation;
  const key = keyLight(moment);
  const [exposure, gain] = ramp(EXPOSURE, elevation);
  const dark = smooth(3, -7, elevation);
  const murk = Math.max(conditions.fog, smooth(3 / 8000, 3 / 2400, conditions.extinction));
  const colours = airColours(moment);
  const veiled = (1 - conditions.overcast) * (1 - 0.7 * conditions.cumulus) * (1 - conditions.fog);
  return {
    key,
    shadowStrength: 0.89 * (1 - 0.72 * conditions.overcast) * (1 - 0.65 * conditions.fog)
      * (1 - LOW_SUN_FILL * smooth(18, 6, elevation) * smooth(-2, 2, elevation)),
    fill: fillLight(moment),
    envIntensity: mix(0.95, 0.85, dark),
    exposure: exposure!,
    lamps: Math.max(smooth(4, -3, elevation), 0.75 * murk),
    dark,
    flood: ramp(FLOOD, elevation)[0]!,
    windows: dark * lateness(minutes),
    stars: smooth(-5, -12, elevation) * clamp01(veiled),
    sky: {
      gain: gain!,
      marine: 0.12 + 0.88 * smooth(0, 18, elevation),
      night: scaleColour(NIGHT_SKY, colours.night),
      glow: scaleColour(CITY_GLOW, colours.night),
      overcast: conditions.overcast,
      overcastColour: colours.overcast,
    },
    cloud: { lit: colours.lit, shade: colours.shade, veil: ramp(CLOUD_VEIL, elevation)[0]! },
    air: { fogColour: colours.fog, sunGlow: moment.sun.elevation > -2 ? clamp01(key.intensity / 4.8) : 0 },
    bloom: { intensity: mix(0.7, 2.6, dark), threshold: mix(1.5, 0.9, dark) },
    contrast: CONTRAST + MURK_CONTRAST * Math.max(conditions.rain, 0.6 * murk) * (1 - dark),
  };
}
