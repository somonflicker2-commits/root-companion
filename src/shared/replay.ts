import { BUILDING_NAMES_RU, FACTIONS, TOKEN_NAMES_RU } from './constants';
import { getClearingVisualLayout, getForestVisualPosition } from './maps';
import { redactGameStateForViewer } from './redactor';
import type {
  FactionId,
  GameCommand,
  GameState,
  MapId,
  TurnPhase,
  VagabondRoleId,
} from './types';

export type ReplayHighlightKind =
  | 'start'
  | 'battle'
  | 'move'
  | 'build'
  | 'craft'
  | 'score'
  | 'plot'
  | 'phase'
  | 'victory';

export interface ReplayMovementAnim {
  id: string;
  faction: FactionId;
  role?: VagabondRoleId;
  count: number;
  fromPos: [number, number];
  toPos: [number, number];
  fromLabelRu: string;
  toLabelRu: string;
}

export interface ReplayCasualtySummary {
  faction: FactionId;
  warriorsLost: number;
  structuresLost: number;
}

export interface ReplayCombatOverlay {
  clearingId: number;
  pos: [number, number];
  attacker: FactionId;
  defender: FactionId;
  rolledDice: [number, number] | null;
  ambushNoteRu: string | null;
  casualties: ReplayCasualtySummary[];
}

export interface ReplayPlacementCallout {
  id: string;
  clearingId: number;
  pos: [number, number];
  faction: FactionId | 'neutral';
  textRu: string;
}

export interface ReplayScoreCallout {
  faction: FactionId;
  delta: number;
  newScore: number;
}

export interface ReplayStepAnalysis {
  highlight: ReplayHighlightKind;
  movements: ReplayMovementAnim[];
  combat: ReplayCombatOverlay | null;
  placements: ReplayPlacementCallout[];
  scoreChanges: ReplayScoreCallout[];
  focusClearingId: number | null;
}

export interface ReplayFrame {
  index: number;
  timestamp: number;
  round: number;
  turn: number;
  phase: TurnPhase;
  actorFaction: FactionId | null;
  actorName: string;
  labelRu: string;
  command: GameCommand | null;
  highlight: ReplayHighlightKind;
  state: GameState;
}

export interface ReplayPlayerSummary {
  name: string;
  faction: FactionId | null;
  role?: VagabondRoleId;
  finalScore: number;
  isWinner: boolean;
}

export interface ReplaySummary {
  replayId: string;
  titleRu: string;
  roomCode: string;
  mapId: MapId;
  status: 'playing' | 'finished';
  isShowcase?: boolean;
  startedAt: number;
  updatedAt: number;
  totalFrames: number;
  totalRounds: number;
  totalBattles: number;
  players: ReplayPlayerSummary[];
  victoryReasonRu: string | null;
}

export interface MatchReplay {
  summary: ReplaySummary;
  frames: ReplayFrame[];
}

function getLocationCoords(
  mapId: MapId,
  loc: { kind: 'clearing'; clearingId: number } | { kind: 'forest'; forestId: string },
): { pos: [number, number]; labelRu: string } {
  if (loc.kind === 'clearing') {
    const l = getClearingVisualLayout(mapId, loc.clearingId);
    return { pos: [l.px, l.py], labelRu: `№${loc.clearingId}` };
  }
  const pos = getForestVisualPosition(mapId, loc.forestId);
  return { pos, labelRu: 'Лес' };
}

