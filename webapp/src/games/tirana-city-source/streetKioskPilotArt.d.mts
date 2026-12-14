import type {Booth, selectStreetKioskPilot} from './streetKioskPilotPlacement.mjs';

type KioskBox = {
  color: number;
  x: number; y: number; z: number;
  w: number; h: number; d: number;
  rx: number;
  layer: 'solid' | 'glass' | 'light';
};
type PilotBox = KioskBox & {part: 'kiosk' | 'cooler'};

export function kioskPilotArt(variant?: Parameters<typeof selectStreetKioskPilot>[3]): PilotBox[];
export function compactKioskArt(id: Booth['id']): KioskBox[];
