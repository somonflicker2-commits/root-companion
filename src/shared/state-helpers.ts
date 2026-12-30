import {
  BUILDING_NAMES_RU,
  CORVID_PLOT_NAMES_RU,
  DUCHY_MINISTERS,
  FACTIONS,
  RELIC_NAMES_RU,
  SUIT_NAMES_RU,
  TOKEN_NAMES_RU,
} from './constants';
import {
  getClearingRuler,
  getPlayerByFaction,
  isClearingBlockedForPlacement,
} from './board-rules';
import { nextId, randomInt, shuffleArray } from './rng';
import type {
  BuildingType,
  ClearingSuit,
  DeckCard,
  DuchyRank,
  FactionId,
  GameState,
  PhysicalOpKind,
  TokenType,
} from './types';

export function appendLog(
  state: GameState,
  faction: FactionId | null,
  textRu: string,
  lawRef?: string,
): void {
  state.log.unshift({
    id: nextId('log'),
    timestamp: Date.now(),
    turn: state.turn,
    faction,
    textRu,
    lawRef,
  });
  if (state.log.length > 160) {
    state.log.length = 160;
  }
}

export function recordPhysicalOp(
  state: GameState,
  params: {
    faction: FactionId;
    kind: PhysicalOpKind;
    titleRu: string;
    detailRu: string;
    fromClearingId?: number;
    toClearingId?: number;
    forestId?: string;
    count?: number;
    pieceLabelRu?: string;
  },
): void {
  state.physicalOpsThisTurn.push({
    id: nextId('phys'),
    turn: state.turn,
    faction: params.faction,
    kind: params.kind,
    titleRu: params.titleRu,
    detailRu: params.detailRu,
    fromClearingId: params.fromClearingId,
    toClearingId: params.toClearingId,
    forestId: params.forestId,
    count: params.count,
    pieceLabelRu: params.pieceLabelRu,
    checked: false,
  });
}

export function drawCards(state: GameState, faction: FactionId, count: number): DeckCard[] {
  const player = getPlayerByFaction(state, faction);
  if (!player || count <= 0) return [];
  const drawn: DeckCard[] = [];
  for (let i = 0; i < count; i += 1) {
    if (state.deck.length === 0 && state.discardPile.length > 0) {
      state.deck = shuffleArray(state.discardPile.splice(0));
      appendLog(state, null, 'Сброс перемешан в новую колоду добора.', '2.1');
    }
    const card = state.deck.pop();
    if (!card) break;
    player.hand.push(card);
    drawn.push(card);
  }
  return drawn;
}

export function routeDiscardedCard(state: GameState, card: DeckCard): void {
  if (card.kind === 'dominance') {
    state.availableDominance.push(card);
    return;
  }
  if (state.factions.lizards) {
    state.factions.lizards.lostSouls.push(card);
    return;
  }
  state.discardPile.push(card);
}

export function awardVictoryPoints(
  state: GameState,
  faction: FactionId,
  points: number,
  reasonRu: string,
  lawRef = '3.1',
): void {
  if (points === 0 || state.status === 'finished') return;
  const player = getPlayerByFaction(state, faction);
  if (!player) return;
  if (player.dominanceSuit !== null || player.coalitionWith !== null) {
    return;
  }
  player.score = Math.max(0, player.score + points);
  const sign = points > 0 ? `+${points}` : `${points}`;
  appendLog(state, faction, `${FACTIONS[faction].shortRu}: ${sign} ПО (${reasonRu}) → ${player.score} ПО.`, lawRef);

  if (player.score >= 30) {
    const winners: FactionId[] = [faction];
    for (const p of state.players) {
      if (p.faction && p.coalitionWith === faction && !winners.includes(p.faction)) {
        winners.push(p.faction);
      }
    }
    state.winnerFactions = winners;
    state.status = 'finished';
    state.victoryReasonRu = `${ winners.map((f) => FACTIONS[f].nameRu).join(' и ') } побеждает, набрав ${player.score} ПО!`;
    appendLog(state, faction, state.victoryReasonRu, '3.1');
  }
}

