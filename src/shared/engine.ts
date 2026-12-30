import { FACTIONS } from './constants';
import { getClearingRuler, getPlayerByFaction, hasPersistentEffect } from './board-rules';
import { createInitialBoard } from './maps';
import { initializeMatchFromLobby } from './setup-engine';
import {
  adjustFactionSupplyWarriors,
  appendLog,
  awardVictoryPoints,
  checkDominanceWinAtBirdsong,
} from './state-helpers';
import { applySharedCardOrMapCommand, getSharedCardAndMapActions } from './card-effects';
import {
  getBattleActions,
  getInterruptActions,
  getSetupPhaseActions,
  handleBattleCommand,
  handleInterruptCommand,
  handleSetupCommand,
} from './interrupts';
import { applyAllianceCommand, getAllianceActions } from './factions/alliance';
import { applyCatsCommand, getCatsActions } from './factions/cats';
import {
  applyCorvidsCommand,
  applyCorvidsExposure,
  getCorvidsActions,
  getExposureActionsForEnemy,
} from './factions/corvids';
import { applyDuchyCommand, getDuchyActions } from './factions/duchy';
import { applyEyrieCommand, getEyrieActions } from './factions/eyrie';
import { applyHundredsCommand, getHundredsActions } from './factions/hundreds';
import { applyKeepersCommand, getKeepersActions } from './factions/keepers';
import {
  applyLizardsCommand,
  getLizardsActions,
  resolveLizardsLostSoulsOnBirdsongStart,
} from './factions/lizards';
import {
  applyRiverfolkCommand,
  applyRiverfolkServicePurchase,
  getRiverfolkActions,
  getRiverfolkServiceActionsForBuyer,
} from './factions/riverfolk';
import { applyVagabondCommand, getVagabondActions } from './factions/vagabond';
import type { ActionChoice, FactionId, GameCommand, GameState } from './types';

export function createInitialRoomState(
  roomCode: string,
  hostPlayerId: string,
  hostName: string,
): GameState {
  return {
    roomCode,
    status: 'lobby',
    options: {
      mapId: 'autumn',
      deckType: 'exiles',
      setupMode: 'standard',
      tableMode: 'digital',
      turnTimerSeconds: 0,
      ambushWindowSeconds: 7,
      enabledExpansions: {
        riverfolk: true,
        underworld: true,
        marauder: true,
        vagabondPack: true,
        exilesDeck: true,
      },
    },
    players: [
      {
        seatIndex: 0,
        playerId: hostPlayerId,
        name: hostName,
        connected: true,
        isHost: true,
        faction: 'cats',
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
      },
    ],
    turn: 0,
    round: 0,
    activeFaction: null,
    phase: 'birdsong',
    turnStartedAt: Date.now(),
    winnerFactions: [],
    victoryReasonRu: null,
    board: createInitialBoard('autumn', false),
    deck: [],
    discardPile: [],
    availableDominance: [],
    itemSupply: { boots: 2, bag: 2, crossbow: 1, hammer: 1, sword: 2, tea: 2, coin: 2 },
    coffinMakersWarriors: {},
    activeQuests: [],
    questDeck: [],
    factions: {},
    setup: {
      mode: 'standard',
      stage: 'choose_factions',
      factionPool: [],
      lockedMilitantFaction: null,
      setupOrderFactions: [],
      currentSetupIndex: 0,
      subStep: '',
      selectedCornerClearings: [],
    },
    battle: null,
    interrupts: [],
    revealedHandsTo: {},
    physicalOpsThisTurn: [],
    physicalSetupGuideDismissed: false,
    log: [],
  };
}

