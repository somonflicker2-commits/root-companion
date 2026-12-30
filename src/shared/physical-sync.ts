import {
  BUILDING_NAMES_RU,
  CORVID_PLOT_NAMES_RU,
  FACTIONS,
  MAP_META,
  RELIC_NAMES_RU,
  SUIT_NAMES_RU,
  TOKEN_NAMES_RU,
} from './constants';
import { getClearingRuler, getFactionWarriorCount } from './board-rules';
import { appendLog } from './state-helpers';
import type { FactionId, GameState, PhysicalDeltaOp } from './types';

export interface VisualMoveArrow {
  fromClearingId: number;
  toClearingId: number;
  faction: FactionId;
  totalCount: number;
  isFerry: boolean;
}

export interface ClearingPhysicalChecklist {
  clearingId: number;
  nameRu: string;
  suitRu: string;
  rulerRu: string;
  expectedPiecesRu: string[];
}

export function computeVisualArrowsForPhysicalMap(ops: PhysicalDeltaOp[]): VisualMoveArrow[] {
  const map = new Map<string, VisualMoveArrow>();
  for (const op of ops) {
    if (op.checked) continue;
    if (
      (op.kind === 'move_warriors' || op.kind === 'move_vagabond' || op.kind === 'move_ferry') &&
      op.fromClearingId &&
      op.toClearingId
    ) {
      const key = `${op.fromClearingId}_${op.toClearingId}_${op.faction}_${op.kind === 'move_ferry'}`;
      const existing = map.get(key);
      if (existing) {
        existing.totalCount += op.count ?? 1;
      } else {
        map.set(key, {
          fromClearingId: op.fromClearingId,
          toClearingId: op.toClearingId,
          faction: op.faction,
          totalCount: op.count ?? 1,
          isFerry: op.kind === 'move_ferry',
        });
      }
    }
  }
  return Array.from(map.values());
}

export function buildPhysicalSetupGuide(state: GameState): string[] {
  const steps: string[] = [];
  const mapInfo = MAP_META[state.board.mapId];
  steps.push(`Положи на стол физическое поле «${mapInfo.nameRu}» (колоду карт и кубики можно убрать в коробку — они полностью в телефонах).`);

  if (mapInfo.randomSuits) {
    const suitList = Object.values(state.board.clearings)
      .sort((a, b) => a.id - b.id)
      .map((c) => `№${c.id} — ${SUIT_NAMES_RU[c.suit]}`)
      .join(', ');
    steps.push(`Разложи маркеры мастей полян строго по схеме в приложении: ${suitList}.`);
  }

  const ruinIds = Object.values(state.board.clearings)
    .filter((c) => c.buildings.some((b) => b.type === 'ruin'))
    .map((c) => `№${c.id}`)
    .join(', ');
  if (ruinIds) {
    steps.push(`Положи жетоны Руин на отмеченные ячейки полян: ${ruinIds}.`);
  }

  if (state.board.ferryClearingId) {
    steps.push(`Поставь деревянный Паром на прибрежную поляну №${state.board.ferryClearingId}.`);
  }
  if (state.board.towerClearingId) {
    steps.push(`Поставь Башню на центральный перевал №${state.board.towerClearingId} и положи 6 жетонов завалов на закрытые тропы.`);
  }

  for (const item of buildPhysicalTableVerification(state)) {
    if (item.expectedPiecesRu.length > 0) {
      steps.push(`Поляна №${item.clearingId} (${item.suitRu}): ${item.expectedPiecesRu.join('; ')}.`);
    }
  }

  for (const vf of ['vagabond', 'vagabond2'] as const) {
    const vag = state.factions[vf];
    if (vag && vag.location.kind === 'forest') {
      const fName = state.board.forests[vag.location.forestId]?.nameRu ?? vag.location.forestId;
      steps.push(`Фишку ${FACTIONS[vf].nameRu} поставь в лес «${fName}».`);
    }
  }

  return steps;
}

