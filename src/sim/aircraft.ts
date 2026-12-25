// What each type weighs, how hard it pushes and how fast it flies. Rounded public figures for
// typical short and medium haul loads, not a maker's data: they are for play, never for flight.
export const KT = 0.514444;
export const NM = 1852;
export const FT = 0.3048;

/** Wake: how much disturbed air it leaves. */
export type Wake = 'small' | 'large' | 'b757' | 'heavy' | 'super';
/** The wide-bodies, the A380 among them. */
export const isHeavy = (w: Wake): boolean => w === 'heavy' || w === 'super';

export interface AircraftType {
  id: string; name: string; icao: string;
  length: number; span: number;
  wheelbase: number; // nose gear to main gear
  nose: number; // nose tip ahead of the nose gear
  wing: number; // m2
  thrust: number; // N, all engines, standing still
  takeoffMass: number; landingMass: number; // kg
  rotate: number; approach: number; // m/s
  wake: Wake;
  jetway: boolean;
}

const t = (id: string, icao: string, name: string, length: number, span: number, wheelbase: number, wing: number,
  thrustKn: number, takeoffT: number, landingT: number, rotateKt: number, approachKt: number, wake: Wake, nose = 4.2): AircraftType => ({
  id, icao, name, length, span, wheelbase, nose, wing, thrust: thrustKn * 1000, takeoffMass: takeoffT * 1000,
  landingMass: landingT * 1000, rotate: rotateKt * KT, approach: approachKt * KT, wake, jetway: wake !== 'small',
});