export function checkDominanceWinAtBirdsong(state: GameState, faction: FactionId): boolean {
  const player = getPlayerByFaction(state, faction);
  if (!player || !player.dominanceSuit) return false;

  let won = false;
  if (player.dominanceSuit === 'bird') {
    const ruledCorners = Object.values(state.board.clearings).filter(
      (c) => c.isCorner && getClearingRuler(state, c.id).ruler === faction,
    );
    won = ruledCorners.some((c) =>
      ruledCorners.some((other) => other.id === c.oppositeCornerId),
    );
  } else {
    const targetSuit = player.dominanceSuit;
    const ruledCount = Object.values(state.board.clearings).filter(
      (c) => c.suit === targetSuit && getClearingRuler(state, c.id).ruler === faction,
    ).length;
    won = ruledCount >= 3;
  }

  if (won) {
    const winners: FactionId[] = [faction];
    for (const p of state.players) {
      if (p.faction && p.coalitionWith === faction) {
        winners.push(p.faction);
      }
    }
    state.winnerFactions = winners;
    state.status = 'finished';
    state.victoryReasonRu = `${winners.map((f) => FACTIONS[f].nameRu).join(' и ')} побеждает по карте Превосходства (${SUIT_NAMES_RU[player.dominanceSuit]})!`;
    appendLog(state, faction, state.victoryReasonRu, '3.3.2');
  }
  return won;
}

export function triggerOutrageIfApplicable(
  state: GameState,
  offender: FactionId,
  clearingId: number,
  reason: 'enter' | 'remove_sympathy',
): void {
  if (offender === 'alliance' || !state.factions.alliance) return;
  const clearing = state.board.clearings[clearingId];
  if (!clearing) return;

  if (reason === 'enter') {
    const hasSympathy = clearing.tokens.some((t) => t.type === 'sympathy');
    if (!hasSympathy) return;
  }

  const offenderSeat = getPlayerByFaction(state, offender);
  const allianceState = state.factions.alliance;
  if (!offenderSeat) return;

  const matchingCards = offenderSeat.hand.filter(
    (c) => c.suit === clearing.suit || c.suit === 'bird',
  );

  const canAddSupporter = (card: DeckCard): void => {
    const hasAnyBase = Object.values(allianceState.basesBuilt).some(Boolean);
    if (!hasAnyBase && allianceState.supporters.length >= 5) {
      routeDiscardedCard(state, card);
      appendLog(
        state,
        'alliance',
        `Возмущение на поляне №${clearingId}: стопка сторонников полна (лимит 5 без баз), карта ушла в сброс.`,
        '8.2.6',
      );
    } else {
      allianceState.supporters.push(card);
    }
  };

  if (matchingCards.length === 0) {
    const list = (state.revealedHandsTo.alliance ??= []);
    if (!list.includes(offender)) list.push(offender);
    if (state.deck.length === 0 && state.discardPile.length > 0) {
      state.deck = shuffleArray(state.discardPile.splice(0));
    }
    const top = state.deck.pop();
    if (top) canAddSupporter(top);
    appendLog(
      state,
      'alliance',
      `Возмущение на поляне №${clearingId}: у ${FACTIONS[offender].shortRu} нет карт ${SUIT_NAMES_RU[clearing.suit]}/Птиц — рука показана Союзу, сторонник взят из колоды.`,
      '8.2.6',
    );
  } else if (matchingCards.length === 1) {
    const chosen = matchingCards[0]!;
    const idx = offenderSeat.hand.findIndex((c) => c.id === chosen.id);
    if (idx >= 0) offenderSeat.hand.splice(idx, 1);
    canAddSupporter(chosen);
    appendLog(
      state,
      'alliance',
      `Возмущение на поляне №${clearingId}: ${FACTIONS[offender].shortRu} отдаёт карту в сторонники Лесного союза.`,
      '8.2.6',
    );
  } else {
    state.interrupts.push({
      kind: 'outrage_pay',
      offender,
      suit: clearing.suit,
      clearingId,
    });
  }
}

