import fs from 'node:fs';
import path from 'node:path';
import type { WebSocket } from 'ws';
import { FACTIONS, FACTION_ORDER } from '../shared/constants';
import {
  createInitialRoomState,
  executePlayerCommand,
  getActionsForPlayer,
  initializeMatchFromLobby,
} from '../shared/engine';
import { applyHostCorrection } from '../shared/physical-sync';
import type { ClientMessage, LanServerInfo, ServerMessage, UndoStatus } from '../shared/protocol';
import { redactGameStateForViewer } from '../shared/redactor';
import { randomInt } from '../shared/rng';
import type { FactionId, GameState } from '../shared/types';
import { buildLanUrls, generateRoomQrSvg } from './network';
import { ReplayStore } from './replay-store';

interface UndoSnapshot {
  state: GameState;
  actorPlayerId: string;
  labelRu: string;
  crossedRandomBoundary: boolean;
}

interface ConnectedClient {
  ws: WebSocket;
  playerId: string | 'table_tv';
  roomCode: string;
}

interface RoomRecord {
  code: string;
  state: GameState;
  undoStack: UndoSnapshot[];
  pendingUndoRequesterId: string | null;
  qrSvg: string;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class RoomManager {
  private readonly rooms = new Map<string, RoomRecord>();
  private readonly clients = new Set<ConnectedClient>();
  private readonly port: number;
  private readonly dataDir: string;
  public readonly replayStore: ReplayStore;

  constructor(
    port: number,
    dataDir = path.resolve(process.cwd(), 'data', 'rooms'),
    replayStore?: ReplayStore,
  ) {
    this.port = port;
    this.dataDir = dataDir;
    this.replayStore =
      replayStore ?? new ReplayStore(path.resolve(path.dirname(dataDir), 'replays'));
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.loadSavedRooms();
  }

  private loadSavedRooms(): void {
    const files = fs.readdirSync(this.dataDir).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(this.dataDir, file), 'utf8');
        const state = JSON.parse(raw) as GameState;
        if (state.roomCode) {
          for (const p of state.players) p.connected = false;
          this.rooms.set(state.roomCode, {
            code: state.roomCode,
            state,
            undoStack: [],
            pendingUndoRequesterId: null,
            qrSvg: '',
          });
        }
      } catch (err) {
        console.warn(`Skipping invalid room save ${file}:`, err);
      }
    }
  }

  private persistRoom(room: RoomRecord): void {
    try {
      const target = path.join(this.dataDir, `${room.code}.json`);
      fs.writeFileSync(target, JSON.stringify(room.state), 'utf8');
    } catch (err) {
      console.error(`Failed to persist room ${room.code}:`, err);
    }
  }

  private allocateRoomCode(): string {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      let code = '';
      for (let i = 0; i < 4; i += 1) {
        code += CODE_CHARS[randomInt(CODE_CHARS.length)]!;
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).slice(-3).toUpperCase()}`;
  }

  private async ensureRoomQr(room: RoomRecord): Promise<void> {
    if (room.qrSvg) return;
    const primaryUrl = buildLanUrls(this.port, room.code)[0]!;
    room.qrSvg = await generateRoomQrSvg(primaryUrl);
  }

  public getActiveRoomCodes(): string[] {
    return Array.from(this.rooms.keys());
  }

  public handleDisconnect(ws: WebSocket): void {
    for (const client of this.clients) {
      if (client.ws === ws) {
        this.clients.delete(client);
        const room = this.rooms.get(client.roomCode);
        if (room && client.playerId !== 'table_tv') {
          const stillConnected = Array.from(this.clients).some(
            (c) => c.roomCode === client.roomCode && c.playerId === client.playerId,
          );
          if (!stillConnected) {
            const seat = room.state.players.find((p) => p.playerId === client.playerId);
            if (seat) {
              seat.connected = false;
              this.broadcastRoom(room);
            }
          }
        }
        break;
      }
    }
  }

  public async handleMessage(ws: WebSocket, msg: ClientMessage): Promise<void> {
    if (msg.type === 'CREATE_ROOM') {
      const name = msg.playerName.trim().slice(0, 24) || 'Хост';
      const playerId = msg.playerToken.trim() || `p_${Date.now()}`;
      const code = this.allocateRoomCode();
      const state = createInitialRoomState(code, playerId, name);
      const room: RoomRecord = {
        code,
        state,
        undoStack: [],
        pendingUndoRequesterId: null,
        qrSvg: '',
      };
      await this.ensureRoomQr(room);
      this.rooms.set(code, room);
      this.bindClient(ws, playerId, code);
      this.persistRoom(room);
      this.broadcastRoom(room);
      return;
    }

    if (msg.type === 'JOIN_ROOM') {
      const code = msg.roomCode.trim().toUpperCase();
      const room = this.rooms.get(code);
      if (!room) {
        this.sendError(ws, `Комната «${code}» не найдена. Проверь 4-значный код на экране хоста.`);
        return;
      }
      await this.ensureRoomQr(room);

      if (msg.asTableTv) {
        this.bindClient(ws, 'table_tv', code);
        this.broadcastRoom(room);
        return;
      }

      const playerId = msg.playerToken.trim();
      const name = msg.playerName.trim().slice(0, 24) || 'Игрок';
      const existing = room.state.players.find((p) => p.playerId === playerId);
      if (existing) {
        existing.connected = true;
        if (name) existing.name = name;
        this.bindClient(ws, playerId, code);
        this.broadcastRoom(room);
        return;
      }

      if (room.state.status !== 'lobby') {
        const offlineSeat = room.state.players.find(
          (p) => !p.connected && p.name.toLowerCase() === name.toLowerCase(),
        );
        if (offlineSeat) {
          offlineSeat.playerId = playerId;
          offlineSeat.connected = true;
          this.bindClient(ws, playerId, code);
          this.persistRoom(room);
          this.broadcastRoom(room);
          return;
        }
        this.sendError(ws, 'Партия в этой комнате уже идёт. Можно открыть её в режиме «Экран стола / ТВ».');
        return;
      }

      if (room.state.players.length >= 6) {
        this.sendError(ws, 'В комнате уже максимум игроков (6 из 6).');
        return;
      }

      const takenFactions = new Set(room.state.players.map((p) => p.faction).filter(Boolean));
      const freeFaction: FactionId | null =
        FACTION_ORDER.find((f) => !takenFactions.has(f)) ?? null;

      room.state.players.push({
        seatIndex: room.state.players.length,
        playerId,
        name,
        connected: true,
        isHost: false,
        faction: freeFaction,
        score: 0,
        dominanceSuit: null,
        coalitionWith: null,
        hand: [],
        craftedCards: [],
        usedPersistentIdsThisTurn: [],
        craftedItems: [],
        riverfolkServices: {
          purchasedThisTurn: 0,
          riverboatsActive: false,
          mercenariesActive: false,
          buyingFinished: false,
        },
      });

      this.bindClient(ws, playerId, code);
      this.persistRoom(room);
      this.broadcastRoom(room);
      return;
    }

    const client = Array.from(this.clients).find((c) => c.ws === ws);
    if (!client || client.playerId === 'table_tv') {
      this.sendError(ws, 'Сначала войдите в комнату как игрок.');
      return;
    }
    const room = this.rooms.get(client.roomCode);
    if (!room) return;
    const seat = room.state.players.find((p) => p.playerId === client.playerId);
    if (!seat) return;

    if (msg.type === 'UPDATE_LOBBY_OPTIONS') {
      if (!seat.isHost || room.state.status !== 'lobby') return;
      room.state.options = {
        ...room.state.options,
        ...msg.options,
        enabledExpansions: {
          ...room.state.options.enabledExpansions,
          ...(msg.options.enabledExpansions ?? {}),
        },
      };
      this.persistRoom(room);
      this.broadcastRoom(room);
      return;
    }

    if (msg.type === 'SELECT_LOBBY_FACTION') {
      if (room.state.status !== 'lobby') return;
      if (
        msg.faction &&
        room.state.players.some((p) => p.playerId !== seat.playerId && p.faction === msg.faction)
      ) {
        this.sendError(ws, `Фракция «${FACTIONS[msg.faction].nameRu}» уже занята другим игроком.`);
        return;
      }
      seat.faction = msg.faction;
      this.persistRoom(room);
      this.broadcastRoom(room);
      return;
    }

    if (msg.type === 'KICK_PLAYER') {
      if (!seat.isHost || room.state.status !== 'lobby') return;
      if (msg.seatIndex <= 0 || msg.seatIndex >= room.state.players.length) return;
      room.state.players.splice(msg.seatIndex, 1);
      room.state.players.forEach((p, idx) => {
        p.seatIndex = idx;
      });
      this.persistRoom(room);
      this.broadcastRoom(room);
      return;
    }

    if (msg.type === 'START_MATCH') {
      if (!seat.isHost || room.state.status !== 'lobby') return;
      if (room.state.players.length < 2) {
        this.sendError(ws, 'Для сетевой партии нужно минимум 2 подключённых игрока.');
        return;
      }
      if (
        room.state.options.setupMode === 'standard' &&
        room.state.players.some((p) => !p.faction)
      ) {
        this.sendError(ws, 'При обычной подготовке каждый игрок в лобби должен выбрать фракцию.');
        return;
      }
      initializeMatchFromLobby(room.state);
      room.undoStack = [];
      room.pendingUndoRequesterId = null;
      this.replayStore.recordMatchStart(room.state);
      this.persistRoom(room);
      this.broadcastRoom(room);
      return;
    }

    if (msg.type === 'GAME_COMMAND') {
      const beforeSnapshot = structuredClone(room.state);
      const res = executePlayerCommand(room.state, seat.playerId, msg.command);
      if (!res.ok) {
        this.sendError(ws, res.errorRu ?? 'Действие отклонено правилами.');
        return;
      }

      if (
        msg.command.type !== 'TOGGLE_PHYSICAL_OP_CHECK' &&
        msg.command.type !== 'DISMISS_PHYSICAL_SETUP_GUIDE'
      ) {
        room.undoStack.push({
          state: beforeSnapshot,
          actorPlayerId: seat.playerId,
          labelRu: msg.labelRu ?? msg.command.type,
          crossedRandomBoundary: res.isRandomOrSecret,
        });
        if (room.undoStack.length > 16) room.undoStack.shift();
        room.pendingUndoRequesterId = null;
        this.replayStore.recordMatchStep(
          room.state,
          seat.faction,
          seat.name,
          msg.command,
          msg.labelRu ?? msg.command.type,
        );
      }

      this.persistRoom(room);
      this.broadcastRoom(room);
      return;
    }

    if (msg.type === 'UNDO_ACTION') {
      const last = room.undoStack.at(-1);
      if (!last) return;

      if (!last.crossedRandomBoundary && (last.actorPlayerId === seat.playerId || seat.isHost)) {
        const snap = room.undoStack.pop()!;
        room.state = snap.state;
        room.pendingUndoRequesterId = null;
        this.replayStore.popUndoneStep(room.code);
        this.persistRoom(room);
        this.broadcastRoom(room);
        return;
      }

      if (seat.isHost) {
        const snap = room.undoStack.pop()!;
        room.state = snap.state;
        room.pendingUndoRequesterId = null;
        this.replayStore.popUndoneStep(room.code);
        this.persistRoom(room);
        this.broadcastRoom(room);
        return;
      }

      room.pendingUndoRequesterId = seat.playerId;
      this.broadcastRoom(room);
      return;
    }

    if (msg.type === 'RESPOND_UNDO_REQUEST') {
      if (!seat.isHost || !room.pendingUndoRequesterId) return;
      if (msg.approve && room.undoStack.length > 0) {
        const snap = room.undoStack.pop()!;
        room.state = snap.state;
        this.replayStore.popUndoneStep(room.code);
      }
      room.pendingUndoRequesterId = null;
      this.persistRoom(room);
      this.broadcastRoom(room);
      return;
    }

    if (msg.type === 'HOST_CORRECTION') {
      if (!seat.isHost) return;
      applyHostCorrection(room.state, msg.correction);
      this.replayStore.recordMatchStep(
        room.state,
        seat.faction,
        seat.name,
        null,
        'Ручная коррекция стола хостом',
      );
      this.persistRoom(room);
      this.broadcastRoom(room);
    }
  }

  private bindClient(ws: WebSocket, playerId: string | 'table_tv', roomCode: string): void {
    for (const c of this.clients) {
      if (c.ws === ws) this.clients.delete(c);
    }
    this.clients.add({ ws, playerId, roomCode });
  }

  private sendError(ws: WebSocket, messageRu: string): void {
    const payload: ServerMessage = { type: 'ERROR', messageRu };
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  public broadcastRoom(room: RoomRecord): void {
    const lanUrls = buildLanUrls(this.port, room.code);
    const lanInfo: LanServerInfo = {
      port: this.port,
      lanUrls,
      qrSvgByRoom: room.qrSvg,
    };

    const lastUndo = room.undoStack.at(-1);
    const requesterName = room.pendingUndoRequesterId
      ? (room.state.players.find((p) => p.playerId === room.pendingUndoRequesterId)?.name ?? 'Игрок')
      : null;

    for (const client of this.clients) {
      if (client.roomCode !== room.code || client.ws.readyState !== client.ws.OPEN) continue;

      const redacted = redactGameStateForViewer(room.state, client.playerId);
      const actions =
        client.playerId === 'table_tv' ? [] : getActionsForPlayer(room.state, client.playerId);
      const isHost =
        client.playerId !== 'table_tv' &&
        Boolean(room.state.players.find((p) => p.playerId === client.playerId)?.isHost);

      const undo: UndoStatus = {
        canSelfUndo: Boolean(
          lastUndo &&
            (!lastUndo.crossedRandomBoundary
              ? lastUndo.actorPlayerId === client.playerId || isHost
              : isHost),
        ),
        canRequestHostUndo: Boolean(
          lastUndo && lastUndo.crossedRandomBoundary && !isHost && client.playerId !== 'table_tv',
        ),
        lastActionLabelRu: lastUndo?.labelRu ?? null,
        pendingRequestFromName: requesterName,
      };

      const msg: ServerMessage = {
        type: 'ROOM_STATE',
        roomCode: room.code,
        yourPlayerId: client.playerId,
        state: redacted,
        actions,
        undo,
        lanInfo,
      };
      client.ws.send(JSON.stringify(msg));
    }
  }
}