const LIST: readonly AircraftType[] = [
  t('b737', 'B737', 'Boeing 737-700', 33.6, 35.8, 12.6, 124.6, 214, 60, 55, 132, 130, 'large'),
  t('b738', 'B738', 'Boeing 737-800', 39.5, 35.8, 15.6, 124.6, 234, 70, 62, 142, 141, 'large'),
  t('b38m', 'B38M', 'Boeing 737 MAX 8', 39.5, 35.9, 15.6, 127, 250, 72, 63, 143, 142, 'large'),
  t('b739', 'B739', 'Boeing 737-900', 42.1, 35.8, 17.2, 124.6, 240, 74, 65, 147, 144, 'large'),
  t('b39m', 'B39M', 'Boeing 737 MAX 9', 42.2, 35.9, 17.2, 127, 250, 76, 67, 148, 145, 'large'),
  t('a319', 'A319', 'Airbus A319', 33.8, 35.8, 11.0, 122.6, 210, 62, 56, 130, 128, 'large'),
  t('a320', 'A320', 'Airbus A320', 37.6, 35.8, 12.6, 122.6, 236, 68, 61, 138, 134, 'large'),
  t('a20n', 'A20N', 'Airbus A320neo', 37.6, 35.8, 12.6, 122.6, 240, 69, 61, 137, 133, 'large'),
  t('a321', 'A321', 'Airbus A321', 44.5, 35.8, 16.9, 126, 284, 82, 72, 148, 143, 'large'),
  t('a21n', 'A21N', 'Airbus A321neo', 44.5, 35.8, 16.9, 126, 290, 83, 72, 147, 141, 'large'),
  t('bcs1', 'BCS1', 'Airbus A220-100', 35.0, 35.1, 12.9, 112, 196, 54, 49, 125, 125, 'large'),
  t('bcs3', 'BCS3', 'Airbus A220-300', 38.7, 35.1, 15.0, 112, 208, 60, 54, 130, 130, 'large'),
  t('e75l', 'E75L', 'Embraer 175', 31.7, 28.7, 11.4, 72.7, 124, 36, 32, 130, 126, 'large'),
  t('b752', 'B752', 'Boeing 757-200', 47.3, 41.1, 18.3, 185, 360, 95, 84, 138, 132, 'b757', 5),
  t('b763', 'B763', 'Boeing 767-300', 54.9, 50.9, 22.8, 283, 540, 150, 125, 150, 140, 'heavy', 5),
  t('a332', 'A332', 'Airbus A330-200', 58.8, 60.3, 22.2, 363, 620, 205, 170, 150, 136, 'heavy', 6.5),
  t('b788', 'B788', 'Boeing 787-8', 56.7, 60.1, 22.8, 377, 620, 200, 160, 155, 140, 'heavy', 5.8),
  t('b789', 'B789', 'Boeing 787-9', 62.8, 60.1, 25.8, 377, 640, 220, 175, 160, 146, 'heavy', 5.8),
  t('b772', 'B772', 'Boeing 777-200', 63.7, 60.9, 25.9, 428, 800, 240, 195, 160, 140, 'heavy', 5.9),
  t('b77w', 'B77W', 'Boeing 777-300ER', 73.9, 64.8, 31.2, 437, 1024, 290, 235, 166, 149, 'heavy', 5.9),
  t('a359', 'A359', 'Airbus A350-900', 66.8, 64.8, 28.7, 442, 750, 230, 190, 152, 141, 'heavy', 4.9),
  t('crj2', 'CRJ2', 'Bombardier CRJ200', 26.8, 21.2, 11.4, 48.4, 77, 22, 20, 138, 135, 'large', 3.4),
  t('b712', 'B712', 'Boeing 717-200', 37.8, 28.4, 17.6, 93, 187, 54.9, 46, 142, 134, 'large'),
  t('crj9', 'CRJ9', 'Bombardier CRJ900', 36.2, 24.9, 17.3, 70.6, 122, 35, 31, 142, 138, 'large', 3.4),
  t('e290', 'E295', 'Embraer E195-E2', 41.5, 35.1, 16.2, 103, 205, 56, 51, 132, 131, 'large', 3.9),
  t('b753', 'B753', 'Boeing 757-300', 54.4, 38.1, 22.4, 185, 380, 108, 95, 148, 142, 'b757', 5),
  t('a333', 'A333', 'Airbus A330-300', 63.7, 60.3, 25.4, 363, 620, 205, 175, 150, 137, 'heavy', 6.5),
  t('a339', 'A339', 'Airbus A330-900', 63.7, 64.0, 25.4, 465, 650, 220, 180, 150, 137, 'heavy', 6.5),
  t('b764', 'B764', 'Boeing 767-400', 61.4, 51.9, 26.2, 290, 550, 165, 140, 155, 145, 'heavy', 5),
  t('b78x', 'B78X', 'Boeing 787-10', 68.3, 60.1, 28.9, 377, 680, 225, 190, 165, 149, 'heavy', 5.8),
  t('a35k', 'A35K', 'Airbus A350-1000', 73.8, 64.8, 32.5, 464, 860, 270, 220, 160, 147, 'heavy', 4.9),
  t('a388', 'A388', 'Airbus A380-800', 72.7, 79.8, 31.9, 845, 1244, 490, 370, 155, 138, 'super', 5),
  t('c68a', 'C68A', 'Cessna Latitude', 19.0, 22.0, 7.0, 50.4, 52, 13, 11, 108, 105, 'small', 2.2),
  t('e55p', 'E55P', 'Embraer Phenom 300', 15.6, 16.2, 5.9, 28.5, 31, 7.8, 6.9, 110, 108, 'small', 1.6),
];

export const TYPES: Readonly<Record<string, AircraftType>> = Object.fromEntries(LIST.map((a) => [a.id, a]));
export const typeOf = (id: string): AircraftType => {
  const found = TYPES[id];
  if (!found) throw new Error(`unknown aircraft type ${id}`);
  return found;
};

/** Miles an arrival must stay behind the one ahead, by the wake of each. */
// FAA Order JO 7110.65, 5-5-4 (miles on final) and 3-9-6 (minutes between departures).
export function wakeMiles(leader: Wake, follower: Wake): number {
  if (leader === 'super') return isHeavy(follower) ? 5 : follower === 'small' ? 8 : 7;
  if (leader === 'heavy') return isHeavy(follower) ? 4 : follower === 'small' ? 6 : 5;
  return leader !== 'small' && follower === 'small' ? 4 : 3;
}
/** Seconds between two departures (start of roll to start of roll) for wake; 0 when none is needed. */
export function wakeSeconds(leader: Wake, follower: Wake): number {
  if (leader === 'super') return 180;
  return leader === 'heavy' || (leader === 'b757' && follower === 'small') ? 120 : 0;
}
