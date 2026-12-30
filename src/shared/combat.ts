import { FACTIONS, ITEM_NAMES_RU } from './constants';
import {
  getClearingRuler,
  getFactionWarriorCount,
  getPlayerByFaction,
  getTotalPiecesOfFaction,
  hasPersistentEffect,
} from './board-rules';
import { rollRootDice } from './rng';
import {
  appendLog,
  awardVictoryPoints,
  removeComponentFromClearing,
  removeWarriorsFromClearing,
  routeDiscardedCard,
} from './state-helpers';
import type { ActiveBattle, FactionId, GameState } from './types';

function getUndamagedSwordCount(state: GameState, faction: FactionId): number {
  if (faction !== 'vagabond' && faction !== 'vagabond2') return 0;
  const v = state.factions[faction];
  if (!v) return 0;
  return v.items.filter((it) => it.type === 'sword' && !it.damaged).length;
}

function getAttackerHitCap(state: GameState, battle: ActiveBattle): number {
  const c = state.board.clearings[battle.clearingId]!;
  if (battle.attacker === 'vagabond' || battle.attacker === 'vagabond2') {
    const swords = getUndamagedSwordCount(state, battle.attacker);
    const allyWarriors = battle.allyFaction ? getFactionWarriorCount(c, battle.allyFaction) : 0;
    return swords + allyWarriors;
  }
  const activeBuyer =
    state.activeFaction === battle.attacker &&
    battle.defender !== 'riverfolk' &&
    getPlayerByFaction(state, battle.attacker)?.riverfolkServices.mercenariesActive;
  const mercs = activeBuyer ? getFactionWarriorCount(c, 'riverfolk') : 0;
  return getFactionWarriorCount(c, battle.attacker) + mercs;
}

function getDefenderHitCap(state: GameState, battle: ActiveBattle): number {
  const c = state.board.clearings[battle.clearingId]!;
  if (battle.defender === 'vagabond' || battle.defender === 'vagabond2') {
    return getUndamagedSwordCount(state, battle.defender);
  }
  const arbiterFaction = (['vagabond', 'vagabond2'] as const).find(
    (vf) =>
      state.factions[vf]?.role === 'arbiter' &&
      state.factions[vf]?.location.kind === 'clearing' &&
      state.factions[vf]?.location.clearingId === battle.clearingId,
  );
  const arbiterBonus =
    battle.arbiterEnlisted && arbiterFaction ? getUndamagedSwordCount(state, arbiterFaction) : 0;
  return getFactionWarriorCount(c, battle.defender) + arbiterBonus;
}

function isDefenderDefenseless(state: GameState, battle: ActiveBattle): boolean {
  return getDefenderHitCap(state, battle) === 0;
}

function hasFirstHitShield(state: GameState, clearingId: number, faction: FactionId): boolean {
  const c = state.board.clearings[clearingId];
  if (!c) return false;
  if (
    faction === 'keepers' &&
    getFactionWarriorCount(c, 'keepers') > 0 &&
    c.relics.length > 0
  ) {
    return true;
  }
  if (
    faction === 'hundreds' &&
    c.warlord &&
    state.factions.hundreds?.mood === 'stubborn'
  ) {
    return true;
  }
  return false;
}

