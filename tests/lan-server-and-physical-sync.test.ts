import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startLanServer } from '../src/server/index';
import {
  buildPhysicalTableVerification,
  computeVisualArrowsForPhysicalMap,
} from '../src/shared/physical-sync';
import type { ClientMessage, ServerMessage } from '../src/shared/protocol';

function connectTestClient(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const queue: ServerMessage[] = [];
  let waiter: ((m: ServerMessage) => void) | null = null;

  ws.on('message', (raw) => {
    const parsed = JSON.parse(String(raw)) as ServerMessage;
    if (waiter) {
      const fn = waiter;
      waiter = null;
      fn(parsed);
    } else {
      queue.push(parsed);
    }
  });

  const nextMessage = (): Promise<ServerMessage> => {
    if (queue.length > 0) return Promise.resolve(queue.shift()!);
    return new Promise((resolve) => {
      waiter = resolve;
    });
  };

  const send = (msg: ClientMessage) => ws.send(JSON.stringify(msg));

  const ready = new Promise<void>((resolve) => ws.on('open', () => resolve()));
  return { ws, ready, send, nextMessage };
}

describe('LAN WebSocket Room Server, Secret Redaction, Reconnect, Smart Undo & Physical Sync', () => {
  const cleanupFns: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanupFns.length > 0) {
      const fn = cleanupFns.pop()!;
      await fn();
    }
  });

  it('runs a multi-phone + Table TV session with secret redaction, Riverfolk Open Hand, reconnect, Smart Undo & Physical Sync', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'root-lan-test-'));
    const instance = await startLanServer({ port: 0, devMode: false, dataDir: tempDir, silent: true });
    cleanupFns.push(async () => {
      await instance.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const host = connectTestClient(instance.port);
    const guest = connectTestClient(instance.port);
    const tv = connectTestClient(instance.port);
    await Promise.all([host.ready, guest.ready, tv.ready]);

    // 1. Host creates room
    host.send({ type: 'CREATE_ROOM', playerName: 'Саша', playerToken: 'tok_host' });
    const createdMsg = await host.nextMessage();
    expect(createdMsg.type).toBe('ROOM_STATE');
    if (createdMsg.type !== 'ROOM_STATE') throw new Error('Expected ROOM_STATE');
    const roomCode = createdMsg.roomCode;
    expect(roomCode).toHaveLength(4);
    expect(createdMsg.lanInfo.qrSvgByRoom).toContain('<svg');

    // 2. Guest joins as Riverfolk & TV attaches as spectator
    guest.send({ type: 'JOIN_ROOM', roomCode, playerName: 'Ира', playerToken: 'tok_guest' });
    await host.nextMessage();
    await guest.nextMessage();

    guest.send({ type: 'SELECT_LOBBY_FACTION', faction: 'riverfolk' });
    await host.nextMessage();
    await guest.nextMessage();

    host.send({
      type: 'UPDATE_LOBBY_OPTIONS',
      options: { tableMode: 'physical_board', mapId: 'autumn' },
    });
    await host.nextMessage();
    await guest.nextMessage();

    tv.send({
      type: 'JOIN_ROOM',
      roomCode,
      playerName: 'ТВ',
      playerToken: 'tok_tv',
      asTableTv: true,
    });
    await host.nextMessage();
    await guest.nextMessage();
    await tv.nextMessage();

    // 3. Start match! Verify Secret Redaction & Riverfolk Open Hand (§ 11.2.2)
    host.send({ type: 'START_MATCH' });
    const hostStart = await host.nextMessage();
    const guestStart = await guest.nextMessage();
    const tvStart = await tv.nextMessage();
    if (
      hostStart.type !== 'ROOM_STATE' ||
      guestStart.type !== 'ROOM_STATE' ||
      tvStart.type !== 'ROOM_STATE'
    ) {
      throw new Error('Expected ROOM_STATE');
    }

    // Guest must NOT see Host's (Cats) hand cards, nor TV!
    expect(guestStart.state.players[0]!.hand.every((c) => c.hidden)).toBe(true);
    expect(tvStart.state.players[0]!.hand.every((c) => c.hidden)).toBe(true);
    // Host and TV MUST see Guest's (Riverfolk) hand cards because Riverfolk has Open Hand!
    expect(hostStart.state.players[1]!.hand.every((c) => !c.hidden)).toBe(true);
    expect(tvStart.state.players[1]!.hand.every((c) => !c.hidden)).toBe(true);

    // 4.Cats places wood & marches -> generates Physical Sync visual arrows & allows instant Soft Undo!
    host.send({ type: 'GAME_COMMAND', command: { type: 'CATS_PLACE_WOOD' }, labelRu: 'Дерево' });
    await host.nextMessage();
    await guest.nextMessage();
    await tv.nextMessage();

    host.send({
      type: 'GAME_COMMAND',
      command: { type: 'CATS_MARCH_START', clearingId: 1, toClearingId: 5, count: 1 },
      labelRu: 'Марш №1 → №5',
    });
    const afterMarch = await host.nextMessage();
    await guest.nextMessage();
    await tv.nextMessage();
    if (afterMarch.type !== 'ROOM_STATE') throw new Error('Expected ROOM_STATE');

    const arrows = computeVisualArrowsForPhysicalMap(afterMarch.state.physicalOpsThisTurn);
    expect(arrows.some((a) => a.fromClearingId === 1 && a.toClearingId === 5)).toBe(true);
    const verification = buildPhysicalTableVerification(afterMarch.state);
    expect(verification).toHaveLength(12);
    expect(afterMarch.undo.canSelfUndo).toBe(true);

    // Execute Soft Undo!
    host.send({ type: 'UNDO_ACTION' });
    const afterUndo = await host.nextMessage();
    await guest.nextMessage();
    await tv.nextMessage();
    if (afterUndo.type !== 'ROOM_STATE') throw new Error('Expected ROOM_STATE');
    expect(afterUndo.state.factions.cats?.actionsLeft).toBe(3);

    // 5. Seamless Reconnect when Guest phone closes socket and reconnects with tok_guest
    guest.ws.close();
    const guestRejoined = connectTestClient(instance.port);
    await guestRejoined.ready;
    guestRejoined.send({
      type: 'JOIN_ROOM',
      roomCode,
      playerName: 'Ира',
      playerToken: 'tok_guest',
    });
    const rejoinMsg = await guestRejoined.nextMessage();
    expect(rejoinMsg.type).toBe('ROOM_STATE');
    if (rejoinMsg.type === 'ROOM_STATE') {
      expect(rejoinMsg.state.players[1]!.hand.every((c) => !c.hidden)).toBe(true);
      expect(rejoinMsg.state.players[0]!.hand.every((c) => c.hidden)).toBe(true);
    }

    host.ws.close();
    guestRejoined.ws.close();
    tv.ws.close();
  });

  it('requires Host approval for non-host Undo after an RNG/draw boundary and supports Host Correction Mode', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'root-lan-rng-test-'));
    const instance = await startLanServer({ port: 0, devMode: false, dataDir: tempDir, silent: true });
    cleanupFns.push(async () => {
      await instance.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    });

    const host = connectTestClient(instance.port);
    const guest = connectTestClient(instance.port);
    await Promise.all([host.ready, guest.ready]);

    host.send({ type: 'CREATE_ROOM', playerName: 'Хост', playerToken: 'tok_h2' });
    const created = await host.nextMessage();
    if (created.type !== 'ROOM_STATE') throw new Error('Expected ROOM_STATE');
    const roomCode = created.roomCode;

    guest.send({ type: 'JOIN_ROOM', roomCode, playerName: 'Гость', playerToken: 'tok_g2' });
    await host.nextMessage();
    await guest.nextMessage();

    // Host plays Eyrie (seat 0), Guest plays Cats (seat 1); let Guest take seat 0's turn or finish Host's turn first
    host.send({ type: 'SELECT_LOBBY_FACTION', faction: 'cats' });
    await host.nextMessage();
    await guest.nextMessage();

    guest.send({ type: 'SELECT_LOBBY_FACTION', faction: 'riverfolk' });
    await host.nextMessage();
    await guest.nextMessage();

    host.send({ type: 'START_MATCH' });
    await host.nextMessage();
    await guest.nextMessage();

    // Host finishes Cats turn quickly so Guest (Riverfolk) becomes active
    for (const cmdType of ['CATS_PLACE_WOOD', 'CATS_TO_EVENING', 'CATS_EVENING_FINISH'] as const) {
      host.send({ type: 'GAME_COMMAND', command: { type: cmdType } });
      await host.nextMessage();
      await guest.nextMessage();
    }

    // Guest is now active (Riverfolk Birdsong -> Daylight -> RIVERFOLK_DRAW crosses RNG boundary!)
    guest.send({ type: 'GAME_COMMAND', command: { type: 'RIVERFOLK_BIRDSONG' } });
    await host.nextMessage();
    const guestBeforeDraw = await guest.nextMessage();
    if (guestBeforeDraw.type !== 'ROOM_STATE') throw new Error('Expected ROOM_STATE');
    const handBeforeDraw = guestBeforeDraw.state.players[1]!.hand.length;

    // Host Correction Mode adjusts Cats warriors on clearing 1 and adds +7 VP to Cats
    host.send({
      type: 'HOST_CORRECTION',
      correction: { clearingId: 1, faction: 'cats', warriorDelta: 1, scoreDelta: 7 },
    });
    await host.nextMessage();
    await guest.nextMessage();

    // Riverfolk recruits or exports or draws — first commit 1 fund via RIVERFOLK_RECRUIT or let Riverfolk end turn via RIVERFOLK_TO_EVENING -> RIVERFOLK_SET_PRICES -> RIVERFOLK_EVENING_FINISH?
    // Even simpler: BUY_RIVERFOLK_SERVICE or RIVERFOLK_SET_PRICES -> actually Cats already paid? Let's have Guest buy nothing and check RIVERFOLK_DRAW after Host gives warrior, OR test CORVIDS_EVENING_FINISH / CATS_EVENING_FINISH!
    // Wait: Riverfolk starts with 3 warriors in payments -> during Birdsong protectionism (if payments empty) or score dividends -> funds! Let's check: at start of Riverfolk turn, Riverfolk had 3 warriors in payments; RIVERFOLK_TO_DAYLIGHT moved payments to funds!
    expect(guestBeforeDraw.state.factions.riverfolk?.funds.length).toBeGreaterThan(0);

    guest.send({ type: 'GAME_COMMAND', command: { type: 'RIVERFOLK_DRAW' }, labelRu: 'Добор карты Выдр' });
    await host.nextMessage();
    const guestAfterDraw = await guest.nextMessage();
    if (guestAfterDraw.type !== 'ROOM_STATE') throw new Error('Expected ROOM_STATE');
    expect(guestAfterDraw.state.players[1]!.hand.length).toBe(handBeforeDraw + 1);
    expect(guestAfterDraw.undo.canSelfUndo).toBe(false);
    expect(guestAfterDraw.undo.canRequestHostUndo).toBe(true);

    // Non-host sends UNDO_ACTION -> must NOT roll back yet; must create pendingRequestFromName for Host!
    guest.send({ type: 'UNDO_ACTION' });
    const hostPending = await host.nextMessage();
    const guestPending = await guest.nextMessage();
    if (hostPending.type !== 'ROOM_STATE' || guestPending.type !== 'ROOM_STATE') {
      throw new Error('Expected ROOM_STATE');
    }
    expect(hostPending.undo.pendingRequestFromName).toBe('Гость');
    expect(guestPending.state.players[1]!.hand.length).toBe(handBeforeDraw + 1);
    expect(hostPending.state.players[0]!.score).toBe(7);

    // Host approves undo request -> state rolls back cleanly before RIVERFOLK_DRAW!
    host.send({ type: 'RESPOND_UNDO_REQUEST', approve: true });
    const hostApproved = await host.nextMessage();
    const guestApproved = await guest.nextMessage();
    if (hostApproved.type !== 'ROOM_STATE' || guestApproved.type !== 'ROOM_STATE') {
      throw new Error('Expected ROOM_STATE');
    }
    expect(hostApproved.undo.pendingRequestFromName).toBeNull();
    expect(guestApproved.state.players[1]!.hand.length).toBe(handBeforeDraw);

    host.ws.close();
    guest.ws.close();
  });
});