export function getActionsForPlayer(state: GameState, playerId: string): ActionChoice[] {
  if (state.status === 'finished' || state.status === 'lobby') return [];

  const seat = state.players.find((p) => p.playerId === playerId);
  if (!seat) return [];

  // 1. ADSET Setup Phase
  if (state.status === 'setup') {
    return getSetupPhaseActions(state, seat.seatIndex);
  }

  const viewerFaction = seat.faction;
  if (!viewerFaction) return [];

  // 2. Pending Interrupts (Field Hospital, Outrage choice, Price of Failure, Discard to 5)
  if (state.interrupts.length > 0) {
    return getInterruptActions(state, viewerFaction);
  }

  // 3. Active Battle Prompts (Bluff-Protected Ambush, Counter-Ambush, Pre-Roll, Hit Assignment)
  if (state.battle) {
    return getBattleActions(state, viewerFaction);
  }

  // 4. Normal Active Turn Actions
  if (state.activeFaction !== viewerFaction) return [];

  const actions: ActionChoice[] = [];
  actions.push(...getRiverfolkServiceActionsForBuyer(state, viewerFaction));
  actions.push(...getExposureActionsForEnemy(state, viewerFaction));
  actions.push(...getSharedCardAndMapActions(state, viewerFaction));

  switch (viewerFaction) {
    case 'cats':
      actions.push(...getCatsActions(state));
      break;
    case 'eyrie':
      actions.push(...getEyrieActions(state));
      break;
    case 'alliance':
      actions.push(...getAllianceActions(state));
      break;
    case 'vagabond':
    case 'vagabond2':
      actions.push(...getVagabondActions(state, viewerFaction));
      break;
    case 'riverfolk':
      actions.push(...getRiverfolkActions(state));
      break;
    case 'lizards':
      actions.push(...getLizardsActions(state));
      break;
    case 'duchy':
      actions.push(...getDuchyActions(state));
      break;
    case 'corvids':
      actions.push(...getCorvidsActions(state));
      break;
    case 'hundreds':
      actions.push(...getHundredsActions(state));
      break;
    case 'keepers':
      actions.push(...getKeepersActions(state));
      break;
  }

  return actions;
}

const RANDOM_OR_SECRET_COMMAND_TYPES = new Set<string>([
  'BATTLE_ROLL',
  'BATTLE_AMBUSH_DECISION',
  'BATTLE_COUNTER_AMBUSH',
  'CATS_EVENING_FINISH',
  'EYRIE_EMERGENCY_DRAW',
  'EYRIE_EVENING_FINISH',
  'ALLIANCE_EVENING_FINISH',
  'VAGABOND_EXPLORE',
  'VAGABOND_ROLE_SPECIAL',
  'VAGABOND_EVENING_FINISH',
  'RIVERFOLK_DRAW',
  'LIZARDS_EVENING_FINISH',
  'DUCHY_EVENING_FINISH',
  'CORVIDS_FLIP',
  'CORVIDS_EXPOSURE',
  'CORVIDS_EVENING_FINISH',
  'HUNDREDS_RAZE_AND_RECRUIT',
  'HUNDREDS_EVENING_FINISH',
  'KEEPERS_DELVE',
  'KEEPERS_EVENING_FINISH',
  'USE_PERSISTENT',
]);

