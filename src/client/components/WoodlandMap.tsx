import type { ReactElement } from 'react';
import { getClearingRuler } from '../../shared/board-rules';
import { CORVID_PLOT_NAMES_RU, FACTIONS, SUIT_COLORS, SUIT_NAMES_RU } from '../../shared/constants';
import { computeVisualArrowsForPhysicalMap } from '../../shared/physical-sync';
import type { ActionChoice, FactionId, GameState } from '../../shared/types';
import { playWoodenTap } from '../audio';
import { BuildingShortCode } from '../icons';

const TOKEN_GLYPH: Record<string, string> = {
  keep: '🏰',
  wood: '🪵',
  sympathy: '✊',
  tradepost_fox: '⚓',
  tradepost_rabbit: '⚓',
  tradepost_mouse: '⚓',
  tunnel: '🕳',
  mob: '🔥',
  scorched_earth: '💀',
};

export function WoodlandMap({
  state,
  actions,
  selectedClearingId,
  onSelectClearing,
  showPhysicalArrows = false,
}: {
  state: GameState;
  actions: ActionChoice[];
  selectedClearingId: number | null;
  onSelectClearing: (clearingId: number | null) => void;
  showPhysicalArrows?: boolean;
}): ReactElement {
  const { board } = state;
  const clearings = Object.values(board.clearings);
  const forests = Object.values(board.forests);

  const actionableClearings = new Set<number>();
  const destinationClearings = new Set<number>();
  for (const act of actions) {
    if (!act.legal) continue;
    if (act.clearingId) actionableClearings.add(act.clearingId);
    if (act.toClearingId) {
      if (!selectedClearingId || act.clearingId === selectedClearingId) {
        destinationClearings.add(act.toClearingId);
      }
    }
  }

  const physicalArrows = showPhysicalArrows
    ? computeVisualArrowsForPhysicalMap(state.physicalOpsThisTurn)
    : [];

  return (
    <div className={`map-frame map-theme-${board.mapId}`}>
      <svg
        viewBox="0 0 100 100"
        className="woodland-svg"
        role="img"
        aria-label="Интерактивная карта Леса Root"
      >
        <defs>
          <radialGradient id="lakeWater" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#296e73" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#1b3e42" stopOpacity="0.18" />
          </radialGradient>
          <marker
            id="moveArrowHead"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="4.2"
            markerHeight="4.2"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#f6d173" />
          </marker>
        </defs>

        {/* Decorative forest canopy silhouettes */}
        {board.mapId === 'lake' && (
          <ellipse cx="52" cy="51" rx="22" ry="19" fill="url(#lakeWater)" stroke="#4da7ad" strokeWidth="0.4" strokeDasharray="1.5 1.2" />
        )}

        {/* Rivers */}
        {board.rivers.map((r, idx) => {
          const a = board.clearings[r.from]!;
          const b = board.clearings[r.to]!;
          return (
            <line
              key={`riv_${idx}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className="river-edge"
            />
          );
        })}

        {/* Paths (Open & Mountain Closed Rubble) */}
        {board.paths.map((p, idx) => {
          const a = board.clearings[p.from]!;
          const b = board.clearings[p.to]!;
          const isHighlightedRoute =
            selectedClearingId !== null &&
            ((p.from === selectedClearingId && destinationClearings.has(p.to)) ||
              (p.to === selectedClearingId && destinationClearings.has(p.from)));
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;

          return (
            <g key={`path_${idx}`}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className={
                  p.closed
                    ? 'path-edge path-closed'
                    : isHighlightedRoute
                      ? 'path-edge path-highlighted'
                      : 'path-edge'
                }
              />
              {p.closed && (
                <g transform={`translate(${mx}, ${my})`}>
                  <rect x="-2.6" y="-1.8" width="5.2" height="3.6" rx="1" fill="#5e4b3e" stroke="#d9c6b0" strokeWidth="0.35" />
                  <text y="0.9" textAnchor="middle" fontSize="2.3" fill="#f5ede0">
                    ⛰
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Forest zones (Relics + Vagabond in Forest) */}
        {forests.map((f) => {
          const vagsHere = (['vagabond', 'vagabond2'] as const).filter(
            (vf) =>
              state.factions[vf]?.location.kind === 'forest' &&
              state.factions[vf]?.location.forestId === f.id,
          );
          if (f.relics.length === 0 && vagsHere.length === 0) {
            return (
              <g key={f.id} transform={`translate(${f.x}, ${f.y})`} opacity="0.36">
                <path d="M0 -2.1 L-1.8 1.4 L1.8 1.4 Z" fill="#4f6d52" />
              </g>
            );
          }
          return (
            <g key={f.id} transform={`translate(${f.x}, ${f.y})`}>
              <rect
                x="-5.4"
                y="-2.6"
                width="10.8"
                height="5.2"
                rx="2.4"
                fill="rgba(22, 34, 24, 0.86)"
                stroke="#6b8f6e"
                strokeWidth="0.35"
              />
              <text y="0.9" textAnchor="middle" fontSize="2.2" fill="#dcead8" fontWeight="600">
                🌲{f.relics.length > 0 ? `◆${f.relics.length}` : ''}
                {vagsHere.length > 0 ? ` 🦝` : ''}
              </text>
            </g>
          );
        })}

        {/* Clearings (#1 .. #12) */}
        {clearings.map((c) => {
          const ruler = getClearingRuler(state, c.id).ruler;
          const rulerColor = ruler ? FACTIONS[ruler].color : 'rgba(228, 219, 200, 0.34)';
          const suitColor = SUIT_COLORS[c.suit];
          const isSelected = selectedClearingId === c.id;
          const isActionable = actionableClearings.has(c.id);
          const isDest = destinationClearings.has(c.id);

          const warriorBadges: Array<{ faction: FactionId; count: number; hasWarlord: boolean }> = [];
          for (const seat of state.players) {
            const f = seat.faction;
            if (!f) continue;
            if (f === 'vagabond' || f === 'vagabond2') {
              const vag = state.factions[f];
              if (vag && vag.location.kind === 'clearing' && vag.location.clearingId === c.id) {
                warriorBadges.push({ faction: f, count: 1, hasWarlord: false });
              }
              continue;
            }
            const cnt = (c.warriors[f] ?? 0) + (f === 'hundreds' && c.warlord ? 1 : 0);
            if (cnt > 0) {
              warriorBadges.push({
                faction: f,
                count: cnt,
                hasWarlord: f === 'hundreds' && c.warlord,
              });
            }
          }

          return (
            <g
              key={c.id}
              transform={`translate(${c.x}, ${c.y})`}
              className="clearing-node"
              onClick={() => {
                playWoodenTap();
                onSelectClearing(isSelected ? null : c.id);
              }}
            >
              {/* Outer selection / destination halo */}
              {(isSelected || isDest || isActionable) && (
                <circle
                  r={isSelected ? 9.6 : 9.1}
                  fill="none"
                  stroke={isSelected ? '#ffffff' : isDest ? '#7be096' : '#f5cf70'}
                  strokeWidth={isSelected ? 0.85 : 0.55}
                  strokeDasharray={isDest ? '1.6 1' : undefined}
                  className="clearing-halo"
                />
              )}

              {/* Clearing disc with ruler border */}
              <circle
                r="7.9"
                fill="rgba(26, 29, 25, 0.94)"
                stroke={rulerColor}
                strokeWidth={ruler ? 1.05 : 0.55}
              />

              {/* Top pill: Clearing ID + Suit color dot + Ferry/Tower icon */}
              <g transform="translate(0, -6.1)">
                <rect
                  x="-5.1"
                  y="-1.9"
                  width="10.2"
                  height="3.5"
                  rx="1.7"
                  fill="#151715"
                  stroke={suitColor}
                  strokeWidth="0.45"
                />
                <circle cx="-3.2" cy="-0.15" r="1.05" fill={suitColor} />
                <text x="0.8" y="0.7" textAnchor="middle" fontSize="2.25" fontWeight="700" fill="#f5efe2">
                  №{c.id}
                  {board.ferryClearingId === c.id ? '⛴' : ''}
                  {board.towerClearingId === c.id ? '🗼' : ''}
                </text>
              </g>

              {/* Warriors row */}
              <g transform="translate(0, -1.3)">
                {warriorBadges.slice(0, 4).map((wb, idx) => {
                  const total = Math.min(4, warriorBadges.length);
                  const spacing = 3.7;
                  const ox = (idx - (total - 1) / 2) * spacing;
                  const fColor = FACTIONS[wb.faction].color;
                  const isVag = wb.faction === 'vagabond' || wb.faction === 'vagabond2';
                  return (
                    <g key={wb.faction} transform={`translate(${ox}, 0)`}>
                      <rect
                        x="-1.7"
                        y="-1.65"
                        width="3.4"
                        height="3.3"
                        rx={isVag ? 1.65 : 0.85}
                        fill={fColor}
                        stroke="#141614"
                        strokeWidth="0.3"
                      />
                      <text
                        y="0.78"
                        textAnchor="middle"
                        fontSize="2.05"
                        fontWeight="800"
                        fill="#141614"
                      >
                        {isVag ? 'Б' : `${wb.hasWarlord ? '★' : ''}${wb.count}`}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Building slots row */}
              <g transform="translate(0, 2.7)">
                {Array.from({ length: c.buildingSlots }).map((_, slotIdx) => {
                  const b = c.buildings[slotIdx];
                  const ox = (slotIdx - (c.buildingSlots - 1) / 2) * 3.4;
                  const fill = b
                    ? b.faction === 'neutral'
                      ? '#6d655b'
                      : FACTIONS[b.faction].color
                    : 'transparent';
                  return (
                    <g key={slotIdx} transform={`translate(${ox}, 0)`}>
                      <rect
                        x="-1.45"
                        y="-1.35"
                        width="2.9"
                        height="2.7"
                        rx="0.45"
                        fill={fill}
                        stroke={b ? '#141614' : 'rgba(218, 208, 188, 0.42)'}
                        strokeWidth="0.3"
                        strokeDasharray={b ? undefined : '0.6 0.5'}
                      />
                      {b && (
                        <text
                          y="0.68"
                          textAnchor="middle"
                          fontSize="1.65"
                          fontWeight="800"
                          fill={b.faction === 'neutral' ? '#f5efe4' : '#141614'}
                        >
                          {BuildingShortCode(b.type)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Tokens / Plots / Relics bottom row */}
              {(c.tokens.length > 0 || c.plots.length > 0 || c.relics.length > 0) && (
                <g transform="translate(0, 5.7)">
                  <rect
                    x="-5.3"
                    y="-1.35"
                    width="10.6"
                    height="2.6"
                    rx="1.2"
                    fill="rgba(16, 18, 16, 0.9)"
                  />
                  <text y="0.58" textAnchor="middle" fontSize="1.85" fill="#efe6d4">
                    {c.tokens.slice(0, 3).map((t) => TOKEN_GLYPH[t.type] ?? '●').join('')}
                    {c.tokens.length > 3 ? `+${c.tokens.length - 3}` : ''}
                    {c.plots.map((p) => (p.revealed && p.plotType !== 'hidden' ? `⚠${CORVID_PLOT_NAMES_RU[p.plotType][0]}` : '❓')).join('')}
                    {c.relics.map((r) => (r.revealed ? `◆${r.value}` : '◆')).join('')}
                  </text>
                </g>
              )}

              <title>
                {`Поляна №${c.id}: ${c.nameRu} (${SUIT_NAMES_RU[c.suit]}) · Правит: ${ruler ? FACTIONS[ruler].nameRu : 'Никто'}`}
              </title>
            </g>
          );
        })}

        {/* Physical Table Sync Visual Movement Arrows */}
        {physicalArrows.map((arr, idx) => {
          const fromC = board.clearings[arr.fromClearingId];
          const toC = board.clearings[arr.toClearingId];
          if (!fromC || !toC) return null;
          const mx = (fromC.x + toC.x) / 2;
          const my = (fromC.y + toC.y) / 2 - 4;
          return (
            <g key={`parr_${idx}`} className="physical-arrow-group">
              <path
                d={`M ${fromC.x} ${fromC.y} Q ${mx} ${my} ${toC.x} ${toC.y}`}
                fill="none"
                stroke="#f6d173"
                strokeWidth="0.95"
                strokeDasharray={arr.isFerry ? '2 1.2' : undefined}
                markerEnd="url(#moveArrowHead)"
              />
              <g transform={`translate(${mx}, ${my})`}>
                <rect x="-3.4" y="-1.8" width="6.8" height="3.5" rx="1.2" fill="#181a17" stroke={FACTIONS[arr.faction].color} strokeWidth="0.45" />
                <text y="0.7" textAnchor="middle" fontSize="2.1" fontWeight="800" fill="#f9e6a7">
                  {arr.isFerry ? '⛴' : `×${arr.totalCount}`}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
