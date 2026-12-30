import { describe, expect, it } from 'vitest';
import { buildDeck, buildQuestDeck } from '../src/shared/cards';
import { FACTIONS } from '../src/shared/constants';
import {
  advanceTurnToNextPlayer,
  createInitialRoomState,
  executePlayerCommand,
  getActionsForPlayer,
  initializeMatchFromLobby,
} from '../src/shared/engine';
import { createInitialBoard } from '../src/shared/maps';
import { awardVictoryPoints } from '../src/shared/state-helpers';
import type { DeckCard, MapId } from '../src/shared/types';

describe('4 Official Maps & 2 Official 54-Card Decks', () => {
  it('builds exact 12-clearing topologies and suit distributions for Autumn, Winter, Lake, and Mountain', () => {
    for (const mapId of ['autumn', 'winter', 'lake', 'mountain'] as MapId[]) {
      const board = createInitialBoard(mapId, false);
      const clearings = Object.values(board.clearings);
      expect(clearings).toHaveLength(12);

      const suits = { fox: 0, rabbit: 0, mouse: 0 };
      let ruins = 0;
      for (const c of clearings) {
        suits[c.suit] += 1;
        if (c.buildings.some((b) => b.type === 'ruin')) ruins += 1;
      }
      expect(suits).toEqual({ fox: 4, rabbit: 4, mouse: 4 });
      expect(ruins).toBe(4);
    }

    const lake = createInitialBoard('lake', false);
    expect(lake.ferryClearingId).toBe(3);

    const mountain = createInitialBoard('mountain', false);
    expect(mountain.towerClearingId).toBe(9);
    expect(mountain.paths.filter((p) => p.closed)).toHaveLength(6);

    const twoVagBoard = createInitialBoard('autumn', true);
    const ruinBuilding = Object.values(twoVagBoard.clearings)
      .flatMap((c) => c.buildings)
      .find((b) => b.type === 'ruin');
    expect(ruinBuilding?.ruinItems).toHaveLength(2);
  });

  it('builds exact 54-card Standard & Exiles decks (and 50 cards in 2-player games without Dominance)', () => {
    const std4 = buildDeck('standard', 4);
    const ex4 = buildDeck('exiles', 4);
    expect(std4).toHaveLength(54);
    expect(ex4).toHaveLength(54);

    expect(std4.filter((c) => c.kind === 'dominance')).toHaveLength(4);
    expect(std4.filter((c) => c.kind === 'ambush')).toHaveLength(5);

    const std2 = buildDeck('standard', 2);
    const ex2 = buildDeck('exiles', 2);
    expect(std2).toHaveLength(50);
    expect(ex2).toHaveLength(50);
    expect(std2.filter((c) => c.kind === 'dominance')).toHaveLength(0);

    const quests = buildQuestDeck();
    expect(quests).toHaveLength(15);
  });

  it('supports Mountain path clearing (+1 VP) and Lake Ferry movement (+1 card draw)', () => {
    const state = createInitialRoomState('TEST', 'p1', 'Саша');
    state.options.mapId = 'mountain';
    state.players.push({
      ...structuredClone(state.players[0]!),
      seatIndex: 1,
      playerId: 'p2',
      name: 'Ира',
      isHost: false,
      faction: 'eyrie',
    });
    initializeMatchFromLobby(state);

    // Cats turn 1: advance to daylight and clear closed excavated pass 6 <-> 5 (§ C.3.3)
    executePlayerCommand(state, 'p1', { type: 'CATS_PLACE_WOOD' });
    const p1Seat = state.players[0]!;
    p1Seat.hand.push({
      id: 'bird_test',
      effectId: 'ambush',
      nameRu: 'Засада',
      suit: 'bird',
      kind: 'ambush',
      craftCost: [],
      textRu: '',
      lawRef: '4.3.1',
    });

    const res = executePlayerCommand(state, 'p1', {
      type: 'CLEAR_MOUNTAIN_PATH',
      clearingId: 6,
      toClearingId: 5,
      cardId: 'bird_test',
    });
    expect(res.ok).toBe(true);
    expect(p1Seat.score).toBe(1);
    const openedEdge = state.board.paths.find(
      (p) => (p.from === 6 && p.to === 5) || (p.from === 5 && p.to === 6),
    );
    expect(openedEdge?.closed).toBe(false);

    // Lake Ferry test (Gulf coastal corner #3 -> Bay coastal #9)
    const lakeState = createInitialRoomState('LAKE', 'p1', 'Саша');
    lakeState.options.mapId = 'lake';
    lakeState.players.push({
      ...structuredClone(lakeState.players[0]!),
      seatIndex: 1,
      playerId: 'p2',
      name: 'Ира',
      isHost: false,
      faction: 'corvids',
    });
    initializeMatchFromLobby(lakeState);
    lakeState.activeFaction = 'corvids';
    lakeState.phase = 'daylight';
    lakeState.board.clearings[3]!.warriors.corvids = 2;
    const beforeCards = lakeState.players[1]!.hand.length;

    const ferryMove = executePlayerCommand(lakeState, 'p2', {
      type: 'CORVIDS_MOVE',
      clearingId: 3,
      toClearingId: 9,
      count: 2,
    });
    expect(ferryMove.ok).toBe(true);
    expect(lakeState.board.ferryClearingId).toBe(9);
    expect(lakeState.players[1]!.hand.length).toBe(beforeCards + 1);
  });

  it('enforces ADSET (§ 16.1) 5-card deal, reverse draft order, last-player Militant lock (§ 16.1.8), and discard to 3', () => {
    const state = createInitialRoomState('ADST', 'p1', 'Первый');
    state.options.setupMode = 'adset';
    state.players.push(
      {
        ...structuredClone(state.players[0]!),
        seatIndex: 1,
        playerId: 'p2',
        name: 'Второй',
        isHost: false,
        faction: null,
      },
      {
        ...structuredClone(state.players[0]!),
        seatIndex: 2,
        playerId: 'p3',
        name: 'Третий',
        isHost: false,
        faction: null,
      },
    );
    initializeMatchFromLobby(state);

    expect(state.status).toBe('setup');
    expect(state.setup.factionPool).toHaveLength(4);
    expect(state.setup.factionPool.some((f) => FACTIONS[f].isMilitant)).toBe(true);
    expect(state.players.every((p) => p.hand.length === 5)).toBe(true);
    expect(state.setup.currentSetupIndex).toBe(2);

    // Force a deterministic pool with 1 Militant ('cats') and 3 Insurgents to verify last-player Militant lock
    state.setup.factionPool = ['cats', 'alliance', 'corvids', 'riverfolk'];

    // Seat 2 (p3) picks Insurgent 'alliance'
    expect(executePlayerCommand(state, 'p3', { type: 'ADSET_PICK_FACTION', faction: 'alliance' }).ok).toBe(true);
    expect(state.setup.currentSetupIndex).toBe(1);

    // Seat 1 (p2) picks Insurgent 'corvids'
    expect(executePlayerCommand(state, 'p2', { type: 'ADSET_PICK_FACTION', faction: 'corvids' }).ok).toBe(true);
    expect(state.setup.currentSetupIndex).toBe(0);

    // Seat 0 (p1) is the last picker and NO Militant is in the game yet -> 'riverfolk' MUST be blocked (§ 16.1.8)
    const p1SetupActions = getActionsForPlayer(state, 'p1');
    const riverfolkChoice = p1SetupActions.find((a) => a.command.faction === 'riverfolk');
    expect(riverfolkChoice?.legal).toBe(false);
    expect(riverfolkChoice?.explanation.lawRef).toBe('16.1.8');
    expect(executePlayerCommand(state, 'p1', { type: 'ADSET_PICK_FACTION', faction: 'riverfolk' }).ok).toBe(false);

    // Seat 0 picks Militant 'cats' in corner 1 -> succeeds and transitions to discard_to_three
    expect(
      executePlayerCommand(state, 'p1', { type: 'ADSET_PICK_FACTION', faction: 'cats', clearingId: 1 }).ok,
    ).toBe(true);
    expect(state.setup.stage).toBe('discard_to_three');

    // All 3 players discard 2 cards each (5 -> 3) -> transitions automatically to Turn 1 playing
    for (const pid of ['p1', 'p2', 'p3']) {
      const seat = state.players.find((p) => p.playerId === pid)!;
      expect(
        executePlayerCommand(state, pid, { type: 'ADSET_DISCARD_CARD', cardId: seat.hand[0]!.id }).ok,
      ).toBe(true);
      expect(
        executePlayerCommand(state, pid, { type: 'ADSET_DISCARD_CARD', cardId: seat.hand[0]!.id }).ok,
      ).toBe(true);
    }

    expect(state.status).toBe('playing');
    expect(state.turn).toBe(1);
    expect(state.activeFaction).toBe('cats');
    expect(state.players.every((p) => p.hand.length === 3)).toBe(true);
  });

  it('resolves Dominance Birdsong victory (§ 3.3) and 4-player Vagabond Coalition co-victory (§ 9.2.8)', () => {
    // 1. Bird Dominance victory (ruling 2 opposite corners at start of Birdsong)
    const domState = createInitialRoomState('DOMN', 'p1', 'Коты');
    domState.players.push(
      {
        ...structuredClone(domState.players[0]!),
        seatIndex: 1,
        playerId: 'p2',
        name: 'Птицы',
        isHost: false,
        faction: 'eyrie',
      },
      {
        ...structuredClone(domState.players[0]!),
        seatIndex: 2,
        playerId: 'p3',
        name: 'Союз',
        isHost: false,
        faction: 'alliance',
      },
    );
    initializeMatchFromLobby(domState);
    domState.phase = 'daylight';
    domState.players[0]!.score = 12;
    const birdDom: DeckCard = {
      id: 'dom_bird_test',
      effectId: 'dominance_bird',
      nameRu: 'Птичье превосходство',
      suit: 'bird',
      kind: 'dominance',
      craftCost: [],
      textRu: '',
      lawRef: '3.3',
    };
    domState.players[0]!.hand.push(birdDom);

    expect(
      executePlayerCommand(domState, 'p1', { type: 'ACTIVATE_DOMINANCE', cardId: 'dom_bird_test' }).ok,
    ).toBe(true);
    expect(domState.players[0]!.dominanceSuit).toBe('bird');
    expect(domState.players[0]!.score).toBe(0);

    // Give Cats rule of opposite corners 1 and 3 (clear Eyrie from corner 3)
    domState.board.clearings[1]!.warriors.cats = 4;
    domState.board.clearings[3]!.warriors = { cats: 4 };
    domState.board.clearings[3]!.buildings = [];

    // Advance p1 -> p2 -> p3 -> back to p1 Birdsong
    advanceTurnToNextPlayer(domState);
    advanceTurnToNextPlayer(domState);
    advanceTurnToNextPlayer(domState);
    expect(domState.status).toBe('finished');
    expect(domState.winnerFactions).toEqual(['cats']);

    // 2. 4-Player Vagabond Coalition victory (§ 9.2.8)
    const coalState = createInitialRoomState('COAL', 'p1', 'Коты');
    coalState.players.push(
      {
        ...structuredClone(coalState.players[0]!),
        seatIndex: 1,
        playerId: 'p2',
        name: 'Птицы',
        isHost: false,
        faction: 'eyrie',
      },
      {
        ...structuredClone(coalState.players[0]!),
        seatIndex: 2,
        playerId: 'p3',
        name: 'Бродяга',
        isHost: false,
        faction: 'vagabond',
      },
      {
        ...structuredClone(coalState.players[0]!),
        seatIndex: 3,
        playerId: 'p4',
        name: 'Вороны',
        isHost: false,
        faction: 'corvids',
      },
    );
    initializeMatchFromLobby(coalState);
    coalState.activeFaction = 'vagabond';
    coalState.phase = 'daylight';
    coalState.players[0]!.score = 22;
    coalState.players[1]!.score = 29;
    coalState.players[2]!.score = 11; // Vagabond >= 10 VP
    coalState.players[3]!.score = 15; // Lowest non-Vagabond opponent!

    coalState.players[2]!.hand.push({
      id: 'dom_fox_test',
      effectId: 'dominance_fox',
      nameRu: 'Лисье превосходство',
      suit: 'fox',
      kind: 'dominance',
      craftCost: [],
      textRu: '',
      lawRef: '9.2.8',
    });

    const vagActions = getActionsForPlayer(coalState, 'p3');
    const coalAction = vagActions.find((a) => a.command.type === 'ACTIVATE_DOMINANCE');
    expect(coalAction?.command.targetFaction).toBe('corvids');

    expect(
      executePlayerCommand(coalState, 'p3', {
        type: 'ACTIVATE_DOMINANCE',
        cardId: 'dom_fox_test',
        targetFaction: 'corvids',
      }).ok,
    ).toBe(true);
    expect(coalState.players[2]!.coalitionWith).toBe('corvids');

    // When Corvids reaches 30 VP, BOTH Corvids and Vagabond win together!
    awardVictoryPoints(coalState, 'corvids', 15, 'решающий рывок заговоров');
    expect(coalState.status).toBe('finished');
    expect(coalState.winnerFactions).toEqual(['corvids', 'vagabond']);
  });
});
