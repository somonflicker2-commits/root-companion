import { useCallback, useEffect, useRef, useState } from 'react';
import { playPhaseChime, playReactionAlert } from './audio';
import type { ClientMessage, LanServerInfo, ServerMessage, UndoStatus } from '../shared/protocol';
import type { ActionChoice, GameState } from '../shared/types';

function getOrCreatePlayerToken(): string {
  try {
    const isTv = window.location.pathname.startsWith('/table');
    const seatTag = new URLSearchParams(window.location.search).get('seat');
    const storageKey = isTv
      ? 'root_tv_token'
      : seatTag
        ? `root_player_token_${seatTag}`
        : 'root_player_token';
    const existing = localStorage.getItem(storageKey);
    if (existing) return existing;
    const created = `pt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(storageKey, created);
    return created;
  } catch {
    return `pt_mem_${Math.random().toString(36).slice(2, 9)}`;
  }
}

export function getStoredNickname(): string {
  try {
    const seatTag = new URLSearchParams(window.location.search).get('seat');
    const storageKey = seatTag ? `root_nickname_${seatTag}` : 'root_nickname';
    const fallback = seatTag ? `Игрок ${seatTag}` : 'Лесник';
    return localStorage.getItem(storageKey) || fallback;
  } catch {
    return 'Лесник';
  }
}

export function saveStoredNickname(name: string): void {
  try {
    const seatTag = new URLSearchParams(window.location.search).get('seat');
    const storageKey = seatTag ? `root_nickname_${seatTag}` : 'root_nickname';
    localStorage.setItem(storageKey, name);
  } catch (err) {
    console.warn('Could not persist nickname:', err);
  }
}

export interface RoomConnectionState {
  connected: boolean;
  roomCode: string | null;
  yourPlayerId: string | null;
  gameState: GameState | null;
  actions: ActionChoice[];
  undo: UndoStatus | null;
  lanInfo: LanServerInfo | null;
  errorRu: string | null;
  clearError: () => void;
  send: (msg: ClientMessage) => void;
  leaveRoomLocal: () => void;
  playerToken: string;
}

export function useRoomConnection(asTableTv: boolean): RoomConnectionState {
  const [connected, setConnected] = useState(false);
  const [roomCode, setRoomCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room')?.toUpperCase() ?? null;
  });
  const [yourPlayerId, setYourPlayerId] = useState<string | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [actions, setActions] = useState<ActionChoice[]>([]);
  const [undo, setUndo] = useState<UndoStatus | null>(null);
  const [lanInfo, setLanInfo] = useState<LanServerInfo | null>(null);
  const [errorRu, setErrorRu] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const playerTokenRef = useRef<string>(getOrCreatePlayerToken());
  const prevTurnPhaseRef = useRef<string>('');
  const prevReactionCountRef = useRef<number>(0);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        setConnected(true);
        const urlParams = new URLSearchParams(window.location.search);
        const autoRoom =
          urlParams.get('room')?.toUpperCase() ||
          sessionStorage.getItem('root_active_room') ||
          null;
        if (autoRoom) {
          ws.send(
            JSON.stringify({
              type: 'JOIN_ROOM',
              roomCode: autoRoom,
              playerName: getStoredNickname(),
              playerToken: playerTokenRef.current,
              asTableTv,
            } satisfies ClientMessage),
          );
        }
      };

      ws.onmessage = (ev) => {
        if (!active) return;
        try {
          const msg = JSON.parse(String(ev.data)) as ServerMessage;
          if (msg.type === 'ERROR') {
            setErrorRu(msg.messageRu);
            return;
          }
          if (msg.type === 'ROOM_STATE') {
            setRoomCode(msg.roomCode);
            setYourPlayerId(msg.yourPlayerId);
            setGameState(msg.state);
            setActions(msg.actions);
            setUndo(msg.undo);
            setLanInfo(msg.lanInfo);
            setErrorRu(null);

            try {
              sessionStorage.setItem('root_active_room', msg.roomCode);
            } catch (err) {
              console.warn('Session storage unavailable:', err);
            }

            const phaseKey = `${msg.state.turn}_${msg.state.phase}`;
            if (prevTurnPhaseRef.current && prevTurnPhaseRef.current !== phaseKey) {
              playPhaseChime(msg.state.phase);
            }
            prevTurnPhaseRef.current = phaseKey;

            const reactionCount = msg.actions.filter((a) => a.category === 'reaction').length;
            if (reactionCount > 0 && prevReactionCountRef.current === 0) {
              playReactionAlert();
            }
            prevReactionCountRef.current = reactionCount;
          }
        } catch (err) {
          console.warn('Failed to parse server message:', err);
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setConnected(false);
        retryTimer = setTimeout(connect, 1500);
      };
    };

    connect();
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      wsRef.current?.close();
    };
  }, [asTableTv]);

  const leaveRoomLocal = useCallback(() => {
    try {
      sessionStorage.removeItem('root_active_room');
    } catch (err) {
      console.warn('Session storage clear skipped:', err);
    }
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState(null, '', url.toString());
    setGameState(null);
    setRoomCode(null);
    setActions([]);
  }, []);

  return {
    connected,
    roomCode,
    yourPlayerId,
    gameState,
    actions,
    undo,
    lanInfo,
    errorRu,
    clearError: () => setErrorRu(null),
    send,
    leaveRoomLocal,
    playerToken: playerTokenRef.current,
  };
}