function detectWarriorMovements(
  before: GameState,
  after: GameState,
  command: GameCommand | null,
): ReplayMovementAnim[] {
  const mapId = after.board.mapId;
  const moves: ReplayMovementAnim[] = [];

  // 1. Vagabond pawn movements (clearing <-> clearing or clearing <-> forest)
  for (const vf of ['vagabond', 'vagabond2'] as const) {
    const vb = before.factions[vf];
    const va = after.factions[vf];
    if (!vb || !va) continue;
    const sameLoc =
      vb.location.kind === va.location.kind &&
      (vb.location.kind === 'clearing' && va.location.kind === 'clearing'
        ? vb.location.clearingId === va.location.clearingId
        : vb.location.kind === 'forest' && va.location.kind === 'forest'
          ? vb.location.forestId === va.location.forestId
          : false);
    if (!sameLoc) {
      const fromC = getLocationCoords(mapId, vb.location);
      const toC = getLocationCoords(mapId, va.location);
      moves.push({
        id: `vag_move_${vf}`,
        faction: vf,
        role: va.role,
        count: 1,
        fromPos: fromC.pos,
        toPos: toC.pos,
        fromLabelRu: fromC.labelRu,
        toLabelRu: toC.labelRu,
      });
    }
  }

  // 2. Explicit command from -> to clearing movement
  if (command?.clearingId && command?.toClearingId && command.clearingId !== command.toClearingId) {
    const fromId = command.clearingId;
    const toId = command.toClearingId;
    const actor = command.faction ?? before.activeFaction;
    if (actor && actor !== 'vagabond' && actor !== 'vagabond2') {
      const beforeFrom = before.board.clearings[fromId]?.warriors[actor] ?? 0;
      const afterFrom = after.board.clearings[fromId]?.warriors[actor] ?? 0;
      const afterTo = after.board.clearings[toId]?.warriors[actor] ?? 0;
      const beforeTo = before.board.clearings[toId]?.warriors[actor] ?? 0;
      const movedCount = Math.max(1, beforeFrom - afterFrom, afterTo - beforeTo, command.count ?? 1);
      const fl = getClearingVisualLayout(mapId, fromId);
      const tl = getClearingVisualLayout(mapId, toId);
      moves.push({
        id: `move_${actor}_${fromId}_${toId}`,
        faction: actor,
        count: movedCount,
        fromPos: [fl.px, fl.py],
        toPos: [tl.px, tl.py],
        fromLabelRu: `№${fromId}`,
        toLabelRu: `№${toId}`,
      });
      return moves;
    }
  }

  // 3. Fallback board-wide warrior delta matching (e.g. False Orders / Burrow / Ferry)
  for (const seat of after.players) {
    const f = seat.faction;
    if (!f || f === 'vagabond' || f === 'vagabond2') continue;
    const losses: Array<{ id: number; amt: number }> = [];
    const gains: Array<{ id: number; amt: number }> = [];
    for (const c of Object.values(after.board.clearings)) {
      const bw = before.board.clearings[c.id]?.warriors[f] ?? 0;
      const aw = c.warriors[f] ?? 0;
      if (aw < bw) losses.push({ id: c.id, amt: bw - aw });
      if (aw > bw) gains.push({ id: c.id, amt: aw - bw });
    }
    if (losses.length === 1 && gains.length === 1 && losses[0]!.amt === gains[0]!.amt) {
      const fl = getClearingVisualLayout(mapId, losses[0]!.id);
      const tl = getClearingVisualLayout(mapId, gains[0]!.id);
      moves.push({
        id: `delta_move_${f}_${losses[0]!.id}_${gains[0]!.id}`,
        faction: f,
        count: gains[0]!.amt,
        fromPos: [fl.px, fl.py],
        toPos: [tl.px, tl.py],
        fromLabelRu: `№${losses[0]!.id}`,
        toLabelRu: `№${gains[0]!.id}`,
      });
    }
  }

  return moves;
}

function detectCombatOverlay(
  before: GameState,
  after: GameState,
  command: GameCommand | null,
): ReplayCombatOverlay | null {
  const b = after.battle ?? before.battle;
  const isBattleCmd = Boolean(command?.type.includes('BATTLE'));
  if (!b && !isBattleCmd) return null;

  const clearingId = b?.clearingId ?? command?.clearingId ?? 1;
  const attacker = b?.attacker ?? before.activeFaction ?? 'cats';
  const defender = b?.defender ?? command?.targetFaction ?? 'eyrie';
  const layout = getClearingVisualLayout(after.board.mapId, clearingId);

  const bc = before.board.clearings[clearingId];
  const ac = after.board.clearings[clearingId];
  const casualties: ReplayCasualtySummary[] = [];

  if (bc && ac) {
    for (const f of [attacker, defender]) {
      const wBefore = bc.warriors[f] ?? 0;
      const wAfter = ac.warriors[f] ?? 0;
      const bBefore =
        bc.buildings.filter((x) => x.faction === f).length +
        bc.tokens.filter((x) => x.faction === f).length +
        (f === 'corvids' ? bc.plots.length : 0);
      const bAfter =
        ac.buildings.filter((x) => x.faction === f).length +
        ac.tokens.filter((x) => x.faction === f).length +
        (f === 'corvids' ? ac.plots.length : 0);
      const wLost = Math.max(0, wBefore - wAfter);
      const sLost = Math.max(0, bBefore - bAfter);
      if (wLost > 0 || sLost > 0) {
        casualties.push({ faction: f, warriorsLost: wLost, structuresLost: sLost });
      }
    }
  }

  const beforeLogIds = new Set(before.log.map((l) => l.id));
  const newLogs = after.log.filter((l) => !beforeLogIds.has(l.id));
  let parsedDice: [number, number] | null =
    after.battle?.rolledDice ?? before.battle?.rolledDice ?? null;
  let ambushNoteRu: string | null = null;

  for (const entry of newLogs) {
    if (!parsedDice) {
      const m = /Кубики боя:\s*([0-3])\s*и\s*([0-3])/.exec(entry.textRu);
      if (m) {
        parsedDice = [Number(m[1]), Number(m[2])];
      }
    }
    if (!ambushNoteRu && entry.textRu.toLowerCase().includes('засад')) {
      ambushNoteRu = entry.textRu;
    }
  }

  return {
    clearingId,
    pos: [layout.px, layout.py],
    attacker,
    defender,
    rolledDice: parsedDice,
    ambushNoteRu,
    casualties,
  };
}