export function adjustFactionSupplyWarriors(
  state: GameState,
  faction: FactionId,
  delta: number,
): number {
  const f = state.factions[faction];
  if (!f || !('warriorSupply' in f)) return 0;
  const available = f.warriorSupply;
  if (delta < 0) {
    const take = Math.min(available, -delta);
    f.warriorSupply -= take;
    return take;
  }
  f.warriorSupply += delta;
  return delta;
}

export function placeWarriorsOnClearing(
  state: GameState,
  faction: FactionId,
  clearingId: number,
  requestedCount: number,
  reasonRu: string,
): number {
  const c = state.board.clearings[clearingId];
  if (!c || requestedCount <= 0) return 0;
  if (isClearingBlockedForPlacement(state, clearingId, faction)) return 0;

  const taken = adjustFactionSupplyWarriors(state, faction, -requestedCount);
  if (taken <= 0) return 0;
  c.warriors[faction] = (c.warriors[faction] ?? 0) + taken;
  recordPhysicalOp(state, {
    faction,
    kind: 'place_warriors',
    titleRu: `Поставь ${taken} воин(ов) (${FACTIONS[faction].shortRu}) на поляну №${clearingId}`,
    detailRu: `${c.nameRu} [${SUIT_NAMES_RU[c.suit]}] · ${reasonRu}`,
    toClearingId: clearingId,
    count: taken,
  });
  return taken;
}

export function executeMoveWarriors(
  state: GameState,
  faction: FactionId,
  fromId: number,
  toId: number,
  count: number,
  viaFerry = false,
  moveWarlord = false,
  carriedRelicId?: string,
): boolean {
  const fromC = state.board.clearings[fromId];
  const toC = state.board.clearings[toId];
  if (!fromC || !toC || count <= 0) return false;

  const regularHere = fromC.warriors[faction] ?? 0;
  const warlordMoving = faction === 'hundreds' && moveWarlord && fromC.warlord;
  const regularToMove = warlordMoving ? Math.max(0, count - 1) : count;
  if (regularToMove > regularHere) return false;

  if (regularToMove > 0) {
    fromC.warriors[faction] = regularHere - regularToMove;
    if (fromC.warriors[faction] === 0) delete fromC.warriors[faction];
    toC.warriors[faction] = (toC.warriors[faction] ?? 0) + regularToMove;
  }
  if (warlordMoving) {
    fromC.warlord = false;
    toC.warlord = true;
  }

  if (faction === 'keepers' && carriedRelicId) {
    const rIdx = fromC.relics.findIndex((r) => r.id === carriedRelicId);
    if (rIdx >= 0) {
      const [rel] = fromC.relics.splice(rIdx, 1);
      if (rel) toC.relics.push(rel);
    }
  }

  if (viaFerry) {
    state.board.ferryClearingId = toId;
    state.board.ferryUsedByThisTurn.push(faction);
    drawCards(state, faction, 1);
    recordPhysicalOp(state, {
      faction,
      kind: 'move_ferry',
      titleRu: `Передвинь Паром с поляны №${fromId} на поляну №${toId}`,
      detailRu: `${FACTIONS[faction].shortRu} переправился по Озеру и взял 1 карту.`,
      fromClearingId: fromId,
      toClearingId: toId,
    });
  }

  const movedTotal = regularToMove + (warlordMoving ? 1 : 0);
  recordPhysicalOp(state, {
    faction,
    kind: 'move_warriors',
    titleRu: `Перемести ${movedTotal} фигур(ы) (${FACTIONS[faction].shortRu}): №${fromId} → №${toId}`,
    detailRu: `${fromC.nameRu} → ${toC.nameRu}${warlordMoving ? ' (включая Полководца)' : ''}${carriedRelicId ? ' (с реликвией)' : ''}`,
    fromClearingId: fromId,
    toClearingId: toId,
    count: movedTotal,
  });

  appendLog(
    state,
    faction,
    `${FACTIONS[faction].shortRu} перемещает ${movedTotal} воин(ов): поляна №${fromId} → №${toId}${viaFerry ? ' (на Пароме, +1 карта)' : ''}.`,
    '4.2',
  );

  triggerOutrageIfApplicable(state, faction, toId, 'enter');
  return true;
}

