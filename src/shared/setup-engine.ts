import { BUILDING_NAMES_RU, FACTIONS, FACTION_ORDER, VAGABOND_ROLES } from './constants';
import { buildDeck, buildQuestDeck } from './cards';
import { createInitialBoard } from './maps';
import { nextId, shuffleArray } from './rng';
import { appendLog, drawCards, placeWarriorsOnClearing, recordPhysicalOp } from './state-helpers';
import type {
  ClearingSuit,
  DeckCard,
  FactionId,
  GameState,
  RelicPiece,
  RelicType,
  VagabondItem,
  VagabondRoleId,
} from './types';

export function getEnabledFactionsPool(state: GameState): FactionId[] {
  const exp = state.options.enabledExpansions;
  return FACTION_ORDER.filter((id) => {
    const meta = FACTIONS[id];
    if (meta.expansion === 'base') return true;
    if (meta.expansion === 'riverfolk') return exp.riverfolk;
    if (meta.expansion === 'underworld') return exp.underworld;
    if (meta.expansion === 'marauder') return exp.marauder;
    return false;
  });
}

export function createAdsetPool(
  available: FactionId[],
  playerCount: number,
): { pool: FactionId[]; lockedMilitant: FactionId | null } {
  const poolSize = Math.min(available.length, playerCount + 1);
  const militants = shuffleArray(available.filter((f) => FACTIONS[f].isMilitant));
  if (militants.length === 0) {
    return { pool: shuffleArray(available).slice(0, poolSize), lockedMilitant: null };
  }

  const firstMilitant = militants[0]!;
  let restPool = available.filter((f) => f !== firstMilitant);
  if (playerCount <= 2) {
    // § 16.1.3: In 2-player ADSET, remove all Insurgent factions!
    restPool = restPool.filter((f) => FACTIONS[f].isMilitant);
  }

  const rest = shuffleArray(restPool).slice(0, Math.max(0, poolSize - 1));
  if (!rest.includes('vagabond') && rest.includes('vagabond2')) {
    const idx = rest.indexOf('vagabond2');
    rest[idx] = 'vagabond';
  }

  const pool = shuffleArray([firstMilitant, ...rest]);
  const totalMilitantsInPool = pool.filter((f) => FACTIONS[f].isMilitant);
  const lockedMilitant = totalMilitantsInPool.length === 1 ? totalMilitantsInPool[0]! : null;
  return { pool, lockedMilitant };
}

export function initializeMatchFromLobby(state: GameState): void {
  const activeSeats = state.players;
  const hasSecondVagabond = activeSeats.some((p) => p.faction === 'vagabond2');

  state.board = createInitialBoard(state.options.mapId, hasSecondVagabond);
  state.deck = buildDeck(state.options.deckType, activeSeats.length);
  state.discardPile = [];
  state.availableDominance = [];
  state.itemSupply = { boots: 2, bag: 2, crossbow: 1, hammer: 1, sword: 2, tea: 2, coin: 2 };
  state.coffinMakersWarriors = {};
  const qDeck = buildQuestDeck();
  state.activeQuests = qDeck.splice(0, 3);
  state.questDeck = qDeck;
  state.factions = {};
  state.battle = null;
  state.interrupts = [];
  state.revealedHandsTo = {};
  state.physicalOpsThisTurn = [];
  state.physicalSetupGuideDismissed = false;
  state.winnerFactions = [];
  state.victoryReasonRu = null;
  state.turn = 0;
  state.round = 1;
  state.log = [];

  for (const seat of activeSeats) {
    seat.score = 0;
    seat.dominanceSuit = null;
    seat.coalitionWith = null;
    seat.hand = [];
    seat.craftedCards = [];
    seat.usedPersistentIdsThisTurn = [];
    seat.craftedItems = [];
    seat.riverfolkServices = {
      purchasedThisTurn: 0,
      riverboatsActive: false,
      mercenariesActive: false,
      buyingFinished: false,
    };
  }

  if (state.options.setupMode === 'adset') {
    for (const seat of activeSeats) {
      seat.faction = null;
      for (let i = 0; i < 5; i += 1) {
        const card = state.deck.pop();
        if (card) seat.hand.push(card);
      }
    }
    const { pool, lockedMilitant } = createAdsetPool(getEnabledFactionsPool(state), activeSeats.length);
    state.status = 'setup';
    state.setup = {
      mode: 'adset',
      stage: 'adset_draft_and_place',
      factionPool: pool,
      lockedMilitantFaction: lockedMilitant,
      setupOrderFactions: [],
      currentSetupIndex: activeSeats.length - 1, // Reverse turn order! (§ 16.1.8)
      subStep: 'pick_faction',
      selectedCornerClearings: [],
    };
    appendLog(state, null, `Продвинутая подготовка (ADSET): роздано по 5 карт, открыт пул из ${pool.length} фракций. Выбор идёт с последнего игрока к первому.`, '16.1');
    return;
  }

  // Standard Setup: players already chose factions in lobby -> place in A..K letter order
  for (const seat of activeSeats) {
    if (seat.faction) {
      initFactionBoardAndDefaultSetup(state, seat.faction);
      drawCards(state, seat.faction, 3);
    }
  }
  beginTurnOne(state);
}

