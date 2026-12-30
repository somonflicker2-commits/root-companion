import type { ReactElement } from 'react';
import { FACTIONS, ITEM_NAMES_RU, SUIT_NAMES_RU, VAGABOND_ROLES } from '../shared/constants';
import type {
  BuildingType,
  CardSuit,
  CorvidPlotType,
  CraftCostSuit,
  FactionId,
  ItemType,
  RelicType,
  TokenType,
  VagabondRoleId,
} from '../shared/types';

export function getFactionPortraitSrc(faction: FactionId, role?: VagabondRoleId): string {
  if ((faction === 'vagabond' || faction === 'vagabond2') && role) {
    return `/assets/meeples/${role}.svg`;
  }
  return `/assets/factions/${faction}.svg`;
}

export function getFactionMeepleSrc(faction: FactionId, role?: VagabondRoleId): string {
  if (faction === 'vagabond' || faction === 'vagabond2') {
    return `/assets/meeples/${role ?? 'thief'}.svg`;
  }
  return `/assets/meeples/${faction}.svg`;
}

export function getVagabondPortraitSrc(role: VagabondRoleId): string {
  return `/assets/characters/${role}.svg`;
}

export function getVpMarkerSrc(faction: FactionId): string {
  return `/assets/factions/vp_${faction}.svg`;
}

export function getBuildingSpriteSrc(type: BuildingType): string {
  return `/assets/pieces/${type}.svg`;
}

export function getTokenSpriteSrc(type: TokenType): string {
  if (type === 'scorched_earth') return '/assets/items/torch.svg';
  return `/assets/pieces/${type}.svg`;
}

export function getPlotSpriteSrc(plotType: CorvidPlotType | 'hidden', revealed: boolean): string {
  if (!revealed || plotType === 'hidden') return '/assets/pieces/plot_hidden.svg';
  return `/assets/pieces/plot_${plotType}.svg`;
}

export function getRelicSpriteSrc(relicType: RelicType | 'hidden', revealed: boolean): string {
  if (!revealed || relicType === 'hidden') return '/assets/pieces/relic_hidden.svg';
  return `/assets/pieces/relic_${relicType}.svg`;
}

export function getItemSpriteSrc(item: ItemType): string {
  return `/assets/items/${item}.svg`;
}

export function getSuitSpriteSrc(suit: CardSuit): string {
  return `/assets/suits/${suit}.svg`;
}

export function FactionCrest({
  faction,
  role,
  size = 28,
}: {
  faction: FactionId;
  role?: VagabondRoleId;
  size?: number;
}): ReactElement {
  const label =
    (faction === 'vagabond' || faction === 'vagabond2') && role
      ? `${FACTIONS[faction].nameRu} (${VAGABOND_ROLES[role].nameRu})`
      : FACTIONS[faction].nameRu;
  return (
    <img
      src={getFactionPortraitSrc(faction, role)}
      alt={label}
      width={size}
      height={size}
      className="faction-crest-img"
      draggable={false}
    />
  );
}

export function MeepleIcon({
  faction,
  role,
  size = 22,
}: {
  faction: FactionId;
  role?: VagabondRoleId;
  size?: number;
}): ReactElement {
  return (
    <img
      src={getFactionMeepleSrc(faction, role)}
      alt={FACTIONS[faction].shortRu}
      width={size}
      height={size}
      className="meeple-svg-img"
      draggable={false}
    />
  );
}

export function SuitIcon({
  suit,
  size = 18,
}: {
  suit: CardSuit | CraftCostSuit;
  size?: number;
}): ReactElement {
  if (suit === 'any') {
    return (
      <span className="suit-any-badge" style={{ width: size, height: size }} title="Любая масть">
        ?
      </span>
    );
  }
  return (
    <img
      src={getSuitSpriteSrc(suit)}
      alt={SUIT_NAMES_RU[suit]}
      width={size}
      height={size}
      className="suit-icon-img"
      draggable={false}
    />
  );
}

export function ItemSprite({
  item,
  size = 24,
  exhausted = false,
  damaged = false,
}: {
  item: ItemType;
  size?: number;
  exhausted?: boolean;
  damaged?: boolean;
}): ReactElement {
  const cls = [
    'item-chit',
    exhausted ? 'is-exhausted' : '',
    damaged ? 'is-damaged' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <span
      className={cls}
      style={{ width: size, height: size }}
      title={`${ITEM_NAMES_RU[item]}${damaged ? ' (повреждён)' : exhausted ? ' (повёрнут)' : ''}`}
    >
      <img src={getItemSpriteSrc(item)} alt={ITEM_NAMES_RU[item]} draggable={false} />
    </span>
  );
}

export type UiIconName =
  | 'book'
  | 'board'
  | 'cards'
  | 'swords'
  | 'undo'
  | 'sound_on'
  | 'sound_off'
  | 'tv'
  | 'close'
  | 'check'
  | 'search'
  | 'crown'
  | 'zoom_in'
  | 'zoom_out'
  | 'reset'
  | 'play'
  | 'pause'
  | 'step_back'
  | 'step_fwd'
  | 'film'
  | 'eye';

