// The sky's shaders: the scattering bake, the dome with its clouds, moon and stars, and
// the same dome unrolled for reflections and light from the sky.

/** Sky brighter than this is compressed while the sun is low. */
const SKY_KNEE = '0.32';

/** Shared by the sky bake, the sky dome and the haze pass. */
export const SKY_LOOKUP = /* glsl */ `
vec2 skyUv(vec3 d) {
  float u = atan(d.z, d.x) / 6.2831853 + 0.5;
  float e = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
  return vec2(u, sqrt(e) * 0.995 + 0.0025);
}
`;

export const QUAD_VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export const SCATTER = /* glsl */ `
uniform vec3 uSun;
uniform float uGain;
uniform float uMarine;
uniform vec3 uNight;
uniform vec3 uGlow;
uniform float uOvercast;
uniform vec3 uOvercastColour;
uniform vec3 uFogColour;
uniform vec2 uFog; // extinction per metre, scale height
varying vec2 vUv;
const float PLANET = 6371000.0;
const float AIR = 6471000.0;
const vec3 RAYLEIGH = vec3(5.8e-6, 13.5e-6, 33.1e-6);
const float MIE = 9.0e-6;
const float H_R = 8000.0;
const float H_M = 1200.0;
const vec3 LUMA = vec3(0.25, 0.6, 0.15);

float exitDistance(vec3 o, vec3 d, float r) {
  float b = dot(o, d);
  return -b + sqrt(max(b * b - dot(o, o) + r * r, 0.0));
}

/** Soft shadow of the planet along the way from p to the sun: 0 in the earth's shadow. */
float lit(vec3 p, vec3 sun) {
  float b = dot(p, sun);
  if (b >= 0.0) return 1.0;
  float closest = sqrt(max(dot(p, p) - b * b, 0.0));
  return smoothstep(PLANET - 9000.0, PLANET + 9000.0, closest);
}

vec3 scatter(vec3 d, vec3 sun) {
  vec3 o = vec3(0.0, PLANET + 60.0, 0.0);
  float far = exitDistance(o, d, AIR);
  float mu = dot(d, sun);
  float phaseR = 3.0 / (50.265482) * (1.0 + mu * mu);
  float g = 0.76;
  float phaseM = 3.0 / (25.132741) * ((1.0 - g * g) * (1.0 + mu * mu))
    / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  vec3 sumR = vec3(0.0), sumM = vec3(0.0), many = vec3(0.0);
  float depthR = 0.0, depthM = 0.0;
  float travelled = 0.0;
  // light scattered more than once still reaches air the sun has just left
  float twilight = smoothstep(-0.20, 0.06, sun.y);
  const int STEPS = 40;
  for (int i = 0; i < STEPS; i++) {
    // short steps near the ground, long ones high up
    float t1 = far * pow(float(i + 1) / float(STEPS), 2.0);
    float len = t1 - travelled;
    vec3 p = o + d * (travelled + len * 0.5);
    travelled = t1;
    float height = max(length(p) - PLANET, 0.0);
    float rho = exp(-height / H_R) * len;
    float mist = exp(-height / H_M) * len;
    depthR += rho;
    depthM += mist;
    float shade = lit(p, sun);
    if (shade > 0.0) {
      float toSun = exitDistance(p, sun, AIR);
      float sunR = 0.0, sunM = 0.0;
      for (int j = 0; j < 8; j++) {
        vec3 q = p + sun * toSun * (float(j) + 0.5) / 8.0;
        float h = max(length(q) - PLANET, 0.0);
        sunR += exp(-h / H_R) * toSun / 8.0;
        sunM += exp(-h / H_M) * toSun / 8.0;
      }
      vec3 through = exp(-(RAYLEIGH * (depthR + sunR) + MIE * 1.1 * (depthM + sunM)));
      sumR += rho * through * shade;
      sumM += mist * through * shade;
    }
    // cheap stand-in for multiple scattering: light that arrived from everywhere
    many += (RAYLEIGH * rho + MIE * mist) * exp(-(RAYLEIGH * depthR + MIE * depthM) * 0.6);
  }
  return 22.0 * (phaseR * RAYLEIGH * sumR + phaseM * MIE * sumM) + many * vec3(0.30, 0.36, 0.46) * twilight;
}

void main() {
  float azimuth = (vUv.x - 0.5) * 6.2831853;
  float e = pow(clamp((vUv.y - 0.0025) / 0.995, 0.0, 1.0), 2.0) * 1.5707963;
  vec3 d = vec3(cos(e) * cos(azimuth), sin(e) + 0.004, cos(e) * sin(azimuth));
  vec3 c = scatter(normalize(d), uSun);
  // marine air: the low sky over a bay is pale and slightly blue, not brown
  float low = 1.0 - smoothstep(0.0, 0.30, d.y);
  float grey = dot(c, LUMA);
  c = mix(c, vec3(0.70, 0.96, 1.36) * grey, low * 0.6 * uMarine);
  // keep the blue deep overhead through the filmic curve, darkening toward the zenith
  float lum = dot(c, LUMA);
  c = max(mix(vec3(lum), c, 1.34), 0.0);
  c *= mix(1.0, 0.7, smoothstep(0.02, 0.55, d.y));
  c *= 0.62 * uGain;
  // with the sun well up the low sky stays blue: November photographs from the airfield show a
  // clear medium blue nearly to the horizon, not a white band
  c *= mix(vec3(1.0), vec3(0.52, 0.65, 0.81), low * smoothstep(0.1, 0.38, uSun.y));
  // round a low sun the sky is gold and orange, not a white sheet: hold the brightest of it
  // down while the sun is near the horizon, keeping its colour
  float low_sun = (1.0 - smoothstep(0.07, 0.36, uSun.y)) * smoothstep(-0.12, 0.0, uSun.y);
  float bright = dot(c, LUMA);
  if (low_sun > 0.0 && bright > ${SKY_KNEE}) {
    float over = bright - ${SKY_KNEE};
    float held = (${SKY_KNEE} + over / (1.0 + over * 7.0)) / bright;
    // peach rather than lemon, as photographs from the airport have it
    vec3 gold = max(mix(vec3(bright), c, 1.35), 0.0) * vec3(1.04, 0.97, 0.84);
    c = mix(c, gold * held, low_sun);
  }
  // after dark: the sky's own deep blue, and the city's light thrown back low down
  c += uNight * (1.0 + 0.3 * low) + uGlow * exp(-max(d.y, 0.0) * 9.0) * (0.72 + 0.62 * dot(normalize(d.xz + 1e-5), vec2(0.89, 0.46))); // brightest over downtown, faint over the ocean
  // a layer of cloud: brightest overhead
  vec3 deck = uOvercastColour * (0.78 + 0.32 * clamp(d.y, 0.0, 1.0));
  c = mix(c, deck, uOvercast * 0.96);
  // fog and haze hide the low sky first; seen from near the ground
  if (uFog.x > 0.0) {
    float depth = uFog.x * uFog.y * exp(-30.0 / uFog.y) / max(d.y, 0.012);
    c = mix(c, uFogColour, 1.0 - exp(-depth));
  }
  gl_FragColor = vec4(c, 1.0);
}
`;