export function removeWarriorsFromClearing(
  state: GameState,
  clearingId: number,
  victim: FactionId,
  count: number,
  remover: FactionId | null,
  options?: { isDefendingInBattle?: boolean; isRemoverTurnBattle?: boolean },
): number {
  const c = state.board.clearings[clearingId];
  if (!c || count <= 0) return 0;

  const regular = c.warriors[victim] ?? 0;
  const takeRegular = Math.min(regular, count);
  let removed = takeRegular;
  if (takeRegular > 0) {
    c.warriors[victim] = regular - takeRegular;
    if (c.warriors[victim] === 0) delete c.warriors[victim];
  }

  if (removed < count && victim === 'hundreds' && c.warlord && (options?.isDefendingInBattle || remover !== null)) {
    c.warlord = false;
    if (state.factions.hundreds) state.factions.hundreds.warlordOnBoard = false;
    removed += 1;
  }

  if (removed === 0) return 0;

  recordPhysicalOp(state, {
    faction: remover ?? victim,
    kind: 'remove_warriors',
    titleRu: `Сними ${removed} воин(ов) (${FACTIONS[victim].shortRu}) с поляны №${clearingId}`,
    detailRu: c.nameRu,
    fromClearingId: clearingId,
    count: removed,
  });

  // Vagabond Hostility & Infamy (§ 9.2.9.III)
  if ((remover === 'vagabond' || remover === 'vagabond2') && victim !== remover) {
    const vag = state.factions[remover];
    if (vag) {
      const wasHostile = vag.relations[victim] === 'hostile';
      if (!wasHostile) {
        vag.relations[victim] = 'hostile';
        appendLog(state, remover, `${FACTIONS[victim].nameRu} становится враждебной к ${FACTIONS[remover].shortRu}!`, '9.2.9.III');
        if (options?.isRemoverTurnBattle && removed > 1) {
          awardVictoryPoints(state, remover, removed - 1, 'Дурная слава за воинов враждебной фракции', '9.2.9.IIIa');
        }
      } else if (options?.isRemoverTurnBattle) {
        awardVictoryPoints(state, remover, removed, 'Дурная слава за воинов враждебной фракции', '9.2.9.IIIa');
      }
    }
  }

  // Cats Field Hospitals (§ 6.2.3) check
  const keepExists = Object.values(state.board.clearings).some((cl) =>
    cl.tokens.some((t) => t.type === 'keep'),
  );
  const catsSeat = getPlayerByFaction(state, 'cats');
  const catsCanHospital =
    victim === 'cats' &&
    keepExists &&
    Boolean(catsSeat?.hand.some((card) => card.suit === c.suit || card.suit === 'bird'));

  if (catsCanHospital) {
    state.interrupts.push({
      kind: 'field_hospital',
      faction: 'cats',
      clearingId,
      warriorsLost: removed,
    });
    return removed;
  }

  returnWarriorsAfterDeath(state, victim, removed, Boolean(options?.isDefendingInBattle));
  return removed;
}

export function returnWarriorsAfterDeath(
  state: GameState,
  victim: FactionId,
  count: number,
  isDefendingInBattle: boolean,
): void {
  if (victim === 'lizards' && isDefendingInBattle && state.factions.lizards) {
    state.factions.lizards.acolyteCount += count;
    appendLog(state, 'lizards', `Месть Культа: ${count} павших в защите воин(ов) стали послушниками.`, '10.2.3');
    return;
  }

  const coffinHolder = state.players.find((p) =>
    p.craftedCards.some((c) => c.effectId === 'coffin_makers'),
  );
  if (coffinHolder) {
    state.coffinMakersWarriors[victim] = (state.coffinMakersWarriors[victim] ?? 0) + count;
    return;
  }

  const regularToReturn =
    victim === 'hundreds' && state.factions.hundreds && !state.factions.hundreds.warlordOnBoard
      ? Math.max(0, count - 1)
      : count;
  adjustFactionSupplyWarriors(state, victim, regularToReturn);
}

