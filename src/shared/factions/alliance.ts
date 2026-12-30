import { ALLIANCE_SYMPATHY_COST, ALLIANCE_SYMPATHY_VP, FACTIONS, SUIT_NAMES_RU } from '../constants';
import {
  areAdjacentByOpenPath,
  checkMoveLegality,
  evaluateCraftCard,
  getFactionWarriorCount,
  getFreeBuildingSlots,
  getPlayerByFaction,
  getTotalPiecesOfFaction,
  isClearingBlockedForPlacement,
} from '../board-rules';
import { startBattle } from '../combat';
import { executeCraftCard } from '../crafting';
import { nextId } from '../rng';
import {
  appendLog,
  awardVictoryPoints,
  drawCards,
  executeMoveWarriors,
  placeWarriorsOnClearing,
  recordPhysicalOp,
  removeComponentFromClearing,
  removeWarriorsFromClearing,
  routeDiscardedCard,
} from '../state-helpers';
import type { ActionChoice, ClearingSuit, DeckCard, GameCommand, GameState } from '../types';

function countMatchingSupporters(supporters: DeckCard[], suit: ClearingSuit): number {
  return supporters.filter((c) => c.suit === suit || c.suit === 'bird').length;
}

function spendMatchingSupporters(state: GameState, suit: ClearingSuit, needed: number): boolean {
  const al = state.factions.alliance;
  if (!al || countMatchingSupporters(al.supporters, suit) < needed) return false;
  let left = needed;
  const remaining: DeckCard[] = [];
  for (const card of al.supporters) {
    if (left > 0 && card.suit === suit) {
      routeDiscardedCard(state, card);
      left -= 1;
    } else {
      remaining.push(card);
    }
  }
  const finalRemaining: DeckCard[] = [];
  for (const card of remaining) {
    if (left > 0 && card.suit === 'bird') {
      routeDiscardedCard(state, card);
      left -= 1;
    } else {
      finalRemaining.push(card);
    }
  }
  al.supporters = finalRemaining;
  return true;
}

function hasMartialLaw(state: GameState, clearingId: number): boolean {
  const c = state.board.clearings[clearingId];
  if (!c) return false;
  for (const seat of state.players) {
    const f = seat.faction;
    if (!f || f === 'alliance' || f === 'vagabond' || f === 'vagabond2') continue;
    if (getFactionWarriorCount(c, f) >= 3) return true;
  }
  return false;
}