export function startBattle(
  state: GameState,
  clearingId: number,
  attacker: FactionId,
  defender: FactionId,
  options?: { allyFaction?: FactionId | null; instigator?: FactionId | null; looting?: boolean },
): boolean {
  const c = state.board.clearings[clearingId];
  if (!c || attacker === defender) return false;
  if (getTotalPiecesOfFaction(state, clearingId, defender) === 0) return false;

  if (attacker === 'vagabond' || attacker === 'vagabond2') {
    const v = state.factions[attacker];
    const readySword = v?.items.find((it) => it.type === 'sword' && !it.exhausted && !it.damaged);
    if (!v || v.location.kind !== 'clearing' || v.location.clearingId !== clearingId || !readySword) {
      return false;
    }
    readySword.exhausted = true;
  } else if (getFactionWarriorCount(c, attacker) <= 0) {
    return false;
  }

  const windowSec = Math.max(4, state.options.ambushWindowSeconds || 7);
  state.battle = {
    clearingId,
    attacker,
    defender,
    allyFaction: options?.allyFaction ?? null,
    instigator: options?.instigator ?? null,
    arbiterEnlisted: false,
    arbiterOffered: false,
    lootingDeclared: Boolean(options?.looting && defender !== 'vagabond' && defender !== 'vagabond2'),
    stage: 'defender_ambush_window',
    ambushPlayedCard: null,
    ambushDeadlineMs: Date.now() + windowSec * 1000,
    rolledDice: null,
    attackerBrutalTactics: false,
    attackerArmorersUsed: false,
    defenderArmorersUsed: false,
    defenderSappersUsed: false,
    roninSwiftStrikeUsed: false,
    pendingHitsToAttacker: 0,
    pendingHitsToDefender: 0,
    buildingsOrTokensRemovedByAttacker: 0,
  };

  appendLog(
    state,
    attacker,
    `Сражение на поляне №${clearingId} (${c.nameRu}): ${FACTIONS[attacker].shortRu} атакует ${FACTIONS[defender].shortRu}. Ожидание ответа защитника...`,
    '4.3',
  );
  return true;
}

export function resolveDefenderAmbushStep(state: GameState, cardId: string | null): boolean {
  const battle = state.battle;
  if (!battle || battle.stage !== 'defender_ambush_window') return false;
  const c = state.board.clearings[battle.clearingId]!;

  if (!cardId) {
    battle.stage = 'pre_roll_effects';
    advanceIfNoPreRollChoices(state);
    return true;
  }

  if (hasPersistentEffect(state, battle.attacker, 'scouting_party')) {
    return false;
  }

  const defSeat = getPlayerByFaction(state, battle.defender);
  const idx = defSeat?.hand.findIndex(
    (card) => card.id === cardId && card.kind === 'ambush' && (card.suit === c.suit || card.suit === 'bird'),
  ) ?? -1;
  if (!defSeat || idx < 0) return false;

  const [ambushCard] = defSeat.hand.splice(idx, 1);
  if (!ambushCard) return false;
  routeDiscardedCard(state, ambushCard);
  battle.ambushPlayedCard = ambushCard;

  const attSeat = getPlayerByFaction(state, battle.attacker);
  const attackerCanFoil = Boolean(
    attSeat?.hand.some(
      (card) => card.kind === 'ambush' && (card.suit === c.suit || card.suit === 'bird'),
    ),
  );

  appendLog(state, battle.defender, `${FACTIONS[battle.defender].shortRu} устраивает Засаду на поляне №${battle.clearingId}!`, '4.3.1');

  if (attackerCanFoil) {
    battle.stage = 'attacker_counter_ambush';
    return true;
  }

  applyUncancelledAmbushHits(state);
  return true;
}

export function resolveAttackerCounterAmbush(state: GameState, cardId: string | null): boolean {
  const battle = state.battle;
  if (!battle || battle.stage !== 'attacker_counter_ambush') return false;
  const c = state.board.clearings[battle.clearingId]!;

  if (cardId) {
    const attSeat = getPlayerByFaction(state, battle.attacker);
    const idx = attSeat?.hand.findIndex(
      (card) => card.id === cardId && card.kind === 'ambush' && (card.suit === c.suit || card.suit === 'bird'),
    ) ?? -1;
    if (!attSeat || idx < 0) return false;
    const [foil] = attSeat.hand.splice(idx, 1);
    if (foil) routeDiscardedCard(state, foil);
    appendLog(state, battle.attacker, `${FACTIONS[battle.attacker].shortRu} отменяет Засаду встречной Засадой!`, '4.3.1');
    battle.stage = 'pre_roll_effects';
    advanceIfNoPreRollChoices(state);
    return true;
  }

  applyUncancelledAmbushHits(state);
  return true;
}