export const DOME_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww; // at the far plane
}
`;

/** `skyColour(d, disc)`: the whole sky in one direction. */
const SKY_COLOUR = /* glsl */ `
uniform sampler2D uSky;
uniform sampler2D uNoise;
uniform vec3 uSun;
uniform vec3 uSunColour;
uniform vec3 uMoon;
uniform vec2 uMoonLight; // lit share of the disc, brightness
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform vec2 uCumulus; // noise level a cloud starts at, and is full at
uniform float uCirrus;
uniform float uOvercast;
uniform vec2 uDrift;
uniform float uStars;
uniform float uClearView; // 1 in clear air, 0 when fog hides the sky
uniform vec4 uFlash; // which way lightning strikes, and how bright
uniform float uVeil; // how much of the sky shows through cloud
${SKY_LOOKUP}

float cloudCover(vec2 p) {
  float broad = texture2D(uNoise, p * 0.055).g;
  float body = texture2D(uNoise, p * 0.19 + broad * 0.3).b;
  float fine = texture2D(uNoise, p * 0.77).b;
  return broad * 0.62 + body * 0.28 + fine * 0.10;
}

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

vec3 stars(vec3 d) {
  vec3 p = d * 190.0;
  vec3 cell = floor(p);
  float h = hash13(cell);
  if (h < 0.978) return vec3(0.0);
  vec3 at = cell + 0.25 + 0.5 * vec3(hash13(cell + 1.7), hash13(cell + 5.3), hash13(cell + 11.9));
  float bright = pow(hash13(cell + 23.0), 4.0);
  float spot = smoothstep(0.17, 0.02, length(p - at));
  vec3 tone = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.88, 0.7), hash13(cell + 41.0));
  return tone * spot * (0.05 + 0.75 * bright);
}