export function getAllianceActions(state: GameState): ActionChoice[] {
  const al = state.factions.alliance;
  const player = getPlayerByFaction(state, 'alliance');
  if (!al || !player) return [];
  const actions: ActionChoice[] = [];

  if (state.phase === 'birdsong') {
    if (al.birdsongStep === 'revolt') {
      for (const c of Object.values(state.board.clearings)) {
        const hasSympathy = c.tokens.some((t) => t.type === 'sympathy');
        if (!hasSympathy) continue;
        const baseAvailable = !al.basesBuilt[c.suit];
        const supCount = countMatchingSupporters(al.supporters, c.suit);
        const block = isClearingBlockedForPlacement(state, c.id, 'alliance');
        const legal = baseAvailable && supCount >= 2 && !block;
        actions.push({
          id: `al_revolt_${c.id}`,
          label: `Восстание на поляне №${c.id} (${SUIT_NAMES_RU[c.suit]})`,
          sublabel: `${c.nameRu} · сторонников масти/птиц: ${supCount}/2`,
          category: 'map',
          clearingId: c.id,
          legal,
          command: { type: 'ALLIANCE_REVOLT', clearingId: c.id },
          explanation: {
            summary: legal
              ? `Поднять Восстание на поляне №${c.id}`
              : !baseAvailable
                ? `База масти «${SUIT_NAMES_RU[c.suit]}» уже стоит на поле`
                : `Недостаточно подходящих сторонников (${supCount} из 2)`,
            details: 'Потрать 2 сторонников масти поляны, уничтожь ВСЕ вражеские компоненты на этой поляне, построй Базу, размести воинов по числу сочувствующих полян этой масти и добавь 1 офицера.',
            lawRef: '8.4.1',
          },
        });
      }

      actions.push({
        id: 'al_to_spread',
        label: 'Перейти к распространению сочувствия',
        category: 'phase',
        legal: true,
        command: { type: 'ALLIANCE_TO_SPREAD' },
        explanation: {
          summary: 'Завершить шаг Восстаний',
          details: 'Важно: поднимать восстания можно только ДО начала распространения сочувствия в это Утро (§ 8.4).',
          lawRef: '8.4',
        },
      });
      return actions;
    }

    // Spread Sympathy
    if (al.sympathyPlaced < 10) {
      const symClearings = Object.values(state.board.clearings)
        .filter((c) => c.tokens.some((t) => t.type === 'sympathy'))
        .map((c) => c.id);

      for (const c of Object.values(state.board.clearings)) {
        if (c.tokens.some((t) => t.type === 'sympathy')) continue;
        const adjacentOk =
          symClearings.length === 0 ||
          symClearings.some((sid) => areAdjacentByOpenPath(state, sid, c.id));
        if (!adjacentOk) continue;

        const baseCost = ALLIANCE_SYMPATHY_COST[al.sympathyPlaced] ?? 3;
        const martial = hasMartialLaw(state, c.id) ? 1 : 0;
        const totalCost = baseCost + martial;
        const vp = ALLIANCE_SYMPATHY_VP[al.sympathyPlaced] ?? 4;
        const haveSup = countMatchingSupporters(al.supporters, c.suit);
        const block = isClearingBlockedForPlacement(state, c.id, 'alliance');
        const legal = !block && haveSup >= totalCost;

        actions.push({
          id: `al_spread_${c.id}`,
          label: `Сочувствие на №${c.id} (${totalCost} стор. · +${vp} ПО)`,
          sublabel: `${c.nameRu} [${SUIT_NAMES_RU[c.suit]}]${martial ? ' · Военное положение +1' : ''}`,
          category: 'map',
          clearingId: c.id,
          legal,
          command: { type: 'ALLIANCE_SPREAD_SYMPATHY', clearingId: c.id },
          explanation: {
            summary: legal
              ? `Разместить жетон сочувствия на №${c.id} (+${vp} ПО)`
              : block
                ? block.summary
                : `Не хватает сторонников (нужно ${totalCost}, есть ${haveSup})`,
            details: `Базовая цена по шкале: ${baseCost}${martial ? ' + 1 за Военное положение (на поляне 3+ воинов одного соперника, § 8.4.2.III)' : ''}.`,
            lawRef: '8.4.2',
          },
        });
      }
    }

    actions.push({
      id: 'al_to_daylight',
      label: 'Завершить Утро → День',
      category: 'phase',
      legal: true,
      command: { type: 'ALLIANCE_TO_DAYLIGHT' },
      explanation: {
        summary: 'Перейти к дневным действиям Союза',
        details: 'Днём Союз мастерит через жетоны сочувствия, мобилизует карты в сторонники и обучает офицеров.',
        lawRef: '8.5',
      },
    });
    return actions;
  }

  if (state.phase === 'daylight') {
    for (const card of player.hand) {
      if (card.craftCost.length > 0) {
        const ev = evaluateCraftCard(state, 'alliance', card);
        actions.push({
          id: `al_craft_${card.id}`,
          label: `Смастерить «${card.nameRu}»`,
          category: 'card',
          cardId: card.id,
          legal: ev.legal,
          command: { type: 'CRAFT_CARD', cardId: card.id },
          explanation: ev.explanation,
        });
      }

      const hasBase = Object.values(al.basesBuilt).some(Boolean);
      const supFull = !hasBase && al.supporters.length >= 5;
      actions.push({
        id: `al_mobilize_${card.id}`,
        label: `Мобилизовать «${card.nameRu}» [${SUIT_NAMES_RU[card.suit]}] в сторонники`,
        sublabel: `Сторонников: ${al.supporters.length}${hasBase ? '' : '/5'}`,
        category: 'card',
        cardId: card.id,
        legal: !supFull,
        command: { type: 'ALLIANCE_MOBILIZE', cardId: card.id },
        explanation: {
          summary: supFull
            ? 'Достигнут лимит 5 сторонников (нет построенных баз)'
            : 'Положить карту из руки в стопку сторонников',
          details: 'Без построенных баз Союз не может держать больше 5 карт сторонников.',
          lawRef: '8.5.2',
        },
      });

      const matchesBuiltBase =
        card.suit === 'bird'
          ? hasBase
          : al.basesBuilt[card.suit];
      const canTrain = matchesBuiltBase && al.warriorSupply > 0;
      if (hasBase) {
        actions.push({
          id: `al_train_${card.id}`,
          label: `Обучить офицера за «${card.nameRu}» (+1 офицер)`,
          sublabel: `В запасе воинов: ${al.warriorSupply}`,
          category: 'card',
          cardId: card.id,
          legal: canTrain,
          command: { type: 'ALLIANCE_TRAIN', cardId: card.id },
          explanation: {
            summary: canTrain
              ? 'Обучить нового офицера'
              : al.warriorSupply <= 0
                ? 'В запасе закончились воины для офицеров'
                : 'Масть карты не совпадает ни с одной построенной базой',
            details: 'Потрать карту с руки, масть которой совпадает с построенной базой Союза (Птица подходит к любой построенной базе), и переложи 1 воина из запаса в офицеры.',
            lawRef: '8.5.3',
          },
        });
      }
    }

    actions.push({
      id: 'al_to_evening',
      label: `Перейти к Вечеру (военных операций офицеров: ${al.officers})`,
      category: 'phase',
      legal: true,
      command: { type: 'ALLIANCE_TO_EVENING' },
      explanation: {
        summary: 'Перейти к Вечерним военным операциям',
        details: `Вечером Союз может выполнить до ${al.officers} операций (по числу офицеров): перемещение, бой, вербовка на базе или организация сочувствия.`,
        lawRef: '8.6',
      },
    });
    return actions;
  }

  // Evening Military Operations
  if (al.militaryOpsLeft > 0) {
    for (const c of Object.values(state.board.clearings)) {
      const hasBase = c.buildings.some((b) => b.faction === 'alliance');
      if (hasBase && al.warriorSupply > 0 && !isClearingBlockedForPlacement(state, c.id, 'alliance')) {
        actions.push({
          id: `al_op_rec_${c.id}`,
          label: `Операция (Вербовка): +1 воин у Базы на №${c.id}`,
          sublabel: c.nameRu,
          category: 'map',
          clearingId: c.id,
          legal: true,
          command: { type: 'ALLIANCE_OP_RECRUIT', clearingId: c.id },
          explanation: {
            summary: 'Завербовать 1 воина на поляне с Базой',
            details: 'Расходует 1 операцию офицера в этот ход (сам офицер остаётся на планшете).',
            lawRef: '8.6.1',
          },
        });
      }

      const w = getFactionWarriorCount(c, 'alliance');
      if (w > 0) {
        if (!c.tokens.some((t) => t.type === 'sympathy') && al.sympathyPlaced < 10 && !isClearingBlockedForPlacement(state, c.id, 'alliance')) {
          const vp = ALLIANCE_SYMPATHY_VP[al.sympathyPlaced] ?? 4;
          actions.push({
            id: `al_op_org_${c.id}`,
            label: `Операция (Организация): воин → Сочувствие на №${c.id} (+${vp} ПО)`,
            sublabel: c.nameRu,
            category: 'map',
            clearingId: c.id,
            legal: true,
            command: { type: 'ALLIANCE_OP_ORGANIZE', clearingId: c.id },
            explanation: {
              summary: 'Организовать сочувствие без траты сторонников',
              details: 'Сними 1 воина Союза с поляны без сочувствия, положи туда жетон сочувствия и сразу получи ПО по открытой ячейке шкалы.',
              lawRef: '8.6.1',
            },
          });
        }

        for (const toC of Object.values(state.board.clearings)) {
          if (c.id === toC.id) continue;
          const mv = checkMoveLegality(state, 'alliance', c.id, toC.id);
          if (mv.legal) {
            for (const cnt of Array.from(new Set([1, w]))) {
              actions.push({
                id: `al_op_mv_${c.id}_${toC.id}_${cnt}`,
                label: `Операция (Движение): ${cnt} воин. №${c.id} → №${toC.id}`,
                sublabel: `${c.nameRu} → ${toC.nameRu}`,
                category: 'map',
                clearingId: c.id,
                toClearingId: toC.id,
                legal: true,
                command: { type: 'ALLIANCE_OP_MOVE', clearingId: c.id, toClearingId: toC.id, count: cnt },
                explanation: mv.explanation,
              });
            }
          }
        }

        for (const seat of state.players) {
          const enemy = seat.faction;
          if (!enemy || enemy === 'alliance') continue;
          if (getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
            actions.push({
              id: `al_op_bat_${c.id}_${enemy}`,
              label: `Операция (Бой): №${c.id} против ${FACTIONS[enemy].shortRu}`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              legal: true,
              command: { type: 'ALLIANCE_OP_BATTLE', clearingId: c.id, targetFaction: enemy },
              explanation: {
                summary: `Атаковать ${FACTIONS[enemy].nameRu}`,
                details: 'Напоминание: в атаке Союз берёт старший кубик как обычно (способность «Партизанская война» работает только в защите!).',
                lawRef: '8.6.1',
              },
            });
          }
        }
      }
    }
  }

  const baseCount = Object.values(al.basesBuilt).filter(Boolean).length;
  const drawCount = 1 + baseCount;
  actions.push({
    id: 'al_evening_finish',
    label: `Добрать карты (${drawCount}) и завершить ход (ост. операций: ${al.militaryOpsLeft})`,
    category: 'phase',
    legal: true,
    command: { type: 'ALLIANCE_EVENING_FINISH' },
    explanation: {
      summary: 'Завершить Вечер Лесного союза',
      details: `Союз берёт 1 карту + по 1 за каждую построенную базу (итого ${drawCount}).`,
      lawRef: '8.6.2',
    },
  });
  return actions;
}