export function executePlayerCommand(
  state: GameState,
  playerId: string,
  cmd: GameCommand,
): { ok: boolean; isRandomOrSecret: boolean; errorRu?: string } {
  const seat = state.players.find((p) => p.playerId === playerId);
  if (!seat) return { ok: false, isRandomOrSecret: false, errorRu: 'Игрок не найден за столом.' };

  if (cmd.type === 'TOGGLE_PHYSICAL_OP_CHECK' && cmd.pieceId) {
    const op = state.physicalOpsThisTurn.find((o) => o.id === cmd.pieceId);
    if (!op) return { ok: false, isRandomOrSecret: false };
    op.checked = !op.checked;
    return { ok: true, isRandomOrSecret: false };
  }

  if (cmd.type === 'DISMISS_PHYSICAL_SETUP_GUIDE') {
    state.physicalSetupGuideDismissed = true;
    return { ok: true, isRandomOrSecret: false };
  }

  // ADSET Setup commands
  if (state.status === 'setup') {
    const ok = handleSetupCommand(state, seat.seatIndex, cmd);
    return { ok, isRandomOrSecret: true };
  }

  const faction = seat.faction;
  if (!faction || state.status !== 'playing') {
    return { ok: false, isRandomOrSecret: false, errorRu: 'Партия не активна.' };
  }

  // Interrupt resolution
  if (state.interrupts.length > 0) {
    const ok = handleInterruptCommand(state, faction, cmd, advanceTurnToNextPlayer);
    return { ok, isRandomOrSecret: false };
  }

  // Active Battle commands
  if (state.battle) {
    const ok = handleBattleCommand(state, faction, cmd);
    return { ok, isRandomOrSecret: RANDOM_OR_SECRET_COMMAND_TYPES.has(cmd.type) };
  }

  if (state.activeFaction !== faction) {
    return { ok: false, isRandomOrSecret: false, errorRu: 'Сейчас ход другой фракции.' };
  }

  let ok = false;
  if (cmd.type === 'BUY_RIVERFOLK_SERVICE') {
    ok = applyRiverfolkServicePurchase(state, faction, cmd);
  } else if (cmd.type === 'CORVIDS_EXPOSURE') {
    ok = applyCorvidsExposure(state, faction, cmd);
  } else if (
    cmd.type === 'CLEAR_MOUNTAIN_PATH' ||
    cmd.type === 'CLAIM_DOMINANCE' ||
    cmd.type === 'ACTIVATE_DOMINANCE' ||
    cmd.type === 'USE_PERSISTENT'
  ) {
    ok = applySharedCardOrMapCommand(state, faction, cmd);
  } else {
    switch (faction) {
      case 'cats':
        ok = applyCatsCommand(state, cmd);
        break;
      case 'eyrie':
        ok = applyEyrieCommand(state, cmd);
        break;
      case 'alliance':
        ok = applyAllianceCommand(state, cmd);
        break;
      case 'vagabond':
      case 'vagabond2':
        ok = applyVagabondCommand(state, faction, cmd);
        break;
      case 'riverfolk':
        ok = applyRiverfolkCommand(state, cmd);
        break;
      case 'lizards':
        ok = applyLizardsCommand(state, cmd);
        break;
      case 'duchy':
        ok = applyDuchyCommand(state, cmd);
        break;
      case 'corvids':
        ok = applyCorvidsCommand(state, cmd);
        break;
      case 'hundreds':
        ok = applyHundredsCommand(state, cmd);
        break;
      case 'keepers':
        ok = applyKeepersCommand(state, cmd);
        break;
    }
  }

  if (!ok) {
    return { ok: false, isRandomOrSecret: false, errorRu: 'Действие недоступно по правилам.' };
  }

  if (cmd.type.endsWith('_EVENING_FINISH') && (state.status as string) !== 'finished') {
    finalizeCurrentTurnOrQueueDiscard(state, faction);
  }

  return { ok: true, isRandomOrSecret: RANDOM_OR_SECRET_COMMAND_TYPES.has(cmd.type) };
}

function finalizeCurrentTurnOrQueueDiscard(state: GameState, faction: FactionId): void {
  // Mountain Tower Pass scoring at end of Evening (+1 VP! § 16.2)
  if (state.board.towerClearingId) {
    if (getClearingRuler(state, state.board.towerClearingId).ruler === faction) {
      awardVictoryPoints(state, faction, 1, 'контроль Башни перевала на конец Вечера', '16.2');
      if (state.status === 'finished') return;
    }
  }

  const player = getPlayerByFaction(state, faction);
  if (player && player.hand.length > 5) {
    state.interrupts.push({ kind: 'discard_to_limit', faction, limit: 5 });
    return;
  }

  advanceTurnToNextPlayer(state);
}

