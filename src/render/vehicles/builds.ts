// Sizes of road vehicles in metres.
export type Kind = 'sedan' | 'hatch' | 'suv' | 'pickup' | 'van' | 'bus' | 'truck' | 'semi';
export const BUILDS: Record<Kind, { length: number; width: number; height: number }> = {
  sedan: { length: 4.75, width: 1.85, height: 1.45 },
  hatch: { length: 4.25, width: 1.8, height: 1.5 },
  suv: { length: 4.8, width: 1.95, height: 1.75 },
  pickup: { length: 5.6, width: 2.0, height: 1.9 },
  van: { length: 6.0, width: 2.05, height: 2.5 },
  bus: { length: 12.2, width: 2.5, height: 3.2 },
  truck: { length: 8.6, width: 2.45, height: 3.35 },
  semi: { length: 17.0, width: 2.5, height: 3.9 },
};