vec3 moonDisc(vec3 d) {
  const float RADIUS = 0.0062; // a little larger than life, so it reads
  vec3 off = d - uMoon * dot(d, uMoon);
  float r = length(off) / RADIUS;
  if (dot(d, uMoon) < 0.0) return vec3(0.0);
  vec3 c = vec3(0.55, 0.62, 0.8) * pow(max(dot(d, uMoon), 0.0), 900.0) * 0.05 * uMoonLight.x;
  if (r < 1.0) {
    vec3 normal = normalize(off / RADIUS - uMoon * sqrt(max(1.0 - r * r, 0.0)));
    float day = smoothstep(-0.05, 0.2, dot(normal, uSun));
    float seas = texture2D(uNoise, normal.xy * 1.7 + 0.4).b;
    c += vec3(0.95, 0.93, 0.86) * (day * (0.75 + 0.5 * seas) + 0.012) * smoothstep(1.0, 0.85, r);
  }
  return c * uMoonLight.y;
}

vec3 skyColour(vec3 d, float disc) {
  vec3 c = texture2D(uSky, skyUv(d)).rgb;
  float mu = max(dot(d, uSun), 0.0);
  if (d.y > 0.0) {
    float fade = smoothstep(0.004, 0.075, d.y);
    // stars and the moon lie behind the clouds
    if (uStars > 0.0) c += stars(d) * uStars * smoothstep(0.03, 0.25, d.y) * disc;
    c += moonDisc(d) * disc * uClearView * fade;
    // fair-weather cumulus and high cirrus on two flat layers
    vec2 low = d.xz / (d.y + 0.12) * 1.6 - uDrift;
    float n = cloudCover(low);
    float cumulus = smoothstep(uCumulus.x, uCumulus.y, n);
    float shade = smoothstep(uCumulus.x, uCumulus.y + 0.1, cloudCover(low + uSun.xz * 0.22));
    vec3 lit = mix(uCloudLit, uCloudShade, shade);
    lit += uSunColour * pow(mu, 10.0) * (1.0 - shade) * 0.4;
    vec2 high = d.xz / (d.y + 0.25) * vec2(0.45, 1.7) - uDrift * 0.35;
    float wisp = smoothstep(0.52, 0.95, texture2D(uNoise, high * 0.09).g * 0.7 + texture2D(uNoise, high * 0.37).b * 0.3);
    vec3 ice = uCloudLit * vec3(0.87, 0.91, 0.98) + uSunColour * pow(mu, 6.0) * 0.1;
    c = mix(c, mix(ice, c, uVeil), wisp * fade * uCirrus * uClearView);
    c = mix(c, mix(lit, c, uVeil), cumulus * fade * 0.86 * uClearView);
    // the mottled underside of a solid layer
    if (uOvercast > 0.0) {
      float lumps = cloudCover(low * 0.55);
      c *= mix(1.0, 0.68 + 0.64 * smoothstep(0.25, 0.8, lumps), uOvercast * fade * uClearView);
    }
  }
  if (uFlash.w > 0.0) c += vec3(0.62, 0.7, 0.95) * uFlash.w * disc * smoothstep(-0.01, 0.16, d.y) * (0.06 + 1.1 * pow(max(dot(d, normalize(uFlash.xyz)), 0.0), 16.0)) * (0.25 + 1.0 * cloudCover(d.xz / (max(d.y, 0.0) + 0.12) * 0.9 - uDrift));
  c += uSunColour * smoothstep(0.99996, 0.999985, mu) * 40.0 * disc * (1.0 - smoothstep(0.0, 0.8, uOvercast)) * uClearView;
  return c;
}
`;

export const DOME_FRAGMENT = /* glsl */ `
varying vec3 vDir;
${SKY_COLOUR}
void main() {
  gl_FragColor = vec4(skyColour(normalize(vDir), 1.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Image-based light and reflections: the sky without its sun disc, a little greyer, over a
 * dim ground, laid out the way three.js reads an equirectangular picture.
 */
export const ENVIRONMENT_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uGround;
${SKY_COLOUR}
void main() {
  float a = (vUv.x - 0.5) * 6.2831853;
  float e = (vUv.y - 0.5) * 3.1415927;
  vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a));
  vec3 c = skyColour(d, 0.0);
  c = mix(vec3(dot(c, vec3(0.25, 0.6, 0.15))), c, 0.48);
  c = mix(c, uGround, smoothstep(0.0, -0.12, d.y));
  gl_FragColor = vec4(c, 1.0);
}
`;
