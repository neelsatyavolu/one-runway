/** Two fingers on a trackpad, rather than a mouse wheel? Browsers do not say, but a wheel reports 120 a notch and a trackpad three times its pixels. */
export function isSwipe(e: Pick<WheelEvent, 'deltaMode' | 'deltaX' | 'deltaY'> & { wheelDeltaY?: number }): boolean {
  if (e.deltaMode !== 0) return false;
  if (e.deltaX !== 0) return true;
  return e.wheelDeltaY === undefined ? Math.abs(e.deltaY) < 50 : e.wheelDeltaY === -3 * e.deltaY;
}
