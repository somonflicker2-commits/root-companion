import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startLanServer } from '../src/server/index';
import type { ClientMessage, ServerMessage } from '../src/shared/protocol';
import {
  type MatchReplay,
  type ReplaySummary,
  analyzeReplayTransition,
} from '../src/shared/replay';

function waitForRoomState(ws: WebSocket): Promise<Extract<ServerMessage, { type: 'ROOM_STATE' }>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WS state timeout')), 4000);
    const handler = (raw: WebSocket.RawData) => {
      const parsed = JSON.parse(String(raw)) as ServerMessage;
      if (parsed.type === 'ROOM_STATE') {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(parsed);
      } else if (parsed.type === 'ERROR') {
        clearTimeout(timer);
        ws.off('message', handler);
        reject(new Error(parsed.messageRu));
      }
    };
    ws.on('message', handler);
  });
}

describe('Vector Asset Pack & Tactical Replay Engine', () => {
  it('ensures 100% of icons, pieces, items, faction crests, and Vagabond portraits are clean SVGs and all 4 maps are Ultra-HD WebP', () => {
    const assetsRoot = path.resolve(process.cwd(), 'public', 'assets');
    const vectorDirs = ['characters', 'factions', 'items', 'meeples', 'pieces', 'suits'];

    for (const sub of vectorDirs) {
      const dir = path.join(assetsRoot, sub);
      const files = fs.readdirSync(dir);
      expect(files.length).toBeGreaterThan(0);
      for (const f of files) {
        expect(f.endsWith('.svg'), `Expected SVG in ${sub}/${f}`).toBe(true);
        const content = fs.readFileSync(path.join(dir, f), 'utf8');
        expect(content).toContain('viewBox=');
      }
    }

    for (const mapId of ['autumn', 'winter', 'lake', 'mountain']) {
      const mapPath = path.join(assetsRoot, 'maps', `${mapId}.webp`);
      expect(fs.existsSync(mapPath)).toBe(true);
      expect(fs.statSync(mapPath).size).toBeGreaterThan(500_000);
    }

    expect(fs.existsSync(path.join(assetsRoot, 'ui', 'logo.svg'))).toBe(true);
    expect(fs.existsSync(path.join(assetsRoot, 'ui', 'card-back-exiles.svg'))).toBe(true);
    expect(fs.existsSync(path.join(assetsRoot, 'ui', 'card-back-standard.svg'))).toBe(true);
  });

  it('records live matches, extracts tactical movements/builds/combat, syncs Undo, and redacts hidden hands until match finishes', async () => {
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'root-replay-test-'));
    const roomsDir = path.join(tmpBase, 'rooms');
    const srv = await startLanServer({ port: 0, devMode: false, dataDir: roomsDir, silent: true });
    const addr = srv.server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      // 1. Showcase demo replay is automatically seeded and supports X-Ray
      const listRes1 = await fetch(`http://127.0.0.1:${port}/api/replays`);
      expect(listRes1.status).toBe(200);
      const listData1 = (await listRes1.json()) as { replays: ReplaySummary[] };
      expect(listData1.replays.length).toBe(1);
      const demoSummary = listData1.replays[0]!;
      expect(demoSummary.replayId).toBe('demo_autumn_clash');
      expect(demoSummary.totalFrames).toBeGreaterThan(20);
      expect(demoSummary.totalBattles).toBeGreaterThanOrEqual(2);

      const demoRes = await fetch(`http://127.0.0.1:${port}/api/replays/demo_autumn_clash`);
      const demoPayload = (await demoRes.json()) as {
        replay: MatchReplay;
        canXRayHands: boolean;
      };
      expect(demoPayload.canXRayHands).toBe(true);

      // Verify tactical transition analyzer detects movements, placements, and rolled battle dice in demo frames
      let sawMove = false;
      let sawBuildOrToken = false;
      let sawBattleDice = false;
      for (let i = 1; i < demoPayload.replay.frames.length; i += 1) {
        const prev = demoPayload.replay.frames[i - 1]!;
        const curr = demoPayload.replay.frames[i]!;
        const diff = analyzeReplayTransition(prev.state, curr.state, curr.command);
        if (diff.movements.length > 0) sawMove = true;
        if (diff.placements.length > 0) sawBuildOrToken = true;
        if (diff.combat?.rolledDice) sawBattleDice = true;
      }
      expect(sawMove).toBe(true);
      expect(sawBuildOrToken).toBe(true);
      expect(sawBattleDice).toBe(true);

      // 2. Start a real 2-player match and verify live recording + Undo + Anti-Cheat Redaction
      const p1 = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      const p2 = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      await Promise.all([
        new Promise((r) => p1.once('open', r)),
        new Promise((r) => p2.once('open', r)),
      ]);

      const sCreateP = waitForRoomState(p1);
      p1.send(
        JSON.stringify({
          type: 'CREATE_ROOM',
          playerName: 'Коты',
          playerToken: 'tok_p1',
        } satisfies ClientMessage),
      );
      const created = await sCreateP;
      const code = created.roomCode;

      const sJoin1 = waitForRoomState(p1);
      const sJoin2 = waitForRoomState(p2);
      p2.send(
        JSON.stringify({
          type: 'JOIN_ROOM',
          roomCode: code,
          playerName: 'Птицы',
          playerToken: 'tok_p2',
        } satisfies ClientMessage),
      );
      await Promise.all([sJoin1, sJoin2]);

      const sStart1 = waitForRoomState(p1);
      const sStart2 = waitForRoomState(p2);
      p1.send(JSON.stringify({ type: 'START_MATCH' } satisfies ClientMessage));
      const [started1] = await Promise.all([sStart1, sStart2]);

      // Cats Birdsong Wood -> Daylight
      const woodAct = started1.actions.find((a) => a.legal)!;
      const sWood1 = waitForRoomState(p1);
      const sWood2 = waitForRoomState(p2);
      p1.send(
        JSON.stringify({
          type: 'GAME_COMMAND',
          command: woodAct.command,
          labelRu: woodAct.label,
        } satisfies ClientMessage),
      );
      const [afterWood] = await Promise.all([sWood1, sWood2]);

      // Cats March step
      const marchAct = afterWood.actions.find(
        (a) => a.legal && Boolean(a.clearingId && a.toClearingId),
      )!;
      const sMarch1 = waitForRoomState(p1);
      const sMarch2 = waitForRoomState(p2);
      p1.send(
        JSON.stringify({
          type: 'GAME_COMMAND',
          command: marchAct.command,
          labelRu: marchAct.label,
        } satisfies ClientMessage),
      );
      await Promise.all([sMarch1, sMarch2]);

      // Fetch live replay -> must have 3 frames (start + wood + march), and hidden hands MUST be redacted!
      const listRes2 = await fetch(`http://127.0.0.1:${port}/api/replays`);
      const listData2 = (await listRes2.json()) as { replays: ReplaySummary[] };
      const liveSummary = listData2.replays.find((r) => r.roomCode === code)!;
      expect(liveSummary).toBeDefined();
      expect(liveSummary.totalFrames).toBe(3);

      const liveReplayRes = await fetch(
        `http://127.0.0.1:${port}/api/replays/${encodeURIComponent(liveSummary.replayId)}`,
      );
      const livePayload = (await liveReplayRes.json()) as {
        replay: MatchReplay;
        canXRayHands: boolean;
      };
      expect(livePayload.canXRayHands).toBe(false);
      for (const seat of livePayload.replay.frames[2]!.state.players) {
        for (const card of seat.hand) {
          expect(card.hidden).toBe(true);
        }
      }

      // Check movement extraction on Frame 2 (March)
      const marchDiff = analyzeReplayTransition(
        livePayload.replay.frames[1]!.state,
        livePayload.replay.frames[2]!.state,
        livePayload.replay.frames[2]!.command,
      );
      expect(marchDiff.highlight).toBe('move');
      expect(marchDiff.movements.length).toBe(1);

      // Undo March -> Replay frame count drops from 3 back to 2!
      const sUndo1 = waitForRoomState(p1);
      const sUndo2 = waitForRoomState(p2);
      p1.send(JSON.stringify({ type: 'UNDO_ACTION' } satisfies ClientMessage));
      await Promise.all([sUndo1, sUndo2]);

      const afterUndoRes = await fetch(
        `http://127.0.0.1:${port}/api/replays/${encodeURIComponent(liveSummary.replayId)}`,
      );
      const afterUndoPayload = (await afterUndoRes.json()) as { replay: MatchReplay };
      expect(afterUndoPayload.replay.frames.length).toBe(2);

      p1.close();
      p2.close();
    } finally {
      await srv.close();
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });
});
