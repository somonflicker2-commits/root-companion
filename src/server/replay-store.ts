import fs from 'node:fs';
import path from 'node:path';
import { MAP_META } from '../shared/constants';
import {
  createInitialRoomState,
  executePlayerCommand,
  getActionsForPlayer,
} from '../shared/engine';
import {
  type MatchReplay,
  type ReplayFrame,
  type ReplaySummary,
  analyzeReplayTransition,
  buildReplaySummary,
  redactReplayForActiveMatch,
} from '../shared/replay';
import { initializeMatchFromLobby } from '../shared/setup-engine';
import type { FactionId, GameCommand, GameState } from '../shared/types';

export class ReplayStore {
  private readonly dir: string;
  private readonly activeReplayIdByRoom = new Map<string, string>();
  private readonly cache = new Map<string, MatchReplay>();

  constructor(dir = path.resolve(process.cwd(), 'data', 'replays')) {
    this.dir = dir;
    fs.mkdirSync(this.dir, { recursive: true });
    this.loadFromDisk();
    const existingDemo = this.cache.get('demo_autumn_clash');
    if (!existingDemo || existingDemo.summary.totalBattles < 1) {
      this.seedShowcaseReplay();
    }
  }

  private loadFromDisk(): void {
    const files = fs.readdirSync(this.dir).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(this.dir, file), 'utf8');
        const parsed = JSON.parse(raw) as MatchReplay;
        if (parsed?.summary?.replayId && Array.isArray(parsed.frames) && parsed.frames.length > 0) {
          this.cache.set(parsed.summary.replayId, parsed);
          if (parsed.summary.status === 'playing') {
            this.activeReplayIdByRoom.set(parsed.summary.roomCode, parsed.summary.replayId);
          }
        }
      } catch (err) {
        console.warn(`Skipping invalid replay file ${file}:`, err);
      }
    }
  }

  private saveToDisk(replay: MatchReplay): void {
    try {
      const target = path.join(this.dir, `${replay.summary.replayId}.json`);
      fs.writeFileSync(target, JSON.stringify(replay), 'utf8');
    } catch (err) {
      console.error(`Failed to persist replay ${replay.summary.replayId}:`, err);
    }
  }

  public recordMatchStart(state: GameState, customTitleRu?: string, isShowcase = false): string {
    const now = Date.now();
    const replayId = isShowcase ? 'demo_autumn_clash' : `${state.roomCode}_${now}`;
    const initialFrame: ReplayFrame = {
      index: 0,
      timestamp: now,
      round: Math.max(1, state.round),
      turn: Math.max(1, state.turn),
      phase: state.phase,
      actorFaction: state.activeFaction,
      actorName: 'Старт партии',
      labelRu: 'Стартовая расстановка сил на поле',
      command: null,
      highlight: 'start',
      state: structuredClone(state),
    };
    const titleRu =
      customTitleRu ??
      `${MAP_META[state.board.mapId].nameRu} · Стол ${state.roomCode}`;
    const frames = [initialFrame];
    const summary = buildReplaySummary(replayId, titleRu, frames, now, now, isShowcase);
    const replay: MatchReplay = { summary, frames };

    this.cache.set(replayId, replay);
    if (!isShowcase) {
      this.activeReplayIdByRoom.set(state.roomCode, replayId);
    }
    this.saveToDisk(replay);
    return replayId;
  }

  public recordMatchStep(
    state: GameState,
    actorFaction: FactionId | null,
    actorName: string,
    command: GameCommand | null,
    labelRu: string,
    explicitReplayId?: string,
  ): void {
    const replayId = explicitReplayId ?? this.activeReplayIdByRoom.get(state.roomCode);
    if (!replayId) {
      const createdId = this.recordMatchStart(state);
      this.recordMatchStep(state, actorFaction, actorName, command, labelRu, createdId);
      return;
    }
    const replay = this.cache.get(replayId);
    if (!replay) return;

    const prevState = replay.frames[replay.frames.length - 1]?.state ?? null;
    const analysis = analyzeReplayTransition(prevState, state, command);
    const now = Date.now();

    const frame: ReplayFrame = {
      index: replay.frames.length,
      timestamp: now,
      round: Math.max(1, state.round),
      turn: Math.max(1, state.turn),
      phase: state.phase,
      actorFaction,
      actorName,
      labelRu,
      command: command ? structuredClone(command) : null,
      highlight: analysis.highlight,
      state: structuredClone(state),
    };

    replay.frames.push(frame);
    replay.summary = buildReplaySummary(
      replayId,
      replay.summary.titleRu,
      replay.frames,
      replay.summary.startedAt,
      now,
      Boolean(replay.summary.isShowcase),
    );
    this.saveToDisk(replay);
  }

  public popUndoneStep(roomCode: string): void {
    const replayId = this.activeReplayIdByRoom.get(roomCode);
    if (!replayId) return;
    const replay = this.cache.get(replayId);
    if (!replay || replay.frames.length <= 1) return;
    replay.frames.pop();
    replay.summary = buildReplaySummary(
      replayId,
      replay.summary.titleRu,
      replay.frames,
      replay.summary.startedAt,
      Date.now(),
      Boolean(replay.summary.isShowcase),
    );
    this.saveToDisk(replay);
  }

  public listReplays(): ReplaySummary[] {
    return Array.from(this.cache.values())
      .map((r) => r.summary)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  public getReplayForViewer(
    replayId: string,
  ): { replay: MatchReplay; canXRayHands: boolean } | null {
    const found = this.cache.get(replayId);
    if (!found) return null;
    const canXRayHands = found.summary.status === 'finished' || Boolean(found.summary.isShowcase);
    if (canXRayHands) {
      return { replay: found, canXRayHands: true };
    }
    return {
      replay: redactReplayForActiveMatch(found),
      canXRayHands: false,
    };
  }

  private seedShowcaseReplay(): void {
    const st = createInitialRoomState('DEMO', 'p_cats', 'Алина');
    st.players.push({
      ...structuredClone(st.players[0]!),
      seatIndex: 1,
      playerId: 'p_eyrie',
      name: 'Максим',
      isHost: false,
      faction: 'eyrie',
    });
    st.players.push({
      ...structuredClone(st.players[0]!),
      seatIndex: 2,
      playerId: 'p_alliance',
      name: 'Тимур',
      isHost: false,
      faction: 'alliance',
    });

    initializeMatchFromLobby(st);
    const replayId = this.recordMatchStart(
      st,
      'Показательная партия · Столкновение в Осеннем лесу',
      true,
    );

    const hasEnemyOnClearing = (actor: FactionId | null, clearingId?: number): boolean => {
      if (!actor || !clearingId) return false;
      const cl = st.board.clearings[clearingId];
      if (!cl) return false;
      return Object.entries(cl.warriors).some(([f, n]) => f !== actor && (n ?? 0) > 0) ||
        cl.buildings.some((b) => b.faction !== 'neutral' && b.faction !== actor) ||
        cl.tokens.some((t) => t.faction !== 'neutral' && t.faction !== actor);
    };

    const priorityPredicates: Array<(a: ReturnType<typeof getActionsForPlayer>[number]) => boolean> = [
      (a) => a.command.type === 'BATTLE_ROLL',
      (a) => a.command.type === 'BATTLE_AMBUSH_DECISION' && a.command.flag === false,
      (a) => a.command.type.includes('BATTLE'),
      (a) => a.command.type === 'EYRIE_ADD_DECREE' && a.command.decreeColumn === 'battle',
      (a) => a.command.type === 'EYRIE_ADD_DECREE' && a.command.decreeColumn === 'move',
      (a) =>
        (a.command.type.includes('MOVE') || a.command.type.includes('MARCH')) &&
        hasEnemyOnClearing(st.activeFaction, a.toClearingId),
      (a) => a.command.type === 'ALLIANCE_REVOLT' || a.command.type === 'ALLIANCE_SPREAD_SYMPATHY',
      (a) => a.command.type === 'CATS_BUILD',
      (a) => a.command.type === 'CRAFT_CARD',
      (a) => a.command.type.includes('MOVE') || a.command.type.includes('MARCH'),
      (a) => a.command.type.includes('RECRUIT'),
      () => true,
    ];

    for (let step = 0; step < 52; step += 1) {
      if (st.status === 'finished') break;
      let chosenSeat = st.players[0]!;
      let chosenAct: ReturnType<typeof getActionsForPlayer>[number] | undefined;

      for (const seat of st.players) {
        const legal = getActionsForPlayer(st, seat.playerId).filter((a) => a.legal);
        if (legal.length === 0) continue;
        chosenSeat = seat;
        for (const pred of priorityPredicates) {
          const match = legal.find(pred);
          if (match) {
            chosenAct = match;
            break;
          }
        }
        if (chosenAct) break;
      }

      if (!chosenAct) break;
      const res = executePlayerCommand(st, chosenSeat.playerId, chosenAct.command);
      if (!res.ok) break;
      this.recordMatchStep(
        st,
        chosenSeat.faction,
        chosenSeat.name,
        chosenAct.command,
        chosenAct.label,
        replayId,
      );
    }

    const demo = this.cache.get(replayId);
    if (demo) {
      demo.summary.status = 'finished';
      this.saveToDisk(demo);
    }
  }
}
