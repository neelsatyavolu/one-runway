import type { Ear } from './audio/places.ts';
import type { Game } from './game.ts';

/** What a view needs to know to draw: a game, or a replay standing in for one. */
export type Shown = Pick<Game, 'world' | 'seen' | 'paused' | 'speed' | 'selected'> & { /** The card closed because its order was given. */ readonly done?: boolean };
import type { P2 } from './sim/geom.ts';
import type { Box } from './ui/layout.ts';
import type { Orbit } from './render/rig.ts';

/** size is the plane's length in pixels. A plane out of sight has a place beyond the edge it is nearest to. */
export interface Spot { x: number; y: number; on: boolean; near: number; size: number }
/** Something that can show the airport: the plain map or the 3D scene. */
export interface View {
  draw(game: Shown, dt: number): void;
  /** Where a plane is on screen, in CSS pixels. */
  spot(id: string): Spot | null;
  /** Where a plane will be on screen once the camera, now flying to it, has arrived; null when it is not on its way. */
  landing?(id: string): Spot | null;
  /** Ground points in CSS pixels; those behind the camera are left out. */
  onScreen(points: readonly P2[]): [number, number][];
  /** The view as it stands, to keep, and back to one that was kept. */
  readonly kept?: Orbit;
  recall?(o: Orbit): void;
  pick(x: number, y: number): string | null;
  /** The ground under a point of the screen, in metres; null over the sky. */
  under(x: number, y: number): P2 | null;
  /** Taxi routes: one bright, from `from` metres along it, and others faint. */
  setRoutes(on: readonly P2[] | null, others: readonly (readonly P2[])[], from?: number): void;
  resize(): void;
  /** Where the player's ears are, for the sound. */
  readonly ear: Ear;
  /** Flies to the ground under a point of the screen, or turns to a plane. */
  goTo(x: number, y: number): void;
  /** Goes to a plane on the ground; for one in the air there is following. */
  show(id: string): void;
  /** Flies to a place on the ground, in metres. */
  look(x: number, z: number): void;
  frame(points: readonly P2[], free: Box): void;
  /** Stops following and goes back to the view from before. */
  release?(): void;
  /** How fast the fastest thing on the screen moves, in the screen's own pixels a second. */
  readonly brisk?: number;
  /** Paused, and drawn as it stands: another frame would look the same. */
  readonly settled?: boolean;
  readonly following?: string | null;
  setCamera(mode: CameraMode, plane?: string | null): void;
  readonly mode: CameraMode;
  dispose(): void;
}
/** Places to look from. 'free' is wherever the player has moved to since. */
export type CameraMode = 'field' | 'tower' | 't1' | 't2' | 'intl' | 'runway' | 'overhead' | 'follow' | 'free';