export function analyzeReplayTransition(
  before: GameState | null,
  after: GameState,
  command: GameCommand | null,
): ReplayStepAnalysis {
  if (!before) {
    return {
      highlight: 'start',
      movements: [],
      combat: null,
      placements: [],
      scoreChanges: [],
      focusClearingId: null,
    };
  }

  const mapId = after.board.mapId;
  const movements = detectWarriorMovements(before, after, command);
  const combat = detectCombatOverlay(before, after, command);

  const placements: ReplayPlacementCallout[] = [];
  for (const ac of Object.values(after.board.clearings)) {
    const bc = before.board.clearings[ac.id];
    if (!bc) continue;
    const layout = getClearingVisualLayout(mapId, ac.id);

    if (ac.buildings.length > bc.buildings.length) {
      const added = ac.buildings[ac.buildings.length - 1]!;
      placements.push({
        id: `b_${ac.id}_${added.id}`,
        clearingId: ac.id,
        pos: [layout.px, layout.py],
        faction: added.faction,
        textRu: `+${BUILDING_NAMES_RU[added.type]}`,
      });
    }
    if (ac.tokens.length > bc.tokens.length) {
      const added = ac.tokens[ac.tokens.length - 1]!;
      placements.push({
        id: `t_${ac.id}_${added.id}`,
        clearingId: ac.id,
        pos: [layout.px, layout.py],
        faction: added.faction,
        textRu: `+${TOKEN_NAMES_RU[added.type]}`,
      });
    }
    if (ac.plots.length > bc.plots.length) {
      placements.push({
        id: `pl_${ac.id}_${ac.plots.length}`,
        clearingId: ac.id,
        pos: [layout.px, layout.py],
        faction: 'corvids',
        textRu: '+Заговор Ворон',
      });
    }
    if (!combat && movements.length === 0) {
      for (const seat of after.players) {
        const f = seat.faction;
        if (!f) continue;
        const diff = (ac.warriors[f] ?? 0) - (bc.warriors[f] ?? 0);
        if (diff > 0) {
          placements.push({
            id: `w_${ac.id}_${f}`,
            clearingId: ac.id,
            pos: [layout.px, layout.py],
            faction: f,
            textRu: `+${diff} ${FACTIONS[f].shortRu}`,
          });
        }
      }
    }
  }

  const scoreChanges: ReplayScoreCallout[] = [];
  for (const ap of after.players) {
    if (!ap.faction) continue;
    const bp = before.players.find((p) => p.playerId === ap.playerId);
    const delta = ap.score - (bp?.score ?? 0);
    if (delta !== 0) {
      scoreChanges.push({ faction: ap.faction, delta, newScore: ap.score });
    }
  }

  let highlight: ReplayHighlightKind = 'phase';
  if (after.status === 'finished') highlight = 'victory';
  else if (combat) highlight = 'battle';
  else if (command?.type === 'CRAFT_CARD') highlight = 'craft';
  else if (command?.type.includes('PLOT') || command?.type.includes('FLIP')) highlight = 'plot';
  else if (placements.some((p) => !p.id.startsWith('w_'))) highlight = 'build';
  else if (movements.length > 0) highlight = 'move';
  else if (scoreChanges.some((s) => s.delta > 0)) highlight = 'score';

  const focusClearingId =
    combat?.clearingId ??
    command?.toClearingId ??
    command?.clearingId ??
    placements[0]?.clearingId ??
    null;

  return {
    highlight,
    movements,
    combat,
    placements,
    scoreChanges,
    focusClearingId,
  };
}

export function buildReplaySummary(
  replayId: string,
  titleRu: string,
  frames: ReplayFrame[],
  startedAt: number,
  updatedAt: number,
  isShowcase = false,
): ReplaySummary {
  const latest = frames[frames.length - 1]!.state;
  const totalBattles = frames.filter((f) => f.highlight === 'battle').length;

  const players: ReplayPlayerSummary[] = latest.players.map((p) => {
    const f = p.faction;
    const role =
      f === 'vagabond' || f === 'vagabond2' ? latest.factions[f]?.role : undefined;
    return {
      name: p.name,
      faction: f,
      role,
      finalScore: p.score,
      isWinner: Boolean(f && latest.winnerFactions.includes(f)),
    };
  });

  return {
    replayId,
    titleRu,
    roomCode: latest.roomCode,
    mapId: latest.board.mapId,
    status: latest.status === 'finished' ? 'finished' : 'playing',
    isShowcase,
    startedAt,
    updatedAt,
    totalFrames: frames.length,
    totalRounds: Math.max(1, latest.round),
    totalBattles,
    players,
    victoryReasonRu: latest.victoryReasonRu,
  };
}

export function redactReplayForActiveMatch(replay: MatchReplay): MatchReplay {
  return {
    summary: replay.summary,
    frames: replay.frames.map((fr) => ({
      ...fr,
      state: redactGameStateForViewer(fr.state, 'table_tv'),
    })),
  };
}