function applyUncancelledAmbushHits(state: GameState): void {
  const battle = state.battle;
  if (!battle) return;

  let hits = 2;
  if (hasFirstHitShield(state, battle.clearingId, battle.attacker)) {
    hits -= 1;
    appendLog(state, battle.attacker, `${FACTIONS[battle.attacker].shortRu} игнорирует первый удар Засады (броня реликвии / Упрямство).`, '4.3.1');
  }

  applyDirectHitsToSide(state, 'attacker', hits);
  if (!state.battle) return;

  if (getAttackerHitCap(state, state.battle) <= 0) {
    appendLog(state, state.battle.defender, 'После Засады атакующих сил не осталось — бой немедленно завершён.', '4.3.1');
    state.battle = null;
    return;
  }

  state.battle.stage = 'pre_roll_effects';
  advanceIfNoPreRollChoices(state);
}

function hasAnyPreRollOptions(state: GameState, battle: ActiveBattle): boolean {
  if (hasPersistentEffect(state, battle.attacker, 'brutal_tactics') && !battle.attackerBrutalTactics) return true;
  if (hasPersistentEffect(state, battle.attacker, 'armorers') && !battle.attackerArmorersUsed) return true;
  if (hasPersistentEffect(state, battle.defender, 'armorers') && !battle.defenderArmorersUsed) return true;
  if (hasPersistentEffect(state, battle.defender, 'sappers') && !battle.defenderSappersUsed) return true;

  if (
    battle.attacker === 'vagabond' ||
    battle.attacker === 'vagabond2' ||
    battle.defender === 'vagabond' ||
    battle.defender === 'vagabond2'
  ) {
    const vf: 'vagabond' | 'vagabond2' =
      battle.attacker === 'vagabond' || battle.attacker === 'vagabond2'
        ? battle.attacker
        : battle.defender === 'vagabond'
          ? 'vagabond'
          : 'vagabond2';
    const vag = state.factions[vf];
    if (
      vag?.role === 'ronin' &&
      !battle.roninSwiftStrikeUsed &&
      vag.items.some((it) => it.type === 'sword' && !it.exhausted && !it.damaged)
    ) {
      return true;
    }
  }
  return false;
}

function advanceIfNoPreRollChoices(state: GameState): void {
  const battle = state.battle;
  if (!battle || battle.stage !== 'pre_roll_effects') return;
  if (!hasAnyPreRollOptions(state, battle)) {
    executeBattleDiceRoll(state);
  }
}

export function togglePreRollEffectAndRoll(
  state: GameState,
  opts?: {
    brutalTactics?: boolean;
    attackerArmorers?: boolean;
    defenderArmorers?: boolean;
    defenderSappers?: boolean;
    roninSwiftStrike?: boolean;
    enlistArbiter?: boolean;
  },
): boolean {
  const battle = state.battle;
  if (!battle || battle.stage !== 'pre_roll_effects') return false;

  if (opts?.brutalTactics && hasPersistentEffect(state, battle.attacker, 'brutal_tactics')) {
    battle.attackerBrutalTactics = true;
    awardVictoryPoints(state, battle.defender, 1, 'Жестокая тактика атакующего', '4.1');
  }
  if (opts?.attackerArmorers) {
    consumePersistentCard(state, battle.attacker, 'armorers');
    battle.attackerArmorersUsed = true;
  }
  if (opts?.defenderArmorers) {
    consumePersistentCard(state, battle.defender, 'armorers');
    battle.defenderArmorersUsed = true;
  }
  if (opts?.defenderSappers) {
    consumePersistentCard(state, battle.defender, 'sappers');
    battle.defenderSappersUsed = true;
  }
  if (
    opts?.roninSwiftStrike &&
    (battle.attacker === 'vagabond' ||
      battle.attacker === 'vagabond2' ||
      battle.defender === 'vagabond' ||
      battle.defender === 'vagabond2')
  ) {
    const vf: 'vagabond' | 'vagabond2' =
      battle.attacker === 'vagabond' || battle.attacker === 'vagabond2'
        ? battle.attacker
        : battle.defender === 'vagabond'
          ? 'vagabond'
          : 'vagabond2';
    const sword = state.factions[vf]?.items.find(
      (it) => it.type === 'sword' && !it.exhausted && !it.damaged,
    );
    if (sword) {
      sword.exhausted = true;
      battle.roninSwiftStrikeUsed = true;
    }
  }
  if (opts?.enlistArbiter) {
    const arb = (['vagabond', 'vagabond2'] as const).find(
      (vf) =>
        state.factions[vf]?.role === 'arbiter' &&
        state.factions[vf]?.location.kind === 'clearing' &&
        state.factions[vf]?.location.clearingId === battle.clearingId,
    );
    if (arb) {
      battle.arbiterEnlisted = true;
      const swords = getUndamagedSwordCount(state, arb);
      awardVictoryPoints(state, arb, swords, 'услуга Защитника (Арбитр)', '9.8');
    }
  }

  executeBattleDiceRoll(state);
  return true;
}