export function removeComponentFromClearing(
  state: GameState,
  clearingId: number,
  targetKind: 'building' | 'token' | 'plot' | 'relic',
  pieceId: string,
  remover: FactionId | null,
  options?: { isRemoverTurnBattle?: boolean; viaExposure?: boolean },
): boolean {
  const c = state.board.clearings[clearingId];
  if (!c) return false;

  let victim: FactionId | 'neutral' | null = null;
  let labelRu = 'компонент';
  let buildingRemovedType: BuildingType | null = null;
  let tokenRemovedType: TokenType | null = null;

  if (targetKind === 'building') {
    const idx = c.buildings.findIndex((b) => b.id === pieceId);
    if (idx < 0) return false;
    const [b] = c.buildings.splice(idx, 1);
    if (!b) return false;
    victim = b.faction;
    buildingRemovedType = b.type;
    labelRu = `здание «${BUILDING_NAMES_RU[b.type]}»`;
    returnBuildingToTrack(state, b.faction, b.type, b.waystationPair);
  } else if (targetKind === 'token') {
    const idx = c.tokens.findIndex((t) => t.id === pieceId);
    if (idx < 0) return false;
    const [t] = c.tokens.splice(idx, 1);
    if (!t) return false;
    victim = t.faction;
    tokenRemovedType = t.type;
    labelRu = `жетон «${TOKEN_NAMES_RU[t.type]}»`;
    handleTokenReturnAndPenalties(state, t.faction, t.type, clearingId, remover);
  } else if (targetKind === 'plot') {
    const idx = c.plots.findIndex((p) => p.id === pieceId);
    if (idx < 0) return false;
    const [p] = c.plots.splice(idx, 1);
    if (!p) return false;
    victim = 'corvids';
    const realType = p.plotType === 'hidden' ? 'raid' : p.plotType;
    labelRu = `заговор (${CORVID_PLOT_NAMES_RU[realType]})`;
    if (state.factions.corvids && p.plotType !== 'hidden') {
      state.factions.corvids.plotReserve[p.plotType] += 1;
    }
    if (p.plotType === 'raid' && !options?.viaExposure) {
      triggerCorvidRaid(state, clearingId);
    }
  } else if (targetKind === 'relic') {
    const idx = c.relics.findIndex((r) => r.id === pieceId);
    if (idx < 0) return false;
    const [r] = c.relics.splice(idx, 1);
    if (!r) return false;
    victim = 'keepers';
    r.revealed = true;
    labelRu = `реликвия (${RELIC_NAMES_RU[r.relicType]} · ${r.value})`;
    const firstForest = Object.values(state.board.forests)[0];
    if (firstForest) firstForest.relics.push(r);
  }

  if (!victim) return false;

  recordPhysicalOp(state, {
    faction: remover ?? (victim === 'neutral' ? 'cats' : victim),
    kind: targetKind === 'building' ? 'remove_building' : 'remove_token',
    titleRu: `Убери ${labelRu} с поляны №${clearingId}`,
    detailRu: c.nameRu,
    fromClearingId: clearingId,
    pieceLabelRu: labelRu,
  });

  if (remover && victim !== 'neutral' && remover !== victim) {
    const baseVp = targetKind === 'relic' ? 2 : 1;
    awardVictoryPoints(state, remover, baseVp, `уничтожение: ${labelRu}`, '3.2.1');

    if (
      (remover === 'vagabond' || remover === 'vagabond2') &&
      options?.isRemoverTurnBattle &&
      state.factions[remover]?.relations[victim] === 'hostile'
    ) {
      awardVictoryPoints(state, remover, 1, 'Дурная слава за враждебный компонент', '9.2.9.IIIa');
    }
  }

  if (victim === 'duchy' && (buildingRemovedType === 'citadel' || buildingRemovedType === 'market')) {
    queueDuchyPriceOfFailure(state);
  }
  if (victim === 'lizards' && buildingRemovedType?.startsWith('garden_')) {
    const lizSeat = getPlayerByFaction(state, 'lizards');
    if (lizSeat && lizSeat.hand.length > 0) {
      const rIdx = randomInt(lizSeat.hand.length);
      const [lost] = lizSeat.hand.splice(rIdx, 1);
      if (lost) routeDiscardedCard(state, lost);
      appendLog(state, 'lizards', 'Потеря сада: Культ ящериц сбрасывает случайную карту из руки.', '10.2.2');
    }
  }
  if (victim === 'alliance' && buildingRemovedType?.startsWith('base_')) {
    const suit = buildingRemovedType.replace('base_', '') as ClearingSuit;
    applyAllianceBaseLossPenalty(state, suit);
  }
  if (tokenRemovedType === 'sympathy' && remover && remover !== 'alliance') {
    triggerOutrageIfApplicable(state, remover, clearingId, 'remove_sympathy');
  }

  return true;
}

