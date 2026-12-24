// Things that never move need no working out, every frame, of where they are.
import type { Object3D } from 'three';

/** Fixes a thing, and all that hangs from it, where it now stands. */
export function freeze(o: Object3D): void { o.updateMatrixWorld(true); o.updateMatrixWorld = () => {}; }
