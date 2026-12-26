import {CircleDot, Flame, Gem, Hand, PartyPopper} from 'lucide-react';
import {PebbleIcon} from './PebbleIcon';
import type {Kit} from './arcade.mjs';

export const items = {
  pad: { title: 'Doreza', name: 'Foam pad', icon: Hand, key: 'Z' },
  chalk: { title: 'Guri', name: 'Chalk', icon: CircleDot, key: 'X' },
  ink: { title: 'Llastiqe', name: 'Llastiqe', icon: PebbleIcon, key: 'C' },
  bloom: { title: 'Kristali', name: 'Bloom', icon: Gem, key: 'G' },
  nova: { title: 'Fishekzjarrë', name: 'Fishekzjarrë', icon: PartyPopper, key: 'Y' },
  flare: { title: 'Flaka', name: 'Flaka', icon: Flame, key: 'N' }
};
export const swapOrder: readonly Kit[] = ['chalk', 'ink', 'nova', 'flare', 'bloom', 'pad'];