export function applyAllianceCommand(state: GameState, cmd: GameCommand): boolean {
  const al = state.factions.alliance;
  const player = getPlayerByFaction(state, 'alliance');
  if (!al || !player) return false;

  switch (cmd.type) {
    case 'ALLIANCE_REVOLT': {
      if (state.phase !== 'birdsong' || al.birdsongStep !== 'revolt' || !cmd.clearingId) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c || !c.tokens.some((t) => t.type === 'sympathy') || al.basesBuilt[c.suit]) return false;
      if (isClearingBlockedForPlacement(state, c.id, 'alliance')) return false;
      if (!spendMatchingSupporters(state, c.suit, 2)) return false;

      // Destroy all enemy pieces in clearing (§ 8.4.1)
      for (const seat of state.players) {
        const enemy = seat.faction;
        if (!enemy || enemy === 'alliance') continue;
        if (enemy === 'vagabond' || enemy === 'vagabond2') {
          const vag = state.factions[enemy];
          if (vag && vag.location.kind === 'clearing' && vag.location.clearingId === c.id) {
            let dmg = 3;
            for (const it of vag.items) {
              if (!it.damaged && dmg > 0) {
                it.damaged = true;
                it.onTrack = false;
                dmg -= 1;
              }
            }
          }
          continue;
        }
        const w = getFactionWarriorCount(c, enemy);
        if (w > 0) removeWarriorsFromClearing(state, c.id, enemy, w, 'alliance');
      }
      for (const b of [...c.buildings]) {
        if (b.faction !== 'neutral' && b.faction !== 'alliance') {
          removeComponentFromClearing(state, c.id, 'building', b.id, 'alliance');
        }
      }
      for (const t of [...c.tokens]) {
        if (t.faction !== 'neutral' && t.faction !== 'alliance') {
          removeComponentFromClearing(state, c.id, 'token', t.id, 'alliance');
        }
      }
      for (const pl of [...c.plots]) {
        removeComponentFromClearing(state, c.id, 'plot', pl.id, 'alliance');
      }
      for (const rel of [...c.relics]) {
        removeComponentFromClearing(state, c.id, 'relic', rel.id, 'alliance');
      }

      if (getFreeBuildingSlots(c) > 0) {
        const baseType = `base_${c.suit}` as const;
        c.buildings.push({ id: nextId(baseType), faction: 'alliance', type: baseType });
        al.basesBuilt[c.suit] = true;
        recordPhysicalOp(state, {
          faction: 'alliance',
          kind: 'place_building',
          titleRu: `Поставь Базу Союза (${SUIT_NAMES_RU[c.suit]}) на поляну №${c.id}`,
          detailRu: c.nameRu,
          toClearingId: c.id,
        });
      }

      const matchingSymp = Object.values(state.board.clearings).filter(
        (cl) => cl.suit === c.suit && cl.tokens.some((t) => t.type === 'sympathy'),
      ).length;
      placeWarriorsOnClearing(state, 'alliance', c.id, matchingSymp, 'восстание Союза');
      if (al.warriorSupply > 0) {
        al.warriorSupply -= 1;
        al.officers += 1;
      }
      appendLog(state, 'alliance', `ВОССТАНИЕ на поляне №${c.id} (${c.nameRu})! Построена база и обучен офицер.`, '8.4.1');
      return true;
    }
    case 'ALLIANCE_TO_SPREAD': {
      al.birdsongStep = 'spread';
      return true;
    }
    case 'ALLIANCE_SPREAD_SYMPATHY': {
      if (state.phase !== 'birdsong' || !cmd.clearingId || al.sympathyPlaced >= 10) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c || c.tokens.some((t) => t.type === 'sympathy')) return false;
      if (isClearingBlockedForPlacement(state, c.id, 'alliance')) return false;
      const cost = (ALLIANCE_SYMPATHY_COST[al.sympathyPlaced] ?? 3) + (hasMartialLaw(state, c.id) ? 1 : 0);
      const vp = ALLIANCE_SYMPATHY_VP[al.sympathyPlaced] ?? 4;
      if (!spendMatchingSupporters(state, c.suit, cost)) return false;

      al.birdsongStep = 'spread';
      c.tokens.push({ id: nextId('sympathy'), faction: 'alliance', type: 'sympathy' });
      al.sympathyPlaced += 1;
      recordPhysicalOp(state, {
        faction: 'alliance',
        kind: 'place_token',
        titleRu: `Положи жетон Сочувствия на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      awardVictoryPoints(state, 'alliance', vp, `распространение сочувствия на №${c.id}`, '8.4.2');
      return true;
    }
    case 'ALLIANCE_TO_DAYLIGHT': {
      state.phase = 'daylight';
      return true;
    }
    case 'CRAFT_CARD': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      return executeCraftCard(state, 'alliance', cmd.cardId);
    }
    case 'ALLIANCE_MOBILIZE': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      const hasBase = Object.values(al.basesBuilt).some(Boolean);
      if (!hasBase && al.supporters.length >= 5) return false;
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId);
      if (idx < 0) return false;
      const [card] = player.hand.splice(idx, 1);
      if (card) al.supporters.push(card);
      appendLog(state, 'alliance', 'Лесной союз мобилизует карту в сторонники.', '8.5.2');
      return true;
    }
    case 'ALLIANCE_TRAIN': {
      if (state.phase !== 'daylight' || !cmd.cardId || al.warriorSupply <= 0) return false;
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId);
      if (idx < 0) return false;
      const card = player.hand[idx]!;
      const ok = card.suit === 'bird' ? Object.values(al.basesBuilt).some(Boolean) : al.basesBuilt[card.suit];
      if (!ok) return false;
      player.hand.splice(idx, 1);
      routeDiscardedCard(state, card);
      al.warriorSupply -= 1;
      al.officers += 1;
      appendLog(state, 'alliance', `Обучен новый офицер Союза (всего офицеров: ${al.officers}).`, '8.5.3');
      return true;
    }
    case 'ALLIANCE_TO_EVENING': {
      state.phase = 'evening';
      al.militaryOpsLeft = al.officers;
      return true;
    }
    case 'ALLIANCE_OP_RECRUIT': {
      if (state.phase !== 'evening' || al.militaryOpsLeft <= 0 || !cmd.clearingId) return false;
      if (placeWarriorsOnClearing(state, 'alliance', cmd.clearingId, 1, 'вербовка на Базе Союза') <= 0) return false;
      al.militaryOpsLeft -= 1;
      return true;
    }
    case 'ALLIANCE_OP_ORGANIZE': {
      if (state.phase !== 'evening' || al.militaryOpsLeft <= 0 || !cmd.clearingId || al.sympathyPlaced >= 10) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c || (c.warriors.alliance ?? 0) <= 0 || c.tokens.some((t) => t.type === 'sympathy')) return false;
      if (isClearingBlockedForPlacement(state, c.id, 'alliance')) return false;
      removeWarriorsFromClearing(state, c.id, 'alliance', 1, null);
      const vp = ALLIANCE_SYMPATHY_VP[al.sympathyPlaced] ?? 4;
      c.tokens.push({ id: nextId('sympathy'), faction: 'alliance', type: 'sympathy' });
      al.sympathyPlaced += 1;
      al.militaryOpsLeft -= 1;
      recordPhysicalOp(state, {
        faction: 'alliance',
        kind: 'place_token',
        titleRu: `Положи жетон Сочувствия на поляну №${c.id} (Организация)`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      awardVictoryPoints(state, 'alliance', vp, `организация сочувствия на №${c.id}`, '8.6.1');
      return true;
    }
    case 'ALLIANCE_OP_MOVE': {
      if (state.phase !== 'evening' || al.militaryOpsLeft <= 0 || !cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
      const mv = checkMoveLegality(state, 'alliance', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal) return false;
      if (!executeMoveWarriors(state, 'alliance', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry)) return false;
      al.militaryOpsLeft -= 1;
      return true;
    }
    case 'ALLIANCE_OP_BATTLE': {
      if (state.phase !== 'evening' || al.militaryOpsLeft <= 0 || !cmd.clearingId || !cmd.targetFaction) return false;
      if (!startBattle(state, cmd.clearingId, 'alliance', cmd.targetFaction)) return false;
      al.militaryOpsLeft -= 1;
      return true;
    }
    case 'ALLIANCE_EVENING_FINISH': {
      if (state.phase !== 'evening') return false;
      const baseCount = Object.values(al.basesBuilt).filter(Boolean).length;
      drawCards(state, 'alliance', 1 + baseCount);
      return true;
    }
    default:
      return false;
  }
}