function consumePersistentCard(state: GameState, faction: FactionId, effectId: string): void {
  const seat = getPlayerByFaction(state, faction);
  if (!seat) return;
  const idx = seat.craftedCards.findIndex((c) => c.effectId === effectId);
  if (idx >= 0) {
    const [card] = seat.craftedCards.splice(idx, 1);
    if (card) routeDiscardedCard(state, card);
  }
}

export function executeBattleDiceRoll(state: GameState, forcedRoll?: [number, number]): void {
  const battle = state.battle;
  if (!battle) return;
  const c = state.board.clearings[battle.clearingId]!;

  const dice = forcedRoll ?? rollRootDice();
  const high = Math.max(dice[0], dice[1]);
  const low = Math.min(dice[0], dice[1]);
  battle.rolledDice = [high, low];

  const allianceGuerrilla = battle.defender === 'alliance';
  const rawAttackerDie = allianceGuerrilla ? low : high;
  const rawDefenderDie = allianceGuerrilla ? high : low;

  const attCap = getAttackerHitCap(state, battle);
  const defCap = getDefenderHitCap(state, battle);

  let attackerRolled =
    battle.defenderArmorersUsed || battle.lootingDeclared ? 0 : Math.min(attCap, rawAttackerDie);
  let defenderRolled = battle.attackerArmorersUsed ? 0 : Math.min(defCap, rawDefenderDie);

  let extraAttacker = 0;
  let extraDefender = 0;

  if (isDefenderDefenseless(state, battle) && !battle.lootingDeclared) {
    extraAttacker += 1;
  }
  if (battle.attacker === 'eyrie' && state.factions.eyrie?.leader === 'commander') {
    extraAttacker += 1;
  }
  if (
    battle.attacker === 'hundreds' &&
    c.warlord &&
    state.factions.hundreds?.mood === 'wrathful'
  ) {
    extraAttacker += 1;
  }
  if (battle.attackerBrutalTactics) {
    extraAttacker += 1;
  }
  if (battle.defender === 'corvids' && c.plots.some((p) => !p.revealed)) {
    extraDefender += 1;
  }
  if (battle.defenderSappersUsed) {
    extraDefender += 1;
  }
  if (battle.roninSwiftStrikeUsed) {
    if (battle.attacker === 'vagabond' || battle.attacker === 'vagabond2') extraAttacker += 1;
    else extraDefender += 1;
  }

  let totalToDefender = attackerRolled + extraAttacker;
  let totalToAttacker = defenderRolled + extraDefender;

  if (totalToDefender > 0 && hasFirstHitShield(state, battle.clearingId, battle.defender)) {
    totalToDefender -= 1;
  }
  if (totalToAttacker > 0 && hasFirstHitShield(state, battle.clearingId, battle.attacker)) {
    totalToAttacker -= 1;
  }

  appendLog(
    state,
    battle.attacker,
    `Кубики боя: ${high} и ${low}${allianceGuerrilla ? ' (Партизанская война Союза — старший у защиты!)' : ''}. Удары: ${FACTIONS[battle.attacker].shortRu} наносит ${totalToDefender}, ${FACTIONS[battle.defender].shortRu} наносит ${totalToAttacker}.`,
    '4.3.2',
  );

  battle.pendingHitsToDefender = totalToDefender;
  battle.pendingHitsToAttacker = totalToAttacker;

  applyAutomaticWarriorLosses(state);
}

