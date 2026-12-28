import { swatchThumbnail } from './storeThumbnails.js';

// The Arena rink is fixed. Existing receipts remain in account inventory.
export const AIR_HOCKEY_CUSTOMIZATION = Object.freeze({
  puck: Object.freeze([
    Object.freeze({ id: 'carbon', name: 'Carbon', color: '#111111', emissive: '#1f2937' }),
    Object.freeze({ id: 'volt', name: 'Volt', color: '#eab308', emissive: '#854d0e' }),
    Object.freeze({ id: 'magenta', name: 'Magenta', color: '#be185d', emissive: '#9f1239' }),
    Object.freeze({ id: 'frost', name: 'Frost', color: '#e0f2fe', emissive: '#0ea5e9' }),
    Object.freeze({ id: 'jade', name: 'Jade', color: '#064e3b', emissive: '#10b981' })
  ]),
  mallet: Object.freeze([
    Object.freeze({ id: 'crimson', name: 'Crimson', color: '#ff5577', knob: '#1f2937' }),
    Object.freeze({ id: 'cyan', name: 'Cyan', color: '#22d3ee', knob: '#0f172a' }),
    Object.freeze({ id: 'amber', name: 'Amber', color: '#f59e0b', knob: '#451a03' }),
    Object.freeze({ id: 'violet', name: 'Violet', color: '#a855f7', knob: '#312e81' }),
    Object.freeze({ id: 'lime', name: 'Lime', color: '#84cc16', knob: '#1a2e05' })
  ]),
  goals: Object.freeze([
    Object.freeze({ id: 'mintNet', name: 'Mint Net', color: '#99ffd6', emissive: '#1aaf80' }),
    Object.freeze({ id: 'crimsonNet', name: 'Crimson Net', color: '#ef4444', emissive: '#7f1d1d' }),
    Object.freeze({ id: 'cobaltNet', name: 'Cobalt Net', color: '#60a5fa', emissive: '#1d4ed8' }),
    Object.freeze({ id: 'amberNet', name: 'Amber Net', color: '#f59e0b', emissive: '#92400e' }),
    Object.freeze({ id: 'ghostNet', name: 'Ghost Net', color: '#e5e7eb', emissive: '#6b7280' })
  ])
});

const firstIds = Object.fromEntries(
  Object.entries(AIR_HOCKEY_CUSTOMIZATION).map(([key, options]) => [key, options?.[0]?.id])
);

export const AIR_HOCKEY_DEFAULT_UNLOCKS = Object.freeze(
  Object.entries(firstIds).reduce((acc, [key, id]) => {
    acc[key] = id ? [id] : [];
    return acc;
  }, {})
);

export const AIR_HOCKEY_OPTION_LABELS = Object.freeze(
  Object.entries(AIR_HOCKEY_CUSTOMIZATION).reduce((acc, [key, options]) => {
    acc[key] = Object.freeze(
      options.reduce((map, option) => {
        map[option.id] = option.name;
        return map;
      }, {})
    );
    return acc;
  }, {})
);

export const AIR_HOCKEY_STORE_ITEMS = [
  {
    id: 'puck-volt',
    type: 'puck',
    optionId: 'volt',
    name: 'Volt Puck',
    price: 220,
    description: 'High-voltage yellow puck glow.',
    thumbnail: swatchThumbnail(['#eab308', '#854d0e', '#fef08a'])
  },
  {
    id: 'puck-magenta',
    type: 'puck',
    optionId: 'magenta',
    name: 'Magenta Puck',
    price: 240,
    description: 'Magenta puck with vivid emissive edge.',
    thumbnail: swatchThumbnail(['#be185d', '#9f1239', '#fda4af'])
  },
  {
    id: 'puck-frost',
    type: 'puck',
    optionId: 'frost',
    name: 'Frost Puck',
    price: 260,
    description: 'Frost-white puck with cyan glow.',
    thumbnail: swatchThumbnail(['#e0f2fe', '#0ea5e9', '#bae6fd'])
  },
  {
    id: 'puck-jade',
    type: 'puck',
    optionId: 'jade',
    name: 'Jade Puck',
    price: 280,
    description: 'Deep jade puck with emerald shine.',
    thumbnail: swatchThumbnail(['#064e3b', '#10b981', '#6ee7b7'])
  },
  {
    id: 'mallet-cyan',
    type: 'mallet',
    optionId: 'cyan',
    name: 'Cyan Mallets',
    price: 260,
    description: 'Cyan mallets with midnight knobs.',
    thumbnail: swatchThumbnail(['#22d3ee', '#0f172a', '#cffafe'])
  },
  {
    id: 'mallet-amber',
    type: 'mallet',
    optionId: 'amber',
    name: 'Amber Mallets',
    price: 280,
    description: 'Amber mallets with dark wood knobs.',
    thumbnail: swatchThumbnail(['#f59e0b', '#451a03', '#fde68a'])
  },
  {
    id: 'mallet-violet',
    type: 'mallet',
    optionId: 'violet',
    name: 'Violet Mallets',
    price: 300,
    description: 'Violet mallets with indigo knobs.',
    thumbnail: swatchThumbnail(['#a855f7', '#312e81', '#e9d5ff'])
  },
  {
    id: 'mallet-lime',
    type: 'mallet',
    optionId: 'lime',
    name: 'Lime Mallets',
    price: 320,
    description: 'Lime mallets with forest knobs.',
    thumbnail: swatchThumbnail(['#84cc16', '#1a2e05', '#ecfccb'])
  },
  {
    id: 'goal-crimson',
    type: 'goals',
    optionId: 'crimsonNet',
    name: 'Crimson Net Goals',
    price: 330,
    description: 'Crimson goal nets with deep ember glow.',
    thumbnail: swatchThumbnail(['#ef4444', '#7f1d1d', '#fecaca'])
  },
  {
    id: 'goal-cobalt',
    type: 'goals',
    optionId: 'cobaltNet',
    name: 'Cobalt Net Goals',
    price: 360,
    description: 'Cobalt nets with electric blue emissive.',
    thumbnail: swatchThumbnail(['#60a5fa', '#1d4ed8', '#bfdbfe'])
  },
  {
    id: 'goal-amber',
    type: 'goals',
    optionId: 'amberNet',
    name: 'Amber Net Goals',
    price: 390,
    description: 'Amber nets with warm metallic shine.',
    thumbnail: swatchThumbnail(['#f59e0b', '#92400e', '#fde68a'])
  },
  {
    id: 'goal-ghost',
    type: 'goals',
    optionId: 'ghostNet',
    name: 'Ghost Net Goals',
    price: 420,
    description: 'Ghostly pale nets with steel glow.',
    thumbnail: swatchThumbnail(['#e5e7eb', '#6b7280', '#f8fafc'])
  }
];

export const AIR_HOCKEY_DEFAULT_LOADOUT = [
  { type: 'puck', optionId: AIR_HOCKEY_CUSTOMIZATION.puck[0].id, label: AIR_HOCKEY_CUSTOMIZATION.puck[0].name },
  { type: 'mallet', optionId: AIR_HOCKEY_CUSTOMIZATION.mallet[0].id, label: AIR_HOCKEY_CUSTOMIZATION.mallet[0].name },
  { type: 'goals', optionId: AIR_HOCKEY_CUSTOMIZATION.goals[0].id, label: AIR_HOCKEY_CUSTOMIZATION.goals[0].name }
];