function returnBuildingToTrack(
  state: GameState,
  faction: FactionId | 'neutral',
  type: BuildingType,
  waystationPair?: 'figure_tablet' | 'tablet_jewelry' | 'jewelry_figure',
): void {
  if (faction === 'cats' && state.factions.cats) {
    if (type === 'sawmill' || type === 'workshop' || type === 'recruiter') {
      state.factions.cats.buildingsPlaced[type] = Math.max(
        0,
        state.factions.cats.buildingsPlaced[type] - 1,
      );
    }
  } else if (faction === 'eyrie' && state.factions.eyrie && type === 'roost') {
    state.factions.eyrie.roostsPlaced = Math.max(0, state.factions.eyrie.roostsPlaced - 1);
  } else if (faction === 'alliance' && state.factions.alliance) {
    if (type === 'base_fox') state.factions.alliance.basesBuilt.fox = false;
    if (type === 'base_rabbit') state.factions.alliance.basesBuilt.rabbit = false;
    if (type === 'base_mouse') state.factions.alliance.basesBuilt.mouse = false;
  } else if (faction === 'lizards' && state.factions.lizards) {
    if (type === 'garden_fox') state.factions.lizards.gardensPlaced.fox = Math.max(0, state.factions.lizards.gardensPlaced.fox - 1);
    if (type === 'garden_rabbit') state.factions.lizards.gardensPlaced.rabbit = Math.max(0, state.factions.lizards.gardensPlaced.rabbit - 1);
    if (type === 'garden_mouse') state.factions.lizards.gardensPlaced.mouse = Math.max(0, state.factions.lizards.gardensPlaced.mouse - 1);
  } else if (faction === 'duchy' && state.factions.duchy) {
    if (type === 'citadel' || type === 'market') {
      state.factions.duchy.buildingsPlaced[type] = Math.max(
        0,
        state.factions.duchy.buildingsPlaced[type] - 1,
      );
    }
  } else if (faction === 'hundreds' && state.factions.hundreds && type === 'stronghold') {
    state.factions.hundreds.strongholdsPlaced = Math.max(0, state.factions.hundreds.strongholdsPlaced - 1);
  } else if (faction === 'keepers' && state.factions.keepers && waystationPair) {
    if (!state.factions.keepers.waystationsAvailable.includes(waystationPair)) {
      state.factions.keepers.waystationsAvailable.push(waystationPair);
    }
  }
}