export function initFactionBoardAndDefaultSetup(
  state: GameState,
  faction: FactionId,
  preferredCornerId?: number,
  chosenRole?: VagabondRoleId,
): void {
  const corners = Object.values(state.board.clearings).filter((c) => c.isCorner);
  const freeCorners = corners.filter((c) => !state.setup.selectedCornerClearings.includes(c.id));
  const pickFreeCorner = (): number => {
    if (preferredCornerId && freeCorners.some((c) => c.id === preferredCornerId)) {
      return preferredCornerId;
    }
    if (state.setup.selectedCornerClearings.length === 1) {
      const firstCorner = state.board.clearings[state.setup.selectedCornerClearings[0]!];
      if (firstCorner?.oppositeCornerId && freeCorners.some((c) => c.id === firstCorner.oppositeCornerId)) {
        return firstCorner.oppositeCornerId;
      }
    }
    return (freeCorners[0] ?? corners[0])!.id;
  };

  if (faction === 'cats') {
    const cornerId = pickFreeCorner();
    state.setup.selectedCornerClearings.push(cornerId);
    const keepClearing = state.board.clearings[cornerId]!;
    const oppositeId = keepClearing.oppositeCornerId;

    state.factions.cats = {
      woodSupply: 8,
      warriorSupply: 25,
      buildingsPlaced: { sawmill: 1, workshop: 1, recruiter: 1 },
      workshopsUsedClearings: [],
      recruitedThisTurn: false,
      actionsLeft: 3,
      marchSourceClearing: null,
      marchMovesLeft: 0,
      birdsongWoodRemaining: 0,
    };

    keepClearing.tokens.push({ id: nextId('keep'), faction: 'cats', type: 'keep' });
    recordPhysicalOp(state, {
      faction: 'cats',
      kind: 'place_token',
      titleRu: `Положи жетон Цитадели Маркизы в угол №${cornerId}`,
      detailRu: keepClearing.nameRu,
      toClearingId: cornerId,
    });

    for (const c of Object.values(state.board.clearings)) {
      if (c.id === oppositeId) continue;
      placeWarriorsOnClearing(state, 'cats', c.id, 1, 'стартовый гарнизон Маркизы');
    }
    if (state.options.setupMode === 'adset') {
      placeWarriorsOnClearing(state, 'cats', cornerId, 1, 'бонус ADSET у Цитадели');
    }

    const adjIds = [
      cornerId,
      ...state.board.paths
        .filter((p) => !p.closed && (p.from === cornerId || p.to === cornerId))
        .map((p) => (p.from === cornerId ? p.to : p.from)),
    ];
    const startBuildings: Array<'sawmill' | 'workshop' | 'recruiter'> = [
      'sawmill',
      'workshop',
      'recruiter',
    ];
    for (const bType of startBuildings) {
      const target = adjIds
        .map((id) => state.board.clearings[id]!)
        .find((cl) => cl.buildings.length < cl.buildingSlots);
      if (target) {
        target.buildings.push({ id: nextId(bType), faction: 'cats', type: bType });
        recordPhysicalOp(state, {
          faction: 'cats',
          kind: 'place_building',
          titleRu: `Поставь стартовое здание «${BUILDING_NAMES_RU[bType]}» Маркизы на поляну №${target.id}`,
          detailRu: target.nameRu,
          toClearingId: target.id,
        });
      }
    }
  } else if (faction === 'eyrie') {
    const cornerId = pickFreeCorner();
    state.setup.selectedCornerClearings.push(cornerId);
    const startC = state.board.clearings[cornerId]!;

    const vizier1: DeckCard = {
      id: 'vizier_1',
      effectId: 'loyal_vizier',
      nameRu: 'Верный визирь',
      suit: 'bird',
      kind: 'persistent',
      craftCost: [],
      textRu: 'Неотъемлемая птичья карта Указа лидера.',
      lawRef: '7.3',
    };
    const vizier2: DeckCard = { ...vizier1, id: 'vizier_2' };

    state.factions.eyrie = {
      warriorSupply: 20,
      roostsPlaced: 1,
      leader: 'charismatic',
      availableLeaders: ['builder', 'charismatic', 'commander', 'despot'],
      decree: { recruit: [vizier1], move: [], battle: [vizier2], build: [] },
      addedToDecreeThisTurn: 0,
      birdAddedToDecreeThisTurn: false,
      decreeColumnIndex: 0,
      usedDecreeCardIds: [],
      roostsUsedClearings: [],
      craftedThisTurn: false,
    };

    startC.buildings.push({ id: nextId('roost'), faction: 'eyrie', type: 'roost' });
    recordPhysicalOp(state, {
      faction: 'eyrie',
      kind: 'place_building',
      titleRu: `Поставь стартовое Гнездо Династий в угол №${cornerId}`,
      detailRu: startC.nameRu,
      toClearingId: cornerId,
    });
    placeWarriorsOnClearing(state, 'eyrie', cornerId, 6, 'стартовая гвардия Династий');
  } else if (faction === 'alliance') {
    state.factions.alliance = {
      warriorSupply: 10,
      officers: 0,
      supporters: [],
      sympathyPlaced: 0,
      basesBuilt: { fox: false, rabbit: false, mouse: false },
      sympathyUsedClearings: [],
      militaryOpsLeft: 0,
      birdsongStep: 'revolt',
    };
    for (let i = 0; i < 3; i += 1) {
      const c = state.deck.pop();
      if (c) state.factions.alliance.supporters.push(c);
    }
  } else if (faction === 'vagabond' || faction === 'vagabond2') {
    const usedRoles = new Set<VagabondRoleId>();
    if (state.factions.vagabond) usedRoles.add(state.factions.vagabond.role);
    if (state.factions.vagabond2) usedRoles.add(state.factions.vagabond2.role);

    const rolePool = (Object.keys(VAGABOND_ROLES) as VagabondRoleId[]).filter((r) => {
      if (usedRoles.has(r)) return false;
      const def = VAGABOND_ROLES[r];
      if (def.expansion === 'riverfolk' && !state.options.enabledExpansions.riverfolk) return false;
      if (def.expansion === 'vagabondPack' && !state.options.enabledExpansions.vagabondPack) return false;
      return true;
    });
    const role: VagabondRoleId =
      chosenRole && rolePool.includes(chosenRole) ? chosenRole : (rolePool[0] ?? 'thief');

    const firstForestId = Object.keys(state.board.forests)[0] ?? 'f1';
    const items: VagabondItem[] = VAGABOND_ROLES[role].startingItems.map((type) => ({
      id: nextId('vitem'),
      type,
      exhausted: false,
      damaged: false,
      onTrack: type === 'tea' || type === 'coin' || type === 'bag',
    }));

    const relations: Partial<Record<FactionId, 'indifferent'>> = {};
    for (const p of state.players) {
      if (p.faction && p.faction !== 'vagabond' && p.faction !== 'vagabond2') {
        relations[p.faction] = 'indifferent';
      }
    }

    state.factions[faction] = {
      role,
      location: { kind: 'forest', forestId: firstForestId },
      items,
      relations,
      aidCountThisTurn: {},
      slippedThisTurn: false,
      improvisedThisTurn: false,
      questsCompleted: { fox: 0, rabbit: 0, mouse: 0 },
    };
    recordPhysicalOp(state, {
      faction,
      kind: 'move_vagabond',
      titleRu: `Поставь фишку ${FACTIONS[faction].shortRu} (${VAGABOND_ROLES[role].nameRu}) в лес «${state.board.forests[firstForestId]?.nameRu ?? firstForestId}»`,
      detailRu: 'Стартовая позиция Бродяги в лесу',
      forestId: firstForestId,
    });
  } else if (faction === 'riverfolk') {
    state.factions.riverfolk = {
      warriorSupply: 15,
      prices: { handCard: 2, riverboats: 2, mercenaries: 2 },
      payments: [],
      funds: [],
      committed: [],
      tradepostsPlaced: { fox: 0, rabbit: 0, mouse: 0 },
      tradepostsDestroyed: { fox: 0, rabbit: 0, mouse: 0 },
      emptyTracksUsedForCraft: { fox: 0, rabbit: 0, mouse: 0 },
      eveningPricesSet: false,
    };
    state.factions.riverfolk.warriorSupply -= 3;
    state.factions.riverfolk.payments.push('riverfolk', 'riverfolk', 'riverfolk');

    const riverClearingIds = Array.from(
      new Set(state.board.rivers.flatMap((r) => [r.from, r.to])),
    );
    for (let i = 0; i < 4; i += 1) {
      const targetId = riverClearingIds[i % Math.max(1, riverClearingIds.length)] ?? 4;
      placeWarriorsOnClearing(state, 'riverfolk', targetId, 1, 'стартовый речной патруль Выдр');
    }
  } else if (faction === 'lizards') {
    const cornerId = pickFreeCorner();
    state.setup.selectedCornerClearings.push(cornerId);
    const startC = state.board.clearings[cornerId]!;
    const gardenType = `garden_${startC.suit}` as const;

    state.factions.lizards = {
      warriorSupply: 25,
      acolyteCount: state.options.setupMode === 'adset' ? 2 : 0,
      outcastSuit: startC.suit,
      hatedOutcast: false,
      gardensPlaced: {
        fox: startC.suit === 'fox' ? 1 : 0,
        rabbit: startC.suit === 'rabbit' ? 1 : 0,
        mouse: startC.suit === 'mouse' ? 1 : 0,
      },
      lostSouls: [],
      revealedCards: [],
      scoredSuitsThisTurn: { fox: false, rabbit: false, mouse: false },
      gardensUsedClearings: [],
    };

    startC.buildings.push({ id: nextId('garden'), faction: 'lizards', type: gardenType });
    recordPhysicalOp(state, {
      faction: 'lizards',
      kind: 'place_building',
      titleRu: `Поставь Сад Ящеров в угол №${cornerId}`,
      detailRu: startC.nameRu,
      toClearingId: cornerId,
    });
    placeWarriorsOnClearing(state, 'lizards', cornerId, 4, 'стартовая стража Сада');

    const adj = state.board.paths
      .filter((p) => !p.closed && (p.from === cornerId || p.to === cornerId))
      .map((p) => (p.from === cornerId ? p.to : p.from));
    for (const nId of adj) {
      placeWarriorsOnClearing(state, 'lizards', nId, 1, 'паломник Культа');
    }
  } else if (faction === 'duchy') {
    const cornerId = pickFreeCorner();
    state.setup.selectedCornerClearings.push(cornerId);
    const startC = state.board.clearings[cornerId]!;

    state.factions.duchy = {
      warriorSupply: 20,
      burrowWarriors: 0,
      buildingsPlaced: { citadel: 0, market: 0 },
      tunnelsPlaced: 1,
      ministersSwayed: [],
      ministersUsedThisTurn: [],
      crownsAvailable: { squire: 3, noble: 3, lord: 3 },
      revealedCards: [],
      assemblyActionsLeft: 2,
      swayedThisTurn: false,
      buildingsUsedIds: [],
      dayStage: 'craft_and_assembly',
    };

    startC.tokens.push({ id: nextId('tunnel'), faction: 'duchy', type: 'tunnel' });
    recordPhysicalOp(state, {
      faction: 'duchy',
      kind: 'place_token',
      titleRu: `Положи жетон Туннеля Герцогства в угол №${cornerId} и поставь рядом Нору`,
      detailRu: startC.nameRu,
      toClearingId: cornerId,
    });
    placeWarriorsOnClearing(state, 'duchy', cornerId, 2, 'стартовый гарнизон у Туннеля');

    const adj = state.board.paths
      .filter((p) => !p.closed && (p.from === cornerId || p.to === cornerId))
      .map((p) => (p.from === cornerId ? p.to : p.from));
    for (const nId of adj) {
      placeWarriorsOnClearing(state, 'duchy', nId, 2, 'авангард Герцогства');
    }
  } else if (faction === 'corvids') {
    state.factions.corvids = {
      warriorSupply: 15,
      plotReserve: { bomb: 2, snare: 2, extortion: 2, raid: 2 },
      recruitedThisTurn: false,
      actionsLeft: 3,
      plotsPlacedThisTurn: 0,
      plotsUsedIds: [],
      birdsongStage: 'craft',
      eveningExertUsed: false,
    };

    for (const suit of ['fox', 'rabbit', 'mouse'] as ClearingSuit[]) {
      const target = Object.values(state.board.clearings).find(
        (c) => c.suit === suit && !c.tokens.some((t) => t.type === 'keep'),
      );
      if (target) {
        placeWarriorsOnClearing(state, 'corvids', target.id, 1, `агент Ворон (${suit})`);
      }
    }
  } else if (faction === 'hundreds') {
    const cornerId = pickFreeCorner();
    state.setup.selectedCornerClearings.push(cornerId);
    const startC = state.board.clearings[cornerId]!;

    state.factions.hundreds = {
      warriorSupply: 20,
      warlordOnBoard: true,
      strongholdsPlaced: 1,
      mobsPlaced: 0,
      mood: 'stubborn',
      hoardItems: [],
      commandLeft: 1,
      prowessLeft: 1,
      advanceState: 'ready',
      strongholdsUsedClearings: [],
      birdsongStage: 'raze',
      dayStage: 'craft',
      jubilantRollsLeft: 0,
    };

    startC.warlord = true;
    startC.buildings.push({ id: nextId('stronghold'), faction: 'hundreds', type: 'stronghold' });
    recordPhysicalOp(state, {
      faction: 'hundreds',
      kind: 'place_warlord',
      titleRu: `Поставь Полководца и Крепость Сотни в угол №${cornerId}`,
      detailRu: startC.nameRu,
      toClearingId: cornerId,
    });
    placeWarriorsOnClearing(state, 'hundreds', cornerId, 4, 'гвардия Полководца');
  } else if (faction === 'keepers') {
    const cornerId = pickFreeCorner();
    state.setup.selectedCornerClearings.push(cornerId);

    const makeFaithful = (idx: number, colName: string): DeckCard => ({
      id: `faithful_${idx}`,
      effectId: 'faithful_retainer',
      nameRu: `Верный спутник (${colName})`,
      suit: 'bird',
      kind: 'persistent',
      craftCost: [],
      textRu: 'Базовая карта свиты Хранителей (не сбрасывается при провале проверки полян, но тратит действие).',
      lawRef: '15.3',
    });

    state.factions.keepers = {
      warriorSupply: 15,
      retinue: {
        move: [makeFaithful(1, 'Движение')],
        battle_delve: [makeFaithful(2, 'Бой и поиск')],
        move_recover: [makeFaithful(3, 'Возврат')],
      },
      retinueColumnIndex: 0,
      usedRetinueCardIds: [],
      waystationsAvailable: ['figure_tablet', 'tablet_jewelry', 'jewelry_figure'],
      encampedClearings: [],
      decampedClearings: [],
      recoveredBoard: {
        figure: [null, null, null, null],
        tablet: [null, null, null, null],
        jewelry: [null, null, null, null],
      },
      stationsUsedIds: [],
      birdsongStage: 'encamp',
      eveningStage: 'live_off_land',
    };

    placeWarriorsOnClearing(state, 'keepers', cornerId, 4, 'стартовый отряд Хранителей');
    const adj = state.board.paths
      .filter((p) => !p.closed && (p.from === cornerId || p.to === cornerId))
      .map((p) => (p.from === cornerId ? p.to : p.from));
    if (adj[0]) {
      placeWarriorsOnClearing(state, 'keepers', adj[0], 4, 'второй отряд Хранителей');
    }

    // Seed 12 Relics across forests (§ 15.3.2)
    const values: Array<1 | 2 | 3> = [1, 2, 2, 3];
    const allRelics: RelicPiece[] = [];
    for (const rType of ['figure', 'tablet', 'jewelry'] as RelicType[]) {
      values.forEach((v, idx) => {
        allRelics.push({
          id: `relic_${rType}_${idx}`,
          relicType: rType,
          value: v,
          revealed: false,
        });
      });
    }
    const shuffledRelics = shuffleArray(allRelics);
    const forestList = Object.values(state.board.forests);
    shuffledRelics.forEach((rel, idx) => {
      const targetForest = forestList[idx % forestList.length];
      if (targetForest) targetForest.relics.push(rel);
    });
  }

  for (const vf of ['vagabond', 'vagabond2'] as const) {
    const vag = state.factions[vf];
    if (vag && faction !== 'vagabond' && faction !== 'vagabond2') {
      vag.relations[faction] ??= 'indifferent';
    }
  }
}