export function buildPhysicalTableVerification(state: GameState): ClearingPhysicalChecklist[] {
  return Object.values(state.board.clearings)
    .sort((a, b) => a.id - b.id)
    .map((c) => {
      const pieces: string[] = [];

      for (const seat of state.players) {
        const f = seat.faction;
        if (!f) continue;
        if (f === 'vagabond' || f === 'vagabond2') {
          const vag = state.factions[f];
          if (vag && vag.location.kind === 'clearing' && vag.location.clearingId === c.id) {
            pieces.push(`Фишка ${FACTIONS[f].shortRu}`);
          }
          continue;
        }
        const reg = c.warriors[f] ?? 0;
        if (reg > 0) {
          pieces.push(`${reg} воин. ${FACTIONS[f].shortRu}`);
        }
        if (f === 'hundreds' && c.warlord) {
          pieces.push('Полководец Крыс');
        }
      }

      const bCounts = new Map<string, number>();
      for (const b of c.buildings) {
        const lbl = BUILDING_NAMES_RU[b.type];
        bCounts.set(lbl, (bCounts.get(lbl) ?? 0) + 1);
      }
      for (const [lbl, cnt] of bCounts.entries()) {
        pieces.push(cnt > 1 ? `${lbl} ×${cnt}` : lbl);
      }

      const tCounts = new Map<string, number>();
      for (const t of c.tokens) {
        const lbl = TOKEN_NAMES_RU[t.type];
        tCounts.set(lbl, (tCounts.get(lbl) ?? 0) + 1);
      }
      for (const [lbl, cnt] of tCounts.entries()) {
        pieces.push(cnt > 1 ? `${lbl} ×${cnt}` : lbl);
      }

      for (const pl of c.plots) {
        pieces.push(
          pl.revealed && pl.plotType !== 'hidden'
            ? `Открытый заговор (${CORVID_PLOT_NAMES_RU[pl.plotType]})`
            : 'Закрытый жетон заговора Ворон',
        );
      }

      for (const rel of c.relics) {
        pieces.push(
          rel.revealed
            ? `Реликвия (${RELIC_NAMES_RU[rel.relicType]} · ${rel.value})`
            : 'Закрытая реликвия Барсуков',
        );
      }

      if (state.board.ferryClearingId === c.id) {
        pieces.push('Паром');
      }
      if (state.board.towerClearingId === c.id) {
        pieces.push('Башня перевала');
      }

      const ruler = getClearingRuler(state, c.id).ruler;
      return {
        clearingId: c.id,
        nameRu: c.nameRu,
        suitRu: SUIT_NAMES_RU[c.suit],
        rulerRu: ruler ? FACTIONS[ruler].shortRu : 'Никто',
        expectedPiecesRu: pieces,
      };
    });
}

export interface HostBoardCorrectionPayload {
  clearingId: number;
  faction: FactionId;
  warriorDelta?: number;
  scoreDelta?: number;
}

export function applyHostCorrection(
  state: GameState,
  payload: HostBoardCorrectionPayload,
): boolean {
  const c = state.board.clearings[payload.clearingId];
  if (payload.warriorDelta && c && payload.faction !== 'vagabond' && payload.faction !== 'vagabond2') {
    const current = getFactionWarriorCount(c, payload.faction) - (payload.faction === 'hundreds' && c.warlord ? 1 : 0);
    const next = Math.max(0, current + payload.warriorDelta);
    const actualDelta = next - current;
    if (actualDelta !== 0) {
      if (next === 0) delete c.warriors[payload.faction];
      else c.warriors[payload.faction] = next;
      const fState = state.factions[payload.faction];
      if (fState && 'warriorSupply' in fState) {
        fState.warriorSupply = Math.max(0, fState.warriorSupply - actualDelta);
      }
      appendLog(
        state,
        payload.faction,
        `Коррекция поля хостом: поляна №${c.id}, воины ${FACTIONS[payload.faction].shortRu} (${actualDelta > 0 ? `+${actualDelta}` : actualDelta}).`,
      );
    }
  }

  if (payload.scoreDelta) {
    const seat = state.players.find((p) => p.faction === payload.faction);
    if (seat) {
      seat.score = Math.max(0, seat.score + payload.scoreDelta);
      appendLog(
        state,
        payload.faction,
        `Коррекция счёта хостом: ${FACTIONS[payload.faction].shortRu} → ${seat.score} ПО.`,
      );
    }
  }
  return true;
}