function handleTokenReturnAndPenalties(
  state: GameState,
  faction: FactionId | 'neutral',
  type: TokenType,
  _clearingId: number,
  _remover: FactionId | null,
): void {
  if (faction === 'cats' && type === 'wood' && state.factions.cats) {
    state.factions.cats.woodSupply = Math.min(8, state.factions.cats.woodSupply + 1);
  } else if (faction === 'alliance' && type === 'sympathy' && state.factions.alliance) {
    state.factions.alliance.sympathyPlaced = Math.max(0, state.factions.alliance.sympathyPlaced - 1);
  } else if (faction === 'duchy' && type === 'tunnel' && state.factions.duchy) {
    state.factions.duchy.tunnelsPlaced = Math.max(0, state.factions.duchy.tunnelsPlaced - 1);
  } else if (faction === 'hundreds' && type === 'mob' && state.factions.hundreds) {
    state.factions.hundreds.mobsPlaced = Math.max(0, state.factions.hundreds.mobsPlaced - 1);
  } else if (faction === 'riverfolk' && state.factions.riverfolk && type.startsWith('tradepost_')) {
    const suit = type.replace('tradepost_', '') as ClearingSuit;
    const rf = state.factions.riverfolk;
    rf.tradepostsDestroyed[suit] += 1;
    const loseFunds = Math.ceil(rf.funds.length / 2);
    const lost = rf.funds.splice(0, loseFunds);
    for (const owner of lost) {
      adjustFactionSupplyWarriors(state, owner, 1);
    }
    appendLog(state, 'riverfolk', `Разрушен торговый пост (${SUIT_NAMES_RU[suit]}): он убран навсегда, Выдры теряют ${lost.length} средств.`, '11.2.4');
  }
}

function applyAllianceBaseLossPenalty(state: GameState, suit: ClearingSuit): void {
  const al = state.factions.alliance;
  if (!al) return;
  const kept: DeckCard[] = [];
  for (const card of al.supporters) {
    if (card.suit === suit || card.suit === 'bird') {
      routeDiscardedCard(state, card);
    } else {
      kept.push(card);
    }
  }
  al.supporters = kept;
  const lostOfficers = Math.ceil(al.officers / 2);
  al.officers -= lostOfficers;
  al.warriorSupply += lostOfficers;
  appendLog(
    state,
    'alliance',
    `Разрушена база (${SUIT_NAMES_RU[suit]}): сброшены сторонники этой масти и птицы, потеряно офицеров — ${lostOfficers}.`,
    '8.2.5',
  );
}

function queueDuchyPriceOfFailure(state: GameState): void {
  const duchy = state.factions.duchy;
  if (!duchy) return;
  if (state.interrupts.some((i) => i.kind === 'price_of_failure')) return;

  const seat = getPlayerByFaction(state, 'duchy');
  if (seat && seat.hand.length > 0) {
    const idx = randomInt(seat.hand.length);
    const [card] = seat.hand.splice(idx, 1);
    if (card) routeDiscardedCard(state, card);
  }

  if (duchy.ministersSwayed.length === 0) {
    appendLog(state, 'duchy', 'Цена неудачи: потеряно здание Герцогства — сброшена случайная карта.', '12.2.3');
    return;
  }

  const rankWeight: Record<DuchyRank, number> = { squire: 1, noble: 2, lord: 3 };
  let maxW = 0;
  for (const m of duchy.ministersSwayed) {
    maxW = Math.max(maxW, rankWeight[DUCHY_MINISTERS[m].rank]);
  }
  const highest = duchy.ministersSwayed.filter((m) => rankWeight[DUCHY_MINISTERS[m].rank] === maxW);

  if (highest.length === 1) {
    const mId = highest[0]!;
    duchy.ministersSwayed = duchy.ministersSwayed.filter((m) => m !== mId);
    appendLog(
      state,
      'duchy',
      `Цена неудачи: министр «${DUCHY_MINISTERS[mId].nameRu}» отправлен в отставку, его корона убрана из игры!`,
      '12.2.3',
    );
  } else {
    state.interrupts.push({
      kind: 'price_of_failure',
      faction: 'duchy',
      highestRankMinisters: highest,
    });
  }
}

export function triggerCorvidRaid(state: GameState, clearingId: number): void {
  if (!state.factions.corvids) return;
  const neighbors = state.board.paths
    .filter((p) => !p.closed && (p.from === clearingId || p.to === clearingId))
    .map((p) => (p.from === clearingId ? p.to : p.from));
  let placedTotal = 0;
  for (const nId of neighbors) {
    placedTotal += placeWarriorsOnClearing(state, 'corvids', nId, 1, 'эффект Налёта Ворон');
  }
  if (placedTotal > 0) {
    appendLog(state, 'corvids', `Сработал Налёт с поляны №${clearingId}: размещено воинов на соседних полянах — ${placedTotal}.`, '13.7.4');
  }
}
