import type { HostBoardCorrectionPayload } from './physical-sync';
import type {
  ActionChoice,
  FactionId,
  GameCommand,
  GameOptions,
  GameState,
} from './types';

export interface UndoStatus {
  canSelfUndo: boolean;
  canRequestHostUndo: boolean;
  lastActionLabelRu: string | null;
  pendingRequestFromName: string | null;
}

export interface LanServerInfo {
  port: number;
  lanUrls: string[];
  qrSvgByRoom: string;
}

export type ClientMessage =
  | {
      type: 'CREATE_ROOM';
      playerName: string;
      playerToken: string;
    }
  | {
      type: 'JOIN_ROOM';
      roomCode: string;
      playerName: string;
      playerToken: string;
      asTableTv?: boolean;
    }
  | {
      type: 'UPDATE_LOBBY_OPTIONS';
      options: Partial<GameOptions>;
    }
  | {
      type: 'SELECT_LOBBY_FACTION';
      faction: FactionId | null;
    }
  | {
      type: 'KICK_PLAYER';
      seatIndex: number;
    }
  | {
      type: 'START_MATCH';
    }
  | {
      type: 'GAME_COMMAND';
      command: GameCommand;
      labelRu?: string;
    }
  | {
      type: 'UNDO_ACTION';
    }
  | {
      type: 'RESPOND_UNDO_REQUEST';
      approve: boolean;
    }
  | {
      type: 'HOST_CORRECTION';
      correction: HostBoardCorrectionPayload;
    };

export type ServerMessage =
  | {
      type: 'ROOM_STATE';
      roomCode: string;
      yourPlayerId: string;
      state: GameState;
      actions: ActionChoice[];
      undo: UndoStatus;
      lanInfo: LanServerInfo;
    }
  | {
      type: 'ERROR';
      messageRu: string;
    };
