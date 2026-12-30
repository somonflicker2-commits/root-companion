import { describe, expect, it } from 'vitest';
import { executeBattleDiceRoll, startBattle } from '../src/shared/combat';
import {
  createInitialRoomState,
  executePlayerCommand,
  getActionsForPlayer,
  initializeMatchFromLobby,
} from '../src/shared/engine';

describe('Combat State Machine, Bluff Protection & Cross-Faction Reactions', () => {
  it('always opens Bluff-Protected Ambush window even when defender has NO Ambush cards', () => {
    const state = createInitialRoomState('CMBT', 'p1', 'Коты');
    state.players.push({
      ...structuredClone(state.players[0]!),
      seatIndex: 1,
      playerId: 'p2',
      name: 'Птицы',
      isHost: false,
      faction: 'eyrie',
    });
    initializeMatchFromLobby(state);

    // Clear defender hand completely to guarantee 0 Ambush cards
    state.players[1]!.hand = [];
    state.board.clearings[5]!.warriors.cats = 3;
    state.board.clearings[5]!.warriors.eyrie = 2;
    state.phase = 'daylight';

    const res = executePlayerCommand(state, 'p1', {
      type: 'CATS_BATTLE',
      clearingId: 5,
      targetFaction: 'eyrie',
    });
    expect(res.ok).toBe(true);
    expect(state.battle?.stage).toBe('defender_ambush_window');

    const defenderActions = getActionsForPlayer(state, 'p2');
    expect(defenderActions.some((a) => a.id === 'ambush_pass' && a.legal)).toBe(true);

    // Defender passes -> rolls dice and resolves battle!
    const passRes = executePlayerCommand(state, 'p2', { type: 'BATTLE_AMBUSH_DECISION' });
    expect(passRes.ok).toBe(true);
    expect(state.battle).toBeNull();
  });

  it('gives Woodland Alliance the higher die ONLY when defending (Guerrilla War § 8.2.2)', () => {
    const state = createInitialRoomState('GUER', 'p1', 'Коты');
    state.players.push({
      ...structuredClone(state.players[0]!),
      seatIndex: 1,
      playerId: 'p2',
      name: 'Союз',
      isHost: false,
      faction: 'alliance',
    });
    initializeMatchFromLobby(state);

    state.board.clearings[5]!.warriors = { cats: 3, alliance: 2 };
    startBattle(state, 5, 'cats', 'alliance');
    state.battle!.stage = 'pre_roll_effects';
    // Force roll [3, 0]: Alliance defending gets min(2, 3)=2 hits on Cats; Cats attacking gets min(3, 0)=0 hits!
    executeBattleDiceRoll(state, [3, 0]);

    expect(state.board.clearings[5]!.warriors.cats).toBe(1);
    expect(state.board.clearings[5]!.warriors.alliance).toBe(2);
  });

  it('triggers Cats Field Hospitals interrupt when Cats warriors are killed and Keep stands', () => {
    const state = createInitialRoomState('HOSP', 'p1', 'Коты');
    state.players.push({
      ...structuredClone(state.players[0]!),
      seatIndex: 1,
      playerId: 'p2',
      name: 'Птицы',
      isHost: false,
      faction: 'eyrie',
    });
    initializeMatchFromLobby(state);

    // Ensure Cats has a Bird card in hand
    state.players[0]!.hand = [
      {
        id: 'bird_hosp',
        effectId: 'armorers',
        nameRu: 'Оружейники',
        suit: 'bird',
        kind: 'persistent',
        craftCost: ['fox'],
        textRu: '',
        lawRef: '4.1',
      },
    ];
    const keepClearing = Object.values(state.board.clearings).find((c) =>
      c.tokens.some((t) => t.type === 'keep'),
    )!;
    const keepBefore = keepClearing.warriors.cats ?? 0;

    const battleCid = Object.values(state.board.clearings).find((c) => c.id !== keepClearing.id)!.id;
    state.board.clearings[battleCid]!.warriors = { cats: 2, eyrie: 3 };

    startBattle(state, battleCid, 'eyrie', 'cats');
    state.battle!.stage = 'pre_roll_effects';
    executeBattleDiceRoll(state, [2, 0]);

    expect(state.interrupts[0]?.kind).toBe('field_hospital');
    const rescue = executePlayerCommand(state, 'p1', {
      type: 'RESOLVE_INTERRUPT',
      cardId: 'bird_hosp',
    });
    expect(rescue.ok).toBe(true);
    expect(keepClearing.warriors.cats).toBe(keepBefore + 2);
  });
});