export function beginTurnOne(state: GameState): void {
  if (state.setup.mode === 'adset') {
    state.deck = shuffleArray(state.deck);
    if (state.factions.vagabond && state.factions.vagabond2) {
      const extraItems = shuffleArray(['bag', 'boots', 'hammer', 'sword'] as const);
      const ruinBuildings = Object.values(state.board.clearings)
        .flatMap((c) => c.buildings)
        .filter((b) => b.type === 'ruin');
      ruinBuildings.forEach((ruin, idx) => {
        if ((ruin.ruinItems?.length ?? 0) < 2 && extraItems[idx]) {
          ruin.ruinItems = [...(ruin.ruinItems ?? []), extraItems[idx]!];
          ruin.ruinCount = ruin.ruinItems.length;
        }
      });
    }
  }
  state.status = 'playing';
  state.setup.stage = 'complete';
  state.turn = 1;
  state.round = 1;
  const firstSeat = state.players[0]!;
  state.activeFaction = firstSeat.faction;
  state.phase = 'birdsong';
  state.turnStartedAt = Date.now();
  appendLog(
    state,
    state.activeFaction,
    `Партия началась! Ход 1 · Утро фракции ${state.activeFaction ? FACTIONS[state.activeFaction].nameRu : ''}.`,
    '1.4',
  );
}