function applyDirectHitsToSide(state: GameState, side: 'attacker' | 'defender', hits: number): void {
  const battle = state.battle;
  if (!battle || hits <= 0) return;
  if (side === 'attacker') battle.pendingHitsToAttacker = hits;
  else battle.pendingHitsToDefender = hits;
  applyAutomaticWarriorLosses(state, true);
}

function applyAutomaticWarriorLosses(state: GameState, ambushOnly = false): void {
  const battle = state.battle;
  if (!battle) return;

  for (const side of ['defender', 'attacker'] as const) {
    const victim = side === 'defender' ? battle.defender : battle.attacker;
    const dealer = side === 'defender' ? battle.attacker : battle.defender;
    const hits = side === 'defender' ? battle.pendingHitsToDefender : battle.pendingHitsToAttacker;
    if (hits <= 0) continue;

    if (victim === 'vagabond' || victim === 'vagabond2') {
      if (side === 'attacker' && battle.allyFaction) {
        const removedAlly = removeWarriorsFromClearing(
          state,
          battle.clearingId,
          battle.allyFaction,
          hits,
          dealer,
          { isDefendingInBattle: false },
        );
        battle.pendingHitsToAttacker -= removedAlly;
      }
      continue;
    }

    const removed = removeWarriorsFromClearing(state, battle.clearingId, victim, hits, dealer, {
      isDefendingInBattle: side === 'defender',
      isRemoverTurnBattle:
        state.activeFaction === dealer && battle.instigator === null,
    });
    if (side === 'defender') battle.pendingHitsToDefender -= removed;
    else battle.pendingHitsToAttacker -= removed;
  }

  autoAdvanceHitAssignments(state, ambushOnly);
}

function getAssignableTargetsForVictim(
  state: GameState,
  clearingId: number,
  victim: FactionId,
): Array<{ kind: 'building' | 'token' | 'plot' | 'relic' | 'vagabond_item'; id: string }> {
  if (victim === 'vagabond' || victim === 'vagabond2') {
    const vag = state.factions[victim];
    return (
      vag?.items
        .filter((it) => !it.damaged)
        .map((it) => ({ kind: 'vagabond_item' as const, id: it.id })) ?? []
    );
  }
  const c = state.board.clearings[clearingId];
  if (!c) return [];
  const list: Array<{ kind: 'building' | 'token' | 'plot' | 'relic'; id: string }> = [];
  c.buildings.filter((b) => b.faction === victim).forEach((b) => list.push({ kind: 'building', id: b.id }));
  c.tokens.filter((t) => t.faction === victim).forEach((t) => list.push({ kind: 'token', id: t.id }));
  if (victim === 'corvids') c.plots.forEach((p) => list.push({ kind: 'plot', id: p.id }));
  if (victim === 'keepers') c.relics.forEach((r) => list.push({ kind: 'relic', id: r.id }));
  return list;
}

