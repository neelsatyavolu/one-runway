export interface Conditions { overcast: number; fog: number; cumulus: number; cirrus: number; rain: number; extinction: number; tint: 'water' | 'haze' | 'smoke' }
export interface SkyPosition { azimuth: number; elevation: number }
export interface MoonPosition extends SkyPosition { fraction: number }
