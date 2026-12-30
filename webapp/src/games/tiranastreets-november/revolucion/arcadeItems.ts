import {createLucideIcon, CircleDot, Flame, PaintBucket, Hand, PartyPopper, Shovel} from 'lucide-react';
import {PebbleIcon} from './PebbleIcon';
import type {Kit} from './arcade.mjs';

export const items = {
  pad: { title: 'Doreza', name: 'Foam pad', icon: Hand, key: 'Z' },
  chalk: { title: 'Guri', name: 'Chalk', icon: CircleDot, key: 'X' },
  ink: { title: 'Llastiqe', name: 'Llastiqe', icon: PebbleIcon, key: 'C' },
  bloom: { title: 'Kanaçe boje', name: 'Paint can', icon: PaintBucket, key: 'G' },
  nova: { title: 'Fishekzjarrë', name: 'Fishekzjarrë', icon: PartyPopper, key: 'Y' },
  flare: { title: 'Flaka', name: 'Flaka', icon: Flame, key: 'N' }
};
export const swapOrder: readonly (keyof typeof items)[] = ['chalk', 'ink', 'nova', 'flare', 'bloom', 'pad'];

const Bat = createLucideIcon('BaseballBat', [
  ['path',{d:'M4 18 2 20l2 2 2-2-1-1 6-5c3-2 8-5 10-8 2-3-1-6-4-4-3 2-6 7-8 10l-5 6Z',key:'bat'}]
]);
export const careerItems = {
  ...items,
  staff: { title: 'Bisht lopate', name: 'Shovel handle', icon: Shovel, key: '7' },
  bat: { title: 'Shkop bejsbolli', name: 'Baseball bat', icon: Bat, key: '8' }
};
export const careerSwapOrder: readonly Kit[] = [...swapOrder, 'staff', 'bat'];