export function advanceTurnToNextPlayer(state: GameState): void {
  if (state.status !== 'playing') return;

  const currIdx = state.players.findIndex((p) => p.faction === state.activeFaction);
  const nextIdx = (currIdx + 1) % state.players.length;
  if (nextIdx === 0) {
    state.round += 1;
  }
  state.turn += 1;
  const nextSeat = state.players[nextIdx]!;
  const nextFaction = nextSeat.faction!;

  state.activeFaction = nextFaction;
  state.phase = 'birdsong';
  state.turnStartedAt = Date.now();
  state.board.ferryUsedByThisTurn = [];
  state.revealedHandsTo = {};
  state.physicalOpsThisTurn = [];

  nextSeat.usedPersistentIdsThisTurn = [];
  nextSeat.riverfolkServices = {
    purchasedThisTurn: 0,
    riverboatsActive: false,
    mercenariesActive: false,
    buyingFinished: false,
  };

  resetFactionTurnCounters(state, nextFaction);

  // Coffin Makers Birdsong scoring & return (§ 4.1)
  if (hasPersistentEffect(state, nextFaction, 'coffin_makers')) {
    const totalCoffin = Object.values(state.coffinMakersWarriors).reduce((s, n) => (s ?? 0) + (n ?? 0), 0) ?? 0;
    const vp = Math.floor(totalCoffin / 5);
    if (vp > 0) awardVictoryPoints(state, nextFaction, vp, 'Гробовщики', '4.1');
    for (const [fKey, cnt] of Object.entries(state.coffinMakersWarriors)) {
      if (cnt && cnt > 0) adjustFactionSupplyWarriors(state, fKey as FactionId, cnt);
    }
    state.coffinMakersWarriors = {};
  }

  if (checkDominanceWinAtBirdsong(state, nextFaction)) {
    return;
  }

  if (nextFaction === 'lizards') {
    resolveLizardsLostSoulsOnBirdsongStart(state);
  }

  appendLog(state, nextFaction, `Ход ${state.turn} (Раунд ${state.round}) · Утро фракции ${FACTIONS[nextFaction].nameRu}.`, '1.4');
}

function resetFactionTurnCounters(state: GameState, faction: FactionId): void {
  if (faction === 'cats' && state.factions.cats) {
    state.factions.cats.actionsLeft = 3;
    state.factions.cats.recruitedThisTurn = false;
    state.factions.cats.workshopsUsedClearings = [];
    state.factions.cats.marchMovesLeft = 0;
  } else if (faction === 'eyrie' && state.factions.eyrie) {
    state.factions.eyrie.addedToDecreeThisTurn = 0;
    state.factions.eyrie.birdAddedToDecreeThisTurn = false;
    state.factions.eyrie.decreeColumnIndex = 0;
    state.factions.eyrie.usedDecreeCardIds = [];
    state.factions.eyrie.roostsUsedClearings = [];
    state.factions.eyrie.craftedThisTurn = false;
  } else if (faction === 'alliance' && state.factions.alliance) {
    state.factions.alliance.birdsongStep = 'revolt';
    state.factions.alliance.sympathyUsedClearings = [];
    state.factions.alliance.militaryOpsLeft = 0;
  } else if ((faction === 'vagabond' || faction === 'vagabond2') && state.factions[faction]) {
    state.factions[faction]!.slippedThisTurn = false;
    state.factions[faction]!.improvisedThisTurn = false;
    state.factions[faction]!.aidCountThisTurn = {};
  } else if (faction === 'riverfolk' && state.factions.riverfolk) {
    state.factions.riverfolk.emptyTracksUsedForCraft = { fox: 0, rabbit: 0, mouse: 0 };
  } else if (faction === 'lizards' && state.factions.lizards) {
    state.factions.lizards.scoredSuitsThisTurn = { fox: false, rabbit: false, mouse: false };
    state.factions.lizards.gardensUsedClearings = [];
  } else if (faction === 'duchy' && state.factions.duchy) {
    state.factions.duchy.assemblyActionsLeft = 2;
    state.factions.duchy.ministersUsedThisTurn = [];
    state.factions.duchy.swayedThisTurn = false;
    state.factions.duchy.buildingsUsedIds = [];
  } else if (faction === 'corvids' && state.factions.corvids) {
    state.factions.corvids.recruitedThisTurn = false;
    state.factions.corvids.actionsLeft = 3;
    state.factions.corvids.plotsPlacedThisTurn = 0;
    state.factions.corvids.plotsUsedIds = [];
    state.factions.corvids.eveningExertUsed = false;
  } else if (faction === 'hundreds' && state.factions.hundreds) {
    state.factions.hundreds.birdsongStage = 'raze';
    state.factions.hundreds.strongholdsUsedClearings = [];
  } else if (faction === 'keepers' && state.factions.keepers) {
    state.factions.keepers.encampedClearings = [];
    state.factions.keepers.decampedClearings = [];
    state.factions.keepers.stationsUsedIds = [];
    state.factions.keepers.retinueColumnIndex = 0;
    state.factions.keepers.usedRetinueCardIds = [];
  }
}

export { initializeMatchFromLobby };