export function UiIcon({
  name,
  size = 16,
}: {
  name: UiIconName;
  size?: number;
}): ReactElement {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: 'ui-stroke-icon',
  };

  switch (name) {
    case 'book':
      return (
        <svg {...common}>
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        </svg>
      );
    case 'board':
      return (
        <svg {...common}>
          <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
          <line x1="9" y1="3" x2="9" y2="18" />
          <line x1="15" y1="6" x2="15" y2="21" />
        </svg>
      );
    case 'cards':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="12" height="16" rx="2" />
          <path d="M15 7h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-3" />
        </svg>
      );
    case 'swords':
      return (
        <svg {...common}>
          <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" />
          <line x1="13" y1="19" x2="19" y2="13" />
          <line x1="16" y1="16" x2="20" y2="20" />
          <polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5" />
          <line x1="5" y1="14" x2="9" y2="18" />
          <line x1="7" y1="17" x2="4" y2="20" />
        </svg>
      );
    case 'undo':
      return (
        <svg {...common}>
          <path d="M3 7v6h6" />
          <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
        </svg>
      );
    case 'sound_on':
      return (
        <svg {...common}>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M19 5a10 10 0 0 1 0 14" />
        </svg>
      );
    case 'sound_off':
      return (
        <svg {...common}>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <line x1="22" y1="9" x2="16" y2="15" />
          <line x1="16" y1="9" x2="22" y2="15" />
        </svg>
      );
    case 'tv':
      return (
        <svg {...common}>
          <rect x="2" y="4" width="20" height="13" rx="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </svg>
      );
    case 'close':
      return (
        <svg {...common}>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      );
    case 'check':
      return (
        <svg {...common}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );
    case 'crown':
      return (
        <svg {...common}>
          <path d="M3 18h18L19 7l-5 4-2-6-2 6-5-4-2 11z" />
        </svg>
      );
    case 'zoom_in':
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
          <line x1="11" y1="8" x2="11" y2="14" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      );
    case 'zoom_out':
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      );
    case 'reset':
      return (
        <svg {...common}>
          <polyline points="1 4 1 10 7 10" />
          <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
        </svg>
      );
    case 'play':
      return (
        <svg {...common}>
          <polygon points="6 4 20 12 6 20 6 4" fill="currentColor" />
        </svg>
      );
    case 'pause':
      return (
        <svg {...common}>
          <rect x="6" y="4" width="4" height="16" fill="currentColor" />
          <rect x="14" y="4" width="4" height="16" fill="currentColor" />
        </svg>
      );
    case 'step_back':
      return (
        <svg {...common}>
          <polygon points="19 20 9 12 19 4 19 20" />
          <line x1="5" y1="19" x2="5" y2="5" />
        </svg>
      );
    case 'step_fwd':
      return (
        <svg {...common}>
          <polygon points="5 4 15 12 5 20 5 4" />
          <line x1="19" y1="5" x2="19" y2="19" />
        </svg>
      );
    case 'film':
      return (
        <svg {...common}>
          <rect x="2" y="3" width="20" height="18" rx="2" />
          <line x1="7" y1="3" x2="7" y2="21" />
          <line x1="17" y1="3" x2="17" y2="21" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <line x1="2" y1="7.5" x2="7" y2="7.5" />
          <line x1="2" y1="16.5" x2="7" y2="16.5" />
          <line x1="17" y1="7.5" x2="22" y2="7.5" />
          <line x1="17" y1="16.5" x2="22" y2="16.5" />
        </svg>
      );
    case 'eye':
      return (
        <svg {...common}>
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
  }
}

export function BattleDieFace({ value }: { value: 0 | 1 | 2 | 3 }): ReactElement {
  return (
    <svg viewBox="0 0 64 64" width={48} height={48} className="root-die-svg" aria-label={`Кубик: ${value}`}>
      <polygon
        points="20,4 44,4 60,20 60,44 44,60 20,60 4,44 4,20"
        fill="#FAF4E4"
        stroke="#231F20"
        strokeWidth="2.5"
      />
      <polygon
        points="22,12 42,12 52,22 52,42 42,52 22,52 12,42 12,22"
        fill="none"
        stroke="#231F20"
        strokeWidth="1.2"
        opacity="0.55"
      />
      <line x1="20" y1="4" x2="22" y2="12" stroke="#231F20" strokeWidth="1.2" opacity="0.55" />
      <line x1="44" y1="4" x2="42" y2="12" stroke="#231F20" strokeWidth="1.2" opacity="0.55" />
      <line x1="60" y1="20" x2="52" y2="22" stroke="#231F20" strokeWidth="1.2" opacity="0.55" />
      <line x1="60" y1="44" x2="52" y2="42" stroke="#231F20" strokeWidth="1.2" opacity="0.55" />
      <line x1="44" y1="60" x2="42" y2="52" stroke="#231F20" strokeWidth="1.2" opacity="0.55" />
      <line x1="20" y1="60" x2="22" y2="52" stroke="#231F20" strokeWidth="1.2" opacity="0.55" />
      <line x1="4" y1="44" x2="12" y2="42" stroke="#231F20" strokeWidth="1.2" opacity="0.55" />
      <line x1="4" y1="20" x2="12" y2="22" stroke="#231F20" strokeWidth="1.2" opacity="0.55" />
      <text
        x="32"
        y="40"
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontSize="26"
        fontWeight="700"
        fill="#231F20"
      >
        {value}
      </text>
    </svg>
  );
}
