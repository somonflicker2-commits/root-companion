import type { ReactElement } from 'react';
import { FACTIONS, SUIT_COLORS, SUIT_NAMES_RU } from '../shared/constants';
import type { BuildingType, CardSuit, FactionId, ItemType } from '../shared/types';

export function FactionCrest({
  faction,
  size = 28,
}: {
  faction: FactionId;
  size?: number;
}): ReactElement {
  const color = FACTIONS[faction].color;
  const paths: Record<FactionId, ReactElement> = {
    cats: (
      <>
        <path d="M5 20V5l5 4c2-1 4-1 4 0l5-4v15c0 2-14 2-14 0Z" fill={color} />
        <circle cx="9.2" cy="13" r="1.7" fill="#181a18" />
        <circle cx="14.8" cy="13" r="1.7" fill="#181a18" />
      </>
    ),
    eyrie: (
      <>
        <path d="M18 5c-4 0-8 3-10 7l-4 3 5 1c1 3 4 5 8 4 2-3 3-9 1-15Z" fill={color} />
        <circle cx="12.5" cy="11.5" r="1.6" fill="#181a18" />
      </>
    ),
    alliance: (
      <>
        <path d="M12 3 5 11v9h14v-9L12 3Z" fill={color} />
        <circle cx="9.5" cy="14" r="1.4" fill="#181a18" />
        <circle cx="14.5" cy="14" r="1.4" fill="#181a18" />
      </>
    ),
    vagabond: (
      <>
        <path d="M4 11 12 4l8 7-2 9H6l-2-9Z" fill={color} />
        <rect x="6.5" y="12" width="11" height="3.2" rx="1.5" fill="#181a18" />
        <circle cx="9.5" cy="13.6" r="1" fill={color} />
        <circle cx="14.5" cy="13.6" r="1" fill={color} />
      </>
    ),
    vagabond2: (
      <>
        <path d="M4 11 12 4l8 7-2 9H6l-2-9Z" fill={color} />
        <rect x="6.5" y="12" width="11" height="3.2" rx="1.5" fill="#181a18" />
        <path d="M12 3v4" stroke="#181a18" strokeWidth="1.8" />
      </>
    ),
    lizards: (
      <>
        <path d="M12 3 9 7 5 6l2 5-3 4 4 5h8l4-5-3-4 2-5-4 1-3-4Z" fill={color} />
        <circle cx="12" cy="13.5" r="2" fill="#181a18" />
      </>
    ),
    riverfolk: (
      <>
        <circle cx="12" cy="12.5" r="7.5" fill={color} />
        <circle cx="7" cy="7.5" r="2.2" fill={color} />
        <circle cx="17" cy="7.5" r="2.2" fill={color} />
        <circle cx="9.5" cy="12" r="1.4" fill="#181a18" />
        <circle cx="14.5" cy="12" r="1.4" fill="#181a18" />
      </>
    ),
    duchy: (
      <>
        <path d="M6 19v-7a6 6 0 0 1 12 0v7H6Z" fill={color} />
        <path d="M7 8 9 4l3 3 3-3 2 4H7Z" fill="#f0c85b" />
        <circle cx="12" cy="14.5" r="2" fill="#181a18" />
      </>
    ),
    corvids: (
      <>
        <path d="M7 6c4-2 9 0 10 5l4 3-5 2c-1 3-5 5-9 3V6Z" fill={color} />
        <circle cx="12" cy="11.5" r="1.5" fill="#181a18" />
      </>
    ),
    hundreds: (
      <>
        <path d="M4 6l4 4h8l4-4-2 13H6L4 6Z" fill={color} />
        <circle cx="9.5" cy="14" r="1.5" fill="#181a18" />
        <circle cx="14.5" cy="14" r="1.5" fill="#181a18" />
      </>
    ),
    keepers: (
      <>
        <rect x="5" y="5" width="14" height="15" rx="5" fill={color} />
        <path d="M12 5v15M8 12h8" stroke="#181a18" strokeWidth="2.2" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="crest-svg"
    >
      <circle cx="12" cy="12" r="11" fill="rgba(16, 18, 16, 0.72)" stroke={color} strokeWidth="1.4" />
      {paths[faction]}
    </svg>
  );
}

export function SuitIcon({
  suit,
  size = 16,
}: {
  suit: CardSuit | 'any';
  size?: number;
}): ReactElement {
  const color = suit === 'any' ? '#d3cbb8' : SUIT_COLORS[suit];
  const label = suit === 'any' ? 'Любая' : SUIT_NAMES_RU[suit];
  return (
    <span
      className="suit-pill"
      style={{ '--suit-color': color } as React.CSSProperties}
      title={label}
    >
      <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
        {suit === 'fox' && <path d="M3 4l4 4h6l4-4-2 12-5 2-5-2L3 4Z" fill={color} />}
        {suit === 'rabbit' && (
          <path d="M7 2c1 0 2 3 2 6h2c0-3 1-6 2-6s2 3 1 7a5 5 0 1 1-8 0c-1-4 0-7 1-7Z" fill={color} />
        )}
        {suit === 'mouse' && (
          <>
            <circle cx="6" cy="7" r="3" fill={color} />
            <circle cx="14" cy="7" r="3" fill={color} />
            <circle cx="10" cy="12" r="5" fill={color} />
          </>
        )}
        {suit === 'bird' && (
          <path d="M16 5c-4 0-7 2-9 5l-4 2 4 1c1 3 5 4 8 2 2-2 3-6 1-10Z" fill={color} />
        )}
        {suit === 'any' && (
          <circle cx="10" cy="10" r="6" fill="none" stroke={color} strokeWidth="2.2" strokeDasharray="3 2" />
        )}
      </svg>
    </span>
  );
}

export function ItemGlyph({ item }: { item: ItemType }): string {
  const map: Record<ItemType, string> = {
    boots: '🥾',
    bag: '🎒',
    crossbow: '🏹',
    hammer: '🔨',
    sword: '⚔',
    tea: '🍵',
    coin: '🪙',
    torch: '🔥',
  };
  return map[item];
}

export function BuildingShortCode(type: BuildingType): string {
  const map: Record<BuildingType, string> = {
    sawmill: 'ЛП',
    workshop: 'МС',
    recruiter: 'КЗ',
    roost: 'ГН',
    base_fox: 'БЗ',
    base_rabbit: 'БЗ',
    base_mouse: 'БЗ',
    garden_fox: 'СД',
    garden_rabbit: 'СД',
    garden_mouse: 'СД',
    citadel: 'ЦТ',
    market: 'РН',
    stronghold: 'КР',
    waystation_figure: 'СТ',
    waystation_tablet: 'СТ',
    waystation_jewelry: 'СТ',
    ruin: 'Р',
  };
  return map[type];
}