function autoAdvanceHitAssignments(state: GameState, ambushOnly = false): void {
  const battle = state.battle;
  if (!battle) return;

  while (battle.pendingHitsToDefender > 0) {
    const targets = getAssignableTargetsForVictim(state, battle.clearingId, battle.defender);
    if (targets.length === 0) {
      battle.pendingHitsToDefender = 0;
      break;
    }
    if (targets.length === 1) {
      applySingleHitChoice(state, 'defender', targets[0]!.id);
    } else {
      battle.stage = 'assign_hits_defender';
      return;
    }
  }

  while (battle.pendingHitsToAttacker > 0) {
    const targets = getAssignableTargetsForVictim(state, battle.clearingId, battle.attacker);
    if (targets.length === 0) {
      battle.pendingHitsToAttacker = 0;
      break;
    }
    if (targets.length === 1) {
      applySingleHitChoice(state, 'attacker', targets[0]!.id);
    } else {
      battle.stage = 'assign_hits_attacker';
      return;
    }
  }

  if (!ambushOnly) {
    finalizeBattle(state);
  }
}

export function assignPendingBattleHit(
  state: GameState,
  side: 'attacker' | 'defender',
  pieceId: string,
): boolean {
  const battle = state.battle;
  if (!battle) return false;
  if (side === 'defender' && (battle.stage !== 'assign_hits_defender' || battle.pendingHitsToDefender <= 0)) {
    return false;
  }
  if (side === 'attacker' && (battle.stage !== 'assign_hits_attacker' || battle.pendingHitsToAttacker <= 0)) {
    return false;
  }
  if (!applySingleHitChoice(state, side, pieceId)) return false;
  autoAdvanceHitAssignments(state);
  return true;
}

function applySingleHitChoice(
  state: GameState,
  side: 'attacker' | 'defender',
  pieceId: string,
): boolean {
  const battle = state.battle;
  if (!battle) return false;
  const victim = side === 'defender' ? battle.defender : battle.attacker;
  const dealer = side === 'defender' ? battle.attacker : battle.defender;
  const targets = getAssignableTargetsForVictim(state, battle.clearingId, victim);
  const found = targets.find((t) => t.id === pieceId);
  if (!found) return false;

  if (found.kind === 'vagabond_item') {
    const vag = state.factions[victim as 'vagabond' | 'vagabond2'];
    const item = vag?.items.find((it) => it.id === pieceId && !it.damaged);
    if (!item) return false;
    item.damaged = true;
    item.onTrack = false;
    appendLog(state, victim, `${FACTIONS[victim].shortRu} повреждает предмет «${ITEM_NAMES_RU[item.type]}».`, '9.2.9');
  } else {
    removeComponentFromClearing(state, battle.clearingId, found.kind, found.id, dealer, {
      isRemoverTurnBattle: state.activeFaction === dealer && battle.instigator === null,
    });
    if (side === 'defender') {
      battle.buildingsOrTokensRemovedByAttacker += 1;
    }
  }

  if (side === 'defender') battle.pendingHitsToDefender -= 1;
  else battle.pendingHitsToAttacker -= 1;
  return true;
}

function finalizeBattle(state: GameState): void {
  const battle = state.battle;
  if (!battle) return;

  if (
    battle.attacker === 'eyrie' &&
    state.factions.eyrie?.leader === 'despot' &&
    battle.buildingsOrTokensRemovedByAttacker > 0
  ) {
    awardVictoryPoints(state, 'eyrie', 1, 'бонус Деспота за уничтожение построек/жетонов', '7.8');
  }

  if (
    battle.attacker === 'hundreds' &&
    battle.lootingDeclared &&
    getClearingRuler(state, battle.clearingId).ruler === 'hundreds'
  ) {
    const victimSeat = getPlayerByFaction(state, battle.defender);
    if (victimSeat && victimSeat.craftedItems.length > 0 && state.factions.hundreds) {
      const stolen = victimSeat.craftedItems.shift()!;
      if (state.factions.hundreds.hoardItems.length < 4) {
        state.factions.hundreds.hoardItems.push(stolen);
      } else {
        awardVictoryPoints(state, 'hundreds', 1, 'переполнение сокровищницы при Грабеже', '14.2.4');
      }
      appendLog(state, 'hundreds', `Грабёж удался: Повелитель сотен отбирает «${ITEM_NAMES_RU[stolen]}» у ${FACTIONS[battle.defender].shortRu}!`, '14.2.4');
    }
  }

  state.battle = null;
}
