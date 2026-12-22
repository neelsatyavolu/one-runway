// Small interpolation helpers.
export type Colour = [number, number, number];

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function smooth(from: number, to: number, value: number): number {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const mixColour = (a: Colour, b: Colour, t: number): Colour =>
  [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

export const scaleColour = (c: Colour, s: number): Colour => [c[0] * s, c[1] * s, c[2] * s];

/** Read a table of [at, value...] rows, in rising order of `at`, straight between rows. */
export function ramp(rows: readonly (readonly number[])[], at: number): number[] {
  const above = rows.findIndex((r) => r[0]! >= at);
  if (above === 0) return rows[0]!.slice(1);
  if (above < 0) return rows.at(-1)!.slice(1);
  const [low, high] = [rows[above - 1]!, rows[above]!];
  const t = (at - low[0]!) / (high[0]! - low[0]!);
  return low.slice(1).map((v, i) => (t === 1 ? high[i + 1]! : mix(v, high[i + 1]!, t)));
}
