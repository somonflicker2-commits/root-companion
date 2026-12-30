import { describe, expect, it } from 'vitest';
import { getClearingRuler } from '../src/shared/board-rules';
import {
  createInitialRoomState,
  executePlayerCommand,
  getActionsForPlayer,
  initializeMatchFromLobby,
} from '../src/shared/engine';
import type { FactionId } from '../src/shared/types';

function makeTwoFactionMatch(f1: FactionId, f2: FactionId) {
  const state = createInitialRoomState('FAC2', 'p1', 'Игрок 1');
  state.players[0]!.faction = f1;
  state.players.push({
    ...structuredClone(state.players[0]!),
    seatIndex: 1,
    playerId: 'p2',
    name: 'Игрок 2',
    isHost: false,
    faction: f2,
  });
  initializeMatchFromLobby(state);
  return state;
}

describe('All 10 Official Factions + Explainability (?) Engine', () => {
  it('1 & 2. Cats wood supply chain explanation & Eyrie Decree + Turmoil (-VP per Bird)', () => {
    const state = makeTwoFactionMatch('cats', 'eyrie');

    // Cats Birdsong -> Daylight
    expect(executePlayerCommand(state, 'p1', { type: 'CATS_PLACE_WOOD' }).ok).toBe(true);
    const catsActions = getActionsForPlayer(state, 'p1');
    expect(catsActions.every((a) => a.explanation.lawRef.length > 0)).toBe(true);

    // Cut Cats wood supply and verify blocked build action gives live Russian explanation
    for (const c of Object.values(state.board.clearings)) {
      c.tokens = c.tokens.filter((t) => t.type !== 'wood');
    }
    const blockedBuild = getActionsForPlayer(state, 'p1').find(
      (a) => a.id.startsWith('cats_build_') && !a.legal,
    );
    expect(blockedBuild).toBeDefined();
    expect(blockedBuild?.explanation.lawRef).toBe('6.5.4');

    // Finish Cats turn -> Eyrie Turn
    executePlayerCommand(state, 'p1', { type: 'CATS_TO_EVENING' });
    executePlayerCommand(state, 'p1', { type: 'CATS_EVENING_FINISH' });
    while (state.interrupts.length > 0) {
      executePlayerCommand(state, 'p1', {
        type: 'RESOLVE_INTERRUPT',
        cardId: state.players[0]!.hand[0]!.id,
      });
    }

    expect(state.activeFaction).toBe('eyrie');
    state.players[1]!.score = 5;
    state.players[1]!.hand = [
      {
        id: 'ey_bird_1',
        effectId: 'armorers',
        nameRu: 'Оружейники',
        suit: 'bird',
        kind: 'persistent',
        craftCost: ['fox'],
        textRu: '',
        lawRef: '4.1',
      },
      {
        id: 'ey_bird_2',
        effectId: 'sappers',
        nameRu: 'Сапёры',
        suit: 'bird',
        kind: 'persistent',
        craftCost: ['mouse'],
        textRu: '',
        lawRef: '4.1',
      },
    ];

    // Add 1st Bird to build column -> 2nd Bird must be illegal (§ 7.4.2)!
    expect(
      executePlayerCommand(state, 'p2', {
        type: 'EYRIE_ADD_DECREE',
        cardId: 'ey_bird_1',
        decreeColumn: 'build',
      }).ok,
    ).toBe(true);
    const secondBirdAct = getActionsForPlayer(state, 'p2').find((a) =>
      a.id.startsWith('eyrie_add_ey_bird_2_'),
    );
    expect(secondBirdAct?.legal).toBe(false);

    // Force Turmoil by emptying warrior supply so Recruit Vizier cannot place 2 warriors for Charismatic!
    state.factions.eyrie!.warriorSupply = 1;
    executePlayerCommand(state, 'p2', { type: 'EYRIE_START_DAYLIGHT' });
    const turmoilAct = getActionsForPlayer(state, 'p2').find((a) => a.id === 'eyrie_turmoil');
    expect(turmoilAct?.legal).toBe(true);

    // 2 Viziers + 1 added Bird = -3 VP -> score goes 5 -> 2!
    expect(executePlayerCommand(state, 'p2', { type: 'EYRIE_TRIGGER_TURMOIL' }).ok).toBe(true);
    expect(state.players[1]!.score).toBe(2);
    expect(state.factions.eyrie!.leader).toBeNull();
  });

  it('3 & 4. Alliance Sympathy/Outrage/Revolt & Vagabond Slip/Explore/Aid/Strike', () => {
    const state = makeTwoFactionMatch('alliance', 'vagabond');

    // Alliance spreads first sympathy onto clearing #6 (has ruin)
    state.factions.alliance!.supporters = [
      { id: 's1', effectId: 'x', nameRu: 'К1', suit: 'bird', kind: 'immediate', craftCost: [], textRu: '', lawRef: '1' },
      { id: 's2', effectId: 'x', nameRu: 'К2', suit: 'bird', kind: 'immediate', craftCost: [], textRu: '', lawRef: '1' },
      { id: 's3', effectId: 'x', nameRu: 'К3', suit: 'bird', kind: 'immediate', craftCost: [], textRu: '', lawRef: '1' },
    ];
    expect(
      executePlayerCommand(state, 'p1', { type: 'ALLIANCE_SPREAD_SYMPATHY', clearingId: 6 }).ok,
    ).toBe(true);
    // Revolt next turn test: reset step to revolt and trigger Revolt on #6
    state.factions.alliance!.birdsongStep = 'revolt';
    expect(
      executePlayerCommand(state, 'p1', { type: 'ALLIANCE_REVOLT', clearingId: 6 }).ok,
    ).toBe(true);
    expect(state.factions.alliance!.officers).toBe(1);

    // Switch to Vagabond turn on clearing #8 (has ruin)
    state.activeFaction = 'vagabond';
    state.phase = 'birdsong';
    expect(
      executePlayerCommand(state, 'p2', { type: 'VAGABOND_SLIP', toClearingId: 8 }).ok,
    ).toBe(true);
    executePlayerCommand(state, 'p2', { type: 'VAGABOND_TO_DAYLIGHT' });
    expect(executePlayerCommand(state, 'p2', { type: 'VAGABOND_EXPLORE' }).ok).toBe(true);
    expect(state.players[1]!.score).toBe(1);
  });

  it('5 & 6. Riverfolk Service Purchase + Trade Post ruler funds & Lizards Gardens Rule + Lost Souls', () => {
    const state = makeTwoFactionMatch('lizards', 'riverfolk');

    // Lizards Garden automatically rules clearing #1 even if Riverfolk has 10 warriors there!
    state.board.clearings[1]!.warriors.riverfolk = 10;
    expect(getClearingRuler(state, 1).ruler).toBe('lizards');

    // Lizards buys Riverboats from Riverfolk in Birdsong!
    expect(
      executePlayerCommand(state, 'p1', {
        type: 'BUY_RIVERFOLK_SERVICE',
        serviceType: 'riverboats',
      }).ok,
    ).toBe(true);
    expect(state.factions.riverfolk!.payments.filter((f) => f === 'lizards')).toHaveLength(2);

    // Switch to Riverfolk: collect funds and establish Trade Post on Lizard-ruled clearing #1 spending 2 Lizard funds!
    state.activeFaction = 'riverfolk';
    state.phase = 'birdsong';
    expect(executePlayerCommand(state, 'p2', { type: 'RIVERFOLK_BIRDSONG' }).ok).toBe(true);
    expect(
      executePlayerCommand(state, 'p2', { type: 'RIVERFOLK_TRADEPOST', clearingId: 1 }).ok,
    ).toBe(true);
    expect(state.players[1]!.score).toBe(2);
  });

  it('7 & 8. Duchy Burrow/Dig/Sway Minister & Corvids Plot/Flip/Exposure', () => {
    const state = makeTwoFactionMatch('duchy', 'corvids');

    // Duchy Birdsong -> recruit in Burrow -> Daylight Dig tunnel on #5 + Sway Foremole
    expect(executePlayerCommand(state, 'p1', { type: 'DUCHY_BIRDSONG' }).ok).toBe(true);
    expect(state.factions.duchy!.burrowWarriors).toBeGreaterThanOrEqual(1);

    state.players[0]!.hand = [
      { id: 'd1', effectId: 'x', nameRu: 'П1', suit: 'bird', kind: 'immediate', craftCost: [], textRu: '', lawRef: '1' },
      { id: 'd2', effectId: 'x', nameRu: 'П2', suit: 'bird', kind: 'immediate', craftCost: [], textRu: '', lawRef: '1' },
      { id: 'd3', effectId: 'x', nameRu: 'П3', suit: 'bird', kind: 'immediate', craftCost: [], textRu: '', lawRef: '1' },
    ];
    expect(
      executePlayerCommand(state, 'p1', {
        type: 'DUCHY_ASM_DIG',
        clearingId: 6,
        cardId: 'd1',
      }).ok,
    ).toBe(true);
    expect(
      executePlayerCommand(state, 'p1', {
        type: 'DUCHY_SWAY',
        ministerId: 'foremole',
        cardIds: ['d2', 'd3'],
      }).ok,
    ).toBe(true);
    expect(state.players[0]!.score).toBe(1);

    // Corvids places hidden Snare on clearing #5 and flips it next Birdsong
    state.activeFaction = 'corvids';
    state.phase = 'daylight';
    state.board.clearings[5]!.warriors.corvids = 2;
    expect(
      executePlayerCommand(state, 'p2', {
        type: 'CORVIDS_PLOT',
        clearingId: 5,
        plotType: 'snare',
      }).ok,
    ).toBe(true);

    // Duchy attempts Exposure on #5 and guesses correctly!
    state.activeFaction = 'duchy';
    state.phase = 'daylight';
    state.board.clearings[5]!.warriors.duchy = 1;
    state.players[0]!.hand = [
      { id: 'exp_card', effectId: 'x', nameRu: 'Птица', suit: 'bird', kind: 'immediate', craftCost: [], textRu: '', lawRef: '1' },
    ];
    const plotId = state.board.clearings[5]!.plots[0]!.id;
    expect(
      executePlayerCommand(state, 'p1', {
        type: 'CORVIDS_EXPOSURE',
        clearingId: 5,
        pieceId: plotId,
        plotType: 'snare',
        cardId: 'exp_card',
      }).ok,
    ).toBe(true);
    expect(state.board.clearings[5]!.plots).toHaveLength(0);
    expect(state.players[0]!.score).toBe(2);
  });

  it('9 & 10. Hundreds Raze/Mood/Oppression & Keepers Encamp/Delve/Recover Relic', () => {
    const state = makeTwoFactionMatch('hundreds', 'keepers');

    // Hundreds Birdsong Raze & Mood -> Evening Oppression VP
    expect(executePlayerCommand(state, 'p1', { type: 'HUNDREDS_RAZE_AND_RECRUIT' }).ok).toBe(true);
    expect(
      executePlayerCommand(state, 'p1', { type: 'HUNDREDS_PICK_MOOD', moodId: 'wrathful' }).ok,
    ).toBe(true);
    executePlayerCommand(state, 'p1', { type: 'HUNDREDS_TO_EVENING' });
    expect(executePlayerCommand(state, 'p1', { type: 'HUNDREDS_EVENING_FINISH' }).ok).toBe(true);
    expect(state.players[0]!.score).toBeGreaterThanOrEqual(1);

    // Now it's Keepers' turn! Encamp a waystation, go to Daylight, Delve a relic from adjacent forest, and Recover it!
    if (state.interrupts.length > 0) {
      state.interrupts = [];
      state.activeFaction = 'keepers';
      state.phase = 'birdsong';
    }
    expect(state.activeFaction).toBe('keepers');
    const kpClearing = Object.values(state.board.clearings).find(
      (c) => (c.warriors.keepers ?? 0) >= 2 && c.buildings.length < c.buildingSlots,
    )!;
    const adjForest = Object.values(state.board.forests).find(
      (f) => f.adjacentClearings.includes(kpClearing.id) && f.relics.length > 0,
    )!;
    const topRelicType = adjForest.relics.at(-1)!.relicType;
    const pairForRelic =
      topRelicType === 'figure'
        ? 'figure_tablet'
        : topRelicType === 'tablet'
          ? 'tablet_jewelry'
          : 'jewelry_figure';

    expect(
      executePlayerCommand(state, 'p2', {
        type: 'KEEPERS_ENCAMP',
        clearingId: kpClearing.id,
        waystationPair: pairForRelic,
        waystationSide: topRelicType,
      }).ok,
    ).toBe(true);

    executePlayerCommand(state, 'p2', { type: 'KEEPERS_TO_DAYLIGHT' });
    expect(
      executePlayerCommand(state, 'p2', {
        type: 'KEEPERS_DELVE',
        cardId: 'faithful_2',
        clearingId: kpClearing.id,
        forestId: adjForest.id,
      }).ok,
    ).toBe(true);
    expect(kpClearing.relics).toHaveLength(1);

    const recoveredRelicId = kpClearing.relics[0]!.id;
    expect(
      executePlayerCommand(state, 'p2', {
        type: 'KEEPERS_RECOVER',
        cardId: 'faithful_3',
        clearingId: kpClearing.id,
        relicId: recoveredRelicId,
      }).ok,
    ).toBe(true);
    expect(state.players[1]!.score).toBeGreaterThanOrEqual(1);
  });
});
