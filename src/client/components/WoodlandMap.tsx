import {
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type TouchEvent as ReactTouchEvent,
  type WheelEvent as ReactWheelEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { getClearingRuler } from '../../shared/board-rules';
import {
  BUILDING_NAMES_RU,
  CORVID_PLOT_NAMES_RU,
  FACTIONS,
  ITEM_NAMES_RU,
  MAP_META,
  RELIC_NAMES_RU,
  SUIT_COLORS,
  SUIT_NAMES_RU,
  TOKEN_NAMES_RU,
  VAGABOND_ROLES,
} from '../../shared/constants';
import {
  BOARD_VIEWBOX_H,
  BOARD_VIEWBOX_W,
  ITEM_SUPPLY_SLOTS_ORDER,
  MAP_ITEM_SUPPLY_GRIDS,
  getClearingVisualLayout,
  getForestVisualPosition,
} from '../../shared/maps';
import { computeVisualArrowsForPhysicalMap } from '../../shared/physical-sync';
import type { ReplayStepAnalysis } from '../../shared/replay';
import type { ActionChoice, FactionId, GameState } from '../../shared/types';
import {
  UiIcon,
  getBuildingSpriteSrc,
  getFactionMeepleSrc,
  getItemSpriteSrc,
  getPlotSpriteSrc,
  getRelicSpriteSrc,
  getSuitSpriteSrc,
  getTokenSpriteSrc,
  getVpMarkerSrc,
} from '../icons';
import { ReplayTacticalOverlay } from './ReplayTacticalOverlay';

interface WoodlandMapProps {
  state: GameState;
  actions: ActionChoice[];
  selectedClearingId: number | null;
  onSelectClearing: (clearingId: number | null) => void;
  showPhysicalArrows?: boolean;
  showClearingNumbers?: boolean;
  replayAnalysis?: ReplayStepAnalysis | null;
  replayAnimKey?: number;
  autoFocusClearingId?: number | null;
}

const VP_TRACK_X_START = 58;
const VP_TRACK_CELL_W = 74.1;
const VP_TRACK_Y = 2121;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4.5;

const TOKEN_RING_OFFSETS: Array<[number, number]> = [
  [-116, -86],
  [116, -86],
  [-126, 22],
  [126, 22],
  [-94, 110],
  [94, 110],
  [0, -124],
  [0, 128],
];

const WARRIOR_CANDIDATE_OFFSETS: Array<[number, number]> = [
  [0, 54],
  [76, 38],
  [-76, 38],
  [84, -28],
  [-84, -28],
  [0, -48],
  [54, 78],
  [-54, 78],
];

function clampPan(panX: number, panY: number, zoom: number): { x: number; y: number } {
  const vbW = BOARD_VIEWBOX_W / zoom;
  const vbH = BOARD_VIEWBOX_H / zoom;
  const maxX = Math.max(0, BOARD_VIEWBOX_W - vbW);
  const maxY = Math.max(0, BOARD_VIEWBOX_H - vbH);
  return {
    x: Math.max(0, Math.min(maxX, panX)),
    y: Math.max(0, Math.min(maxY, panY)),
  };
}

function pickOpenWarriorOffsets(
  px: number,
  py: number,
  occupiedGates: Array<[number, number]>,
  count: number,
): Array<[number, number]> {
  if (occupiedGates.length === 0) {
    return [
      [0, 12],
      [-76, 16],
      [76, 16],
      [-52, 68],
      [52, 68],
      [0, -56],
    ].slice(0, count) as Array<[number, number]>;
  }
  const scored = WARRIOR_CANDIDATE_OFFSETS.map((off) => {
    const wx = px + off[0];
    const wy = py + off[1];
    let minGateDist = Infinity;
    for (const [gx, gy] of occupiedGates) {
      const d = Math.hypot(wx - gx, wy - gy);
      if (d < minGateDist) minGateDist = d;
    }
    return { off, minGateDist };
  }).sort((a, b) => b.minGateDist - a.minGateDist);

  const chosen: Array<[number, number]> = [];
  for (const cand of scored) {
    if (chosen.length >= count) break;
    const tooClose = chosen.some(
      (prev) => Math.hypot(cand.off[0] - prev[0], cand.off[1] - prev[1]) < 68,
    );
    if (!tooClose) chosen.push(cand.off);
  }
  while (chosen.length < count) {
    chosen.push(WARRIOR_CANDIDATE_OFFSETS[chosen.length % WARRIOR_CANDIDATE_OFFSETS.length]!);
  }
  return chosen;
}

export function WoodlandMap({
  state,
  actions,
  selectedClearingId,
  onSelectClearing,
  showPhysicalArrows = false,
  showClearingNumbers = true,
  replayAnalysis = null,
  replayAnimKey = 0,
  autoFocusClearingId = null,
}: WoodlandMapProps): ReactElement {
  const mapId = state.board.mapId;
  const randomSuits = MAP_META[mapId].randomSuits;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{ dist: number; startZoom: number } | null>(null);

  useEffect(() => {
    if (!autoFocusClearingId || zoom <= 1.05) return;
    const target = getClearingVisualLayout(mapId, autoFocusClearingId);
    const vbW = BOARD_VIEWBOX_W / zoom;
    const vbH = BOARD_VIEWBOX_H / zoom;
    setPan(clampPan(target.px - vbW / 2, target.py - vbH / 2, zoom));
  }, [autoFocusClearingId, mapId, zoom]);

  const applyZoomAroundBoardPoint = (nextZoomRaw: number, boardX: number, boardY: number) => {
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoomRaw.toFixed(2))));
    if (nextZoom <= 1.01) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const curW = BOARD_VIEWBOX_W / zoom;
    const curH = BOARD_VIEWBOX_H / zoom;
    const relX = (boardX - pan.x) / curW;
    const relY = (boardY - pan.y) / curH;
    const nextW = BOARD_VIEWBOX_W / nextZoom;
    const nextH = BOARD_VIEWBOX_H / nextZoom;
    setZoom(nextZoom);
    setPan(clampPan(boardX - relX * nextW, boardY - relY * nextH, nextZoom));
  };

  const stepZoom = (factor: number) => {
    const curW = BOARD_VIEWBOX_W / zoom;
    const curH = BOARD_VIEWBOX_H / zoom;
    applyZoomAroundBoardPoint(zoom * factor, pan.x + curW / 2, pan.y + curH / 2);
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && zoom <= 1.01) return;
    e.preventDefault();
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const curW = BOARD_VIEWBOX_W / zoom;
    const curH = BOARD_VIEWBOX_H / zoom;
    const bx = pan.x + ((e.clientX - rect.left) / rect.width) * curW;
    const by = pan.y + ((e.clientY - rect.top) / rect.height) * curH;
    const factor = e.deltaY < 0 ? 1.22 : 1 / 1.22;
    applyZoomAroundBoardPoint(zoom * factor, bx, by);
  };

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (zoom <= 1.01 || e.pointerType === 'touch') return;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || !d.active || d.pointerId !== e.pointerId) return;
    const dxPx = e.clientX - d.startClientX;
    const dyPx = e.clientY - d.startClientY;
    if (Math.hypot(dxPx, dyPx) > 6) d.moved = true;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const curW = BOARD_VIEWBOX_W / zoom;
    const curH = BOARD_VIEWBOX_H / zoom;
    const nextX = d.startPanX - (dxPx / rect.width) * curW;
    const nextY = d.startPanY - (dyPx / rect.height) * curH;
    setPan(clampPan(nextX, nextY, zoom));
  };

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setTimeout(() => {
        dragRef.current = null;
      }, 0);
    }
  };

  const handleTouchStart = (e: ReactTouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0]!.clientX - e.touches[1]!.clientX;
      const dy = e.touches[0]!.clientY - e.touches[1]!.clientY;
      pinchRef.current = { dist: Math.hypot(dx, dy) || 1, startZoom: zoom };
    } else if (e.touches.length === 1 && zoom > 1.01) {
      dragRef.current = {
        active: true,
        pointerId: -1,
        startClientX: e.touches[0]!.clientX,
        startClientY: e.touches[0]!.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        moved: false,
      };
    }
  };

  const handleTouchMove = (e: ReactTouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      e.preventDefault();
      const dx = e.touches[0]!.clientX - e.touches[1]!.clientX;
      const dy = e.touches[0]!.clientY - e.touches[1]!.clientY;
      const ratio = Math.hypot(dx, dy) / pinchRef.current.dist;
      const curW = BOARD_VIEWBOX_W / zoom;
      const curH = BOARD_VIEWBOX_H / zoom;
      applyZoomAroundBoardPoint(
        pinchRef.current.startZoom * ratio,
        pan.x + curW / 2,
        pan.y + curH / 2,
      );
    } else if (e.touches.length === 1 && dragRef.current && zoom > 1.01) {
      e.preventDefault();
      const dxPx = e.touches[0]!.clientX - dragRef.current.startClientX;
      const dyPx = e.touches[0]!.clientY - dragRef.current.startClientY;
      if (Math.hypot(dxPx, dyPx) > 6) dragRef.current.moved = true;
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return;
      const curW = BOARD_VIEWBOX_W / zoom;
      const curH = BOARD_VIEWBOX_H / zoom;
      setPan(
        clampPan(
          dragRef.current.startPanX - (dxPx / rect.width) * curW,
          dragRef.current.startPanY - (dyPx / rect.height) * curH,
          zoom,
        ),
      );
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
    setTimeout(() => {
      dragRef.current = null;
    }, 0);
  };

  const legalClearingIds = new Set<number>();
  for (const a of actions) {
    if (!a.legal) continue;
    if (a.clearingId) legalClearingIds.add(a.clearingId);
    if (a.toClearingId) legalClearingIds.add(a.toClearingId);
  }

  const arrows = showPhysicalArrows
    ? computeVisualArrowsForPhysicalMap(state.physicalOpsThisTurn)
    : [];

  const clearings = Object.values(state.board.clearings).sort((a, b) => a.id - b.id);
  const supplyGrid = MAP_ITEM_SUPPLY_GRIDS[mapId];

  const playersByScore = new Map<number, FactionId[]>();
  for (const p of state.players) {
    if (!p.faction || p.dominanceSuit || p.coalitionWith) continue;
    const clamped = Math.max(0, Math.min(30, p.score));
    const bucket = playersByScore.get(clamped) ?? [];
    bucket.push(p.faction);
    playersByScore.set(clamped, bucket);
  }

  const vbW = BOARD_VIEWBOX_W / zoom;
  const vbH = BOARD_VIEWBOX_H / zoom;

  return (
    <div className="map-board-wrap" onWheel={handleWheel}>
      <div className="map-zoom-controls" aria-label="Масштаб карты">
        <button
          type="button"
          className="map-zoom-btn"
          title="Приблизить карту"
          aria-label="Приблизить карту"
          disabled={zoom >= MAX_ZOOM}
          onClick={() => stepZoom(1.35)}
        >
          <UiIcon name="zoom_in" size={15} />
        </button>
        <span className="map-zoom-readout">{zoom.toFixed(1)}×</span>
        <button
          type="button"
          className="map-zoom-btn"
          title="Отдалить карту"
          aria-label="Отдалить карту"
          disabled={zoom <= MIN_ZOOM}
          onClick={() => stepZoom(1 / 1.35)}
        >
          <UiIcon name="zoom_out" size={15} />
        </button>
        {zoom > 1.01 && (
          <button
            type="button"
            className="map-zoom-btn reset"
            title="Сбросить масштаб 1:1"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            1:1
          </button>
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox={`${pan.x.toFixed(1)} ${pan.y.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`}
        className={zoom > 1.01 ? 'woodland-board-svg is-zoomed' : 'woodland-board-svg'}
        role="img"
        aria-label={`Игровое поле Root — ${MAP_META[mapId].nameRu}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <defs>
          <filter id="cardboard-chit" x="-28%" y="-25%" width="156%" height="165%">
            <feMorphology in="SourceAlpha" operator="dilate" radius="1.8" result="rimAlpha" />
            <feFlood floodColor="#1E1A17" result="rimInk" />
            <feComposite in="rimInk" in2="rimAlpha" operator="in" result="rim" />
            <feOffset in="rim" dx="0" dy="4" result="thickness" />
            <feDropShadow
              in="thickness"
              dx="0"
              dy="5"
              stdDeviation="4.2"
              floodColor="#0E0B08"
              floodOpacity="0.62"
              result="shadow"
            />
            <feMerge>
              <feMergeNode in="shadow" />
              <feMergeNode in="thickness" />
              <feMergeNode in="rim" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id="meeple-wood" x="-35%" y="-30%" width="170%" height="175%">
            <feMorphology in="SourceAlpha" operator="dilate" radius="2.6" result="outlineAlpha" />
            <feFlood floodColor="#1C1714" result="woodInk" />
            <feComposite in="woodInk" in2="outlineAlpha" operator="in" result="inkRim" />
            <feOffset in="inkRim" dx="0" dy="5" result="woodDepth" />
            <feDropShadow
              in="woodDepth"
              dx="0"
              dy="7"
              stdDeviation="5"
              floodColor="#0B0907"
              floodOpacity="0.72"
              result="woodShadow"
            />
            <feMerge>
              <feMergeNode in="woodShadow" />
              <feMergeNode in="woodDepth" />
              <feMergeNode in="inkRim" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <marker
            id="move-arrow-tip"
            viewBox="0 0 12 12"
            refX="9"
            refY="6"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto-start-reverse"
          >
            <path d="M 1 1 L 11 6 L 1 11 z" fill="#BC4424" stroke="#FAF5E8" strokeWidth="1.2" />
          </marker>
        </defs>

        {/* Layer 0: Official Ultra-HD 3479×3189 2D Kyle Ferrin Illustrated Board */}
        <image
          href={`/assets/maps/${mapId}.webp`}
          x={0}
          y={0}
          width={BOARD_VIEWBOX_W}
          height={BOARD_VIEWBOX_H}
          preserveAspectRatio="none"
        />

        {/* Layer 1: Pure Vector Item Chits in the Board's Printed Top Supply Grid */}
        <g className="board-item-supply-layer">
          {ITEM_SUPPLY_SLOTS_ORDER.map((slot) => {
            const available = state.itemSupply[slot.item] ?? 0;
            if (available <= slot.copyIndex) return null;
            const cx = supplyGrid.xStart + slot.col * supplyGrid.xStep;
            const cy = slot.row === 0 ? supplyGrid.yRow0 : supplyGrid.yRow1;
            return (
              <g key={`${slot.item}_${slot.copyIndex}`} filter="url(#cardboard-chit)">
                <title>{`Запас для ремесла: ${ITEM_NAMES_RU[slot.item]}`}</title>
                <image
                  href={getItemSpriteSrc(slot.item)}
                  x={cx - 33}
                  y={cy - 33}
                  width={66}
                  height={66}
                />
              </g>
            );
          })}
        </g>

        {/* Layer 2: Mountain Closed Rubble Barriers */}
        {mapId === 'mountain' &&
          state.board.paths
            .filter((p) => p.closed)
            .map((p) => {
              const a = getClearingVisualLayout(mapId, p.from);
              const b = getClearingVisualLayout(mapId, p.to);
              const mx = (a.px + b.px) / 2;
              const my = (a.py + b.py) / 2;
              const angle = (Math.atan2(b.py - a.py, b.px - a.px) * 180) / Math.PI;
              return (
                <g
                  key={`rubble_${p.from}_${p.to}`}
                  transform={`translate(${mx}, ${my}) rotate(${angle})`}
                  filter="url(#cardboard-chit)"
                >
                  <title>{`Заваленная горная тропа №${p.from} ↔ №${p.to} (расчистка за карту даёт +1 ПО)`}</title>
                  <rect
                    x={-92}
                    y={-30}
                    width={184}
                    height={60}
                    rx={12}
                    fill="#4A382E"
                    stroke="#1E1714"
                    strokeWidth={3.5}
                  />
                  <circle cx={-50} cy={-4} r={16} fill="#786A62" stroke="#231F20" strokeWidth={2.5} />
                  <circle cx={-12} cy={6} r={19} fill="#8E7E74" stroke="#231F20" strokeWidth={2.5} />
                  <circle cx={32} cy={-5} r={17} fill="#6B5E56" stroke="#231F20" strokeWidth={2.5} />
                  <circle cx={64} cy={7} r={13} fill="#9A8B80" stroke="#231F20" strokeWidth={2.5} />
                </g>
              );
            })}

        {/* Layer 3: Forests (Wooden Vagabond Pawns & Vector Relics) */}
        {Object.values(state.board.forests).map((f) => {
          const [fx, fy] = getForestVisualPosition(mapId, f.id);
          const vagsInForest = (['vagabond', 'vagabond2'] as const).filter((vf) => {
            const v = state.factions[vf];
            return v && v.location.kind === 'forest' && v.location.forestId === f.id;
          });
          if (vagsInForest.length === 0 && f.relics.length === 0) return null;

          return (
            <g key={f.id} transform={`translate(${fx}, ${fy})`}>
              {f.relics.length > 0 && (
                <g transform="translate(-46, 0)" filter="url(#cardboard-chit)">
                  <title>{`Лес «${f.nameRu}»: реликвий Хранителей — ${f.relics.length}`}</title>
                  <image
                    href={getRelicSpriteSrc(
                      f.relics[0]!.revealed ? f.relics[0]!.relicType : 'hidden',
                      f.relics[0]!.revealed,
                    )}
                    x={-38}
                    y={-38}
                    width={76}
                    height={76}
                  />
                  {f.relics.length > 1 && (
                    <g transform="translate(28, -28)">
                      <circle r={18} fill="#1F1B18" stroke="#FAF5E8" strokeWidth={2.5} />
                      <text
                        y={6.5}
                        textAnchor="middle"
                        fill="#FAF5E8"
                        fontSize="20"
                        fontWeight="700"
                      >
                        {f.relics.length}
                      </text>
                    </g>
                  )}
                </g>
              )}

              {vagsInForest.map((vf, idx) => {
                const role = state.factions[vf]?.role;
                return (
                  <g
                    key={vf}
                    transform={`translate(${idx * 78 + (f.relics.length > 0 ? 40 : 0)}, 0)`}
                    filter="url(#meeple-wood)"
                  >
                    <title>{`${FACTIONS[vf].nameRu} (${role ? VAGABOND_ROLES[role].nameRu : ''}) в лесу «${f.nameRu}»`}</title>
                    <image
                      href={getFactionMeepleSrc(vf, role)}
                      x={-45}
                      y={-46}
                      width={90}
                      height={90}
                    />
                  </g>
                );
              })}
            </g>
          );
        })}

        {/* Layer 4: Clearings — Vector Buildings, Tokens, Landmarks & Wooden Meeples */}
        {clearings.map((c) => {
          const layout = getClearingVisualLayout(mapId, c.id);
          const isSelected = selectedClearingId === c.id;
          const isLegalTarget = legalClearingIds.has(c.id);
          const isBattleHere = state.battle?.clearingId === c.id;
          const rulerInfo = getClearingRuler(state, c.id);

          const warriorGroups: Array<{
            faction: FactionId;
            count: number;
            hasWarlord?: boolean;
            isVagabond?: boolean;
          }> = [];

          for (const seat of state.players) {
            const f = seat.faction;
            if (!f) continue;
            if (f === 'vagabond' || f === 'vagabond2') {
              const vag = state.factions[f];
              if (vag && vag.location.kind === 'clearing' && vag.location.clearingId === c.id) {
                warriorGroups.push({ faction: f, count: 1, isVagabond: true });
              }
              continue;
            }
            const regular = c.warriors[f] ?? 0;
            const warlord = f === 'hundreds' && c.warlord;
            if (regular > 0 || warlord) {
              warriorGroups.push({
                faction: f,
                count: regular + (warlord ? 1 : 0),
                hasWarlord: warlord,
              });
            }
          }

          const tokenStacks: Array<{
            key: string;
            src: string;
            labelRu: string;
            count: number;
          }> = [];
          const tokenMap = new Map<string, { src: string; labelRu: string; count: number }>();
          for (const tok of c.tokens) {
            const entry = tokenMap.get(tok.type);
            if (entry) {
              entry.count += 1;
            } else {
              tokenMap.set(tok.type, {
                src: getTokenSpriteSrc(tok.type),
                labelRu: TOKEN_NAMES_RU[tok.type],
                count: 1,
              });
            }
          }
          for (const [k, val] of tokenMap.entries()) {
            tokenStacks.push({ key: k, ...val });
          }
          for (const pl of c.plots) {
            const pName =
              pl.revealed && pl.plotType !== 'hidden'
                ? CORVID_PLOT_NAMES_RU[pl.plotType]
                : 'Скрытый заговор Ворон';
            tokenStacks.push({
              key: pl.id,
              src: getPlotSpriteSrc(pl.plotType, pl.revealed),
              labelRu: pName,
              count: 1,
            });
          }
          for (const rel of c.relics) {
            const rName = rel.revealed
              ? `${RELIC_NAMES_RU[rel.relicType]} (${rel.value} ПО)`
              : 'Реликвия Хранителей';
            tokenStacks.push({
              key: rel.id,
              src: getRelicSpriteSrc(rel.relicType, rel.revealed),
              labelRu: rName,
              count: 1,
            });
          }

          const occupiedGates = layout.gates.filter((_, idx) => Boolean(c.buildings[idx]));
          const openOffsets = pickOpenWarriorOffsets(
            layout.px,
            layout.py,
            occupiedGates,
            Math.min(6, warriorGroups.length),
          );

          return (
            <g
              key={c.id}
              className="board-clearing-group"
              onClick={() => {
                if (dragRef.current?.moved) return;
                onSelectClearing(isSelected ? null : c.id);
              }}
            >
              <title>{`Поляна №${c.id} «${c.nameRu}» (${SUIT_NAMES_RU[c.suit]}) · Правит: ${rulerInfo.ruler ? FACTIONS[rulerInfo.ruler].nameRu : 'Никто'}`}</title>

              <circle
                cx={layout.px}
                cy={layout.py}
                r={176}
                fill="transparent"
                stroke={
                  isBattleHere
                    ? '#BC4424'
                    : isSelected
                      ? '#1F1B18'
                      : isLegalTarget
                        ? '#D18C1D'
                        : 'transparent'
                }
                strokeWidth={isSelected || isBattleHere ? 9 : 7}
                strokeDasharray={isLegalTarget && !isSelected ? '18 11' : undefined}
              />

              {randomSuits && (
                <g
                  transform={`translate(${layout.px + (layout.suitMarkerOffset?.[0] ?? 115)}, ${layout.py + (layout.suitMarkerOffset?.[1] ?? -45)})`}
                  filter="url(#cardboard-chit)"
                >
                  <title>{`Жетон масти поляны: ${SUIT_NAMES_RU[c.suit]}`}</title>
                  <circle
                    r={37}
                    fill="#F5ECD8"
                    stroke={SUIT_COLORS[c.suit]}
                    strokeWidth={6}
                  />
                  <image
                    href={getSuitSpriteSrc(c.suit)}
                    x={-23}
                    y={-23}
                    width={46}
                    height={46}
                  />
                </g>
              )}

              {layout.gates.map(([gx, gy], slotIdx) => {
                const b = c.buildings[slotIdx];
                if (!b) return null;
                const tilt = slotIdx % 2 === 0 ? -2 : 2;
                return (
                  <g
                    key={b.id}
                    transform={`translate(${gx}, ${gy}) rotate(${tilt})`}
                    filter="url(#cardboard-chit)"
                  >
                    <title>{BUILDING_NAMES_RU[b.type]}</title>
                    <image
                      href={getBuildingSpriteSrc(b.type)}
                      x={-51}
                      y={-51}
                      width={102}
                      height={102}
                    />
                  </g>
                );
              })}

              {state.board.ferryClearingId === c.id && (
                <g
                  transform={`translate(${layout.portPos?.[0] ?? layout.px + 120}, ${layout.portPos?.[1] ?? layout.py + 90})`}
                  filter="url(#meeple-wood)"
                >
                  <title>Паром Озера (+1 карта при переправе)</title>
                  <image href="/assets/pieces/ferry.svg" x={-62} y={-50} width={124} height={100} />
                </g>
              )}

              {state.board.towerClearingId === c.id && (
                <g
                  transform={`translate(${layout.px - 95}, ${layout.py - 88})`}
                  filter="url(#meeple-wood)"
                >
                  <title>Башня перевала (+1 ПО в конце Вечера за правление)</title>
                  <image href="/assets/pieces/tower.svg" x={-48} y={-58} width={96} height={116} />
                </g>
              )}

              {tokenStacks.slice(0, 8).map((tok, tIdx) => {
                const [ox, oy] = TOKEN_RING_OFFSETS[tIdx]!;
                return (
                  <g
                    key={tok.key}
                    transform={`translate(${layout.px + ox}, ${layout.py + oy})`}
                  >
                    <title>{tok.count > 1 ? `${tok.labelRu} ×${tok.count}` : tok.labelRu}</title>
                    <g filter="url(#cardboard-chit)">
                      <image href={tok.src} x={-41} y={-41} width={82} height={82} />
                    </g>
                    {tok.count > 1 && (
                      <g transform="translate(28, -28)">
                        <circle r={19} fill="#1F1B18" stroke="#FAF5E8" strokeWidth={2.5} />
                        <text
                          y={6.5}
                          textAnchor="middle"
                          fill="#FAF5E8"
                          fontSize="21"
                          fontWeight="700"
                        >
                          {tok.count}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {warriorGroups.slice(0, 6).map((wg, wIdx) => {
                const [wx, wy] = openOffsets[wIdx]!;
                const role =
                  wg.faction === 'vagabond' || wg.faction === 'vagabond2'
                    ? state.factions[wg.faction]?.role
                    : undefined;
                const copiesToFan = Math.min(3, wg.count);

                return (
                  <g
                    key={wg.faction}
                    transform={`translate(${layout.px + wx}, ${layout.py + wy})`}
                  >
                    <title>{`${FACTIONS[wg.faction].nameRu}: ${wg.isVagabond ? 'пешка Бродяги' : `${wg.count} воин.`}${wg.hasWarlord ? ' (с Полководцем)' : ''}`}</title>
                    {Array.from({ length: copiesToFan }).map((_, cIdx) => {
                      const shiftX = (cIdx - (copiesToFan - 1) / 2) * 22;
                      const shiftY = -cIdx * 6;
                      return (
                        <g
                          key={cIdx}
                          transform={`translate(${shiftX}, ${shiftY})`}
                          filter="url(#meeple-wood)"
                        >
                          <image
                            href={getFactionMeepleSrc(wg.faction, role)}
                            x={-44}
                            y={-46}
                            width={88}
                            height={88}
                          />
                        </g>
                      );
                    })}

                    {!wg.isVagabond && wg.count > 1 && (
                      <g transform="translate(36, 26)">
                        <circle
                          r={22}
                          fill="#1F1B18"
                          stroke={wg.hasWarlord ? '#E5BE3B' : '#FAF5E8'}
                          strokeWidth={3}
                        />
                        <text
                          y={7.5}
                          textAnchor="middle"
                          fill="#FAF5E8"
                          fontSize="24"
                          fontWeight="700"
                        >
                          {wg.count}
                        </text>
                      </g>
                    )}

                    {wg.hasWarlord && wg.count === 1 && (
                      <g transform="translate(34, 24)">
                        <circle r={15} fill="#E5BE3B" stroke="#1F1B18" strokeWidth={2.5} />
                      </g>
                    )}
                  </g>
                );
              })}

              {showClearingNumbers && (
                <g transform={`translate(${layout.px}, ${layout.py - 148})`}>
                  <rect
                    x={-42}
                    y={-19}
                    width={84}
                    height={38}
                    rx={6}
                    fill="#FAF5E8"
                    fillOpacity="0.94"
                    stroke="#1F1B18"
                    strokeWidth={2.4}
                  />
                  {rulerInfo.ruler && (
                    <rect
                      x={-40}
                      y={-17}
                      width={12}
                      height={34}
                      rx={3}
                      fill={FACTIONS[rulerInfo.ruler].color}
                    />
                  )}
                  <text
                    x={rulerInfo.ruler ? 5 : 0}
                    y={7}
                    textAnchor="middle"
                    fill="#1F1B18"
                    fontFamily="Georgia, serif"
                    fontSize="22"
                    fontWeight="700"
                  >
                    №{c.id}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Layer 5: Physical Board Movement Arrows */}
        {arrows.map((arr) => {
          const fromL = getClearingVisualLayout(mapId, arr.fromClearingId);
          const toL = getClearingVisualLayout(mapId, arr.toClearingId);
          const mx = (fromL.px + toL.px) / 2;
          const my = (fromL.py + toL.py) / 2;
          const dx = toL.px - fromL.px;
          const dy = toL.py - fromL.py;
          const len = Math.hypot(dx, dy) || 1;
          const nx = (-dy / len) * 95;
          const ny = (dx / len) * 95;
          const cx = mx + nx;
          const cy = my + ny;
          const sx = fromL.px + (dx / len) * 65;
          const sy = fromL.py + (dy / len) * 65;
          const ex = toL.px - (dx / len) * 78;
          const ey = toL.py - (dy / len) * 78;
          const d = `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`;

          return (
            <g key={`${arr.fromClearingId}_${arr.toClearingId}_${arr.faction}`}>
              <path d={d} fill="none" stroke="#FAF5E8" strokeWidth={20} strokeLinecap="round" />
              <path
                d={d}
                fill="none"
                stroke="#BC4424"
                strokeWidth={12}
                strokeLinecap="round"
                markerEnd="url(#move-arrow-tip)"
              />
              <g transform={`translate(${(sx + 2 * cx + ex) / 4}, ${(sy + 2 * cy + ey) / 4})`}>
                <rect
                  x={-48}
                  y={-26}
                  width={96}
                  height={52}
                  rx={8}
                  fill="#FAF5E8"
                  stroke="#1F1B18"
                  strokeWidth={3.5}
                />
                <text
                  y={9}
                  textAnchor="middle"
                  fill="#1F1B18"
                  fontFamily="Georgia, serif"
                  fontSize="27"
                  fontWeight="700"
                >
                  ×{arr.totalCount}
                </text>
              </g>
            </g>
          );
        })}

        {/* Layer 6: Vector Faction VP Markers on the Printed 0..30 Score Track */}
        <g className="board-vp-track-layer">
          {Array.from(playersByScore.entries()).map(([score, factionsAtScore]) => {
            const cellX = VP_TRACK_X_START + (score + 0.5) * VP_TRACK_CELL_W;
            return factionsAtScore.map((f, stackIdx) => (
              <g
                key={`vp_${f}`}
                transform={`translate(${cellX + stackIdx * 10}, ${VP_TRACK_Y - stackIdx * 24})`}
                filter="url(#cardboard-chit)"
              >
                <title>{`${FACTIONS[f].nameRu}: ${score} ПО`}</title>
                <image
                  href={getVpMarkerSrc(f)}
                  x={-34}
                  y={-34}
                  width={68}
                  height={68}
                />
              </g>
            ));
          })}
        </g>

        {/* Layer 7: CS2 / Valorant Tactical Replay Animated Overlay */}
        {replayAnalysis && (
          <ReplayTacticalOverlay analysis={replayAnalysis} animKey={replayAnimKey} />
        )}
      </svg>
    </div>
  );
}
