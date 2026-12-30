import { DUCHY_MINISTERS, FACTIONS } from '../constants';
import {
  cardMatchesSuit,
  checkMoveLegality,
  evaluateCraftCard,
  getClearingRuler,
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
  adjustFactionSupplyWarriors,
  appendLog,
  awardVictoryPoints,
  drawCards,
  executeMoveWarriors,
  recordPhysicalOp,
  routeDiscardedCard,
  triggerOutrageIfApplicable,
} from '../state-helpers';
import type { ActionChoice, DuchyMinisterId, GameCommand, GameState } from '../types';

export function getDuchyActions(state: GameState): ActionChoice[] {
  const duchy = state.factions.duchy;
  const player = getPlayerByFaction(state, 'duchy');
  if (!duchy || !player) return [];
  const actions: ActionChoice[] = [];

  if (state.phase === 'birdsong') {
    const bonus =
      (duchy.buildingsPlaced.citadel >= 1 ? 1 : 0) +
      (duchy.buildingsPlaced.citadel >= 2 ? 1 : 0) +
      (duchy.buildingsPlaced.citadel >= 3 ? 2 : 0);
    const recruitTotal = Math.min(duchy.warriorSupply, 1 + bonus);
    actions.push({
      id: 'duchy_birdsong_recruit',
      label: `Пополнить Нору (+${recruitTotal} воин.) → День`,
      sublabel: `Сейчас в Норе: ${duchy.burrowWarriors} · Цитаделей: ${duchy.buildingsPlaced.citadel}`,
      category: 'phase',
      legal: true,
      command: { type: 'DUCHY_BIRDSONG' },
      explanation: {
        summary: 'Утренний сбор войск в Норе',
        details: 'Герцогство размещает в Норе 1 воина + бонусы открытых клеток на шкале Цитаделей. Нора всегда под твоим правлением и соединена со всеми полянами, где лежит Туннель.',
        lawRef: '12.4',
      },
    });
    return actions;
  }

  if (state.phase === 'daylight') {
    // Assembly actions (up to 2)
    if (duchy.assemblyActionsLeft > 0) {
      if (duchy.warriorSupply > 0) {
        actions.push({
          id: 'duchy_asm_recruit',
          label: 'Собрание: завербовать +1 воина в Нору',
          category: 'faction',
          legal: true,
          command: { type: 'DUCHY_ASM_RECRUIT' },
          explanation: {
            summary: 'Поставить 1 воина из запаса в Нору (1 действие Собрания)',
            details: 'В Собрании доступно 2 любых действия (можно повторять одинаковые).',
            lawRef: '12.5.1',
          },
        });
      }

      // Move from Burrow to Tunnel clearings!
      if (duchy.burrowWarriors > 0) {
        for (const c of Object.values(state.board.clearings)) {
          if (!c.tokens.some((t) => t.type === 'tunnel')) continue;
          for (const cnt of Array.from(new Set([1, Math.ceil(duchy.burrowWarriors / 2), duchy.burrowWarriors]))) {
            actions.push({
              id: `duchy_burrow_out_${c.id}_${cnt}`,
              label: `Собрание: вывести ${cnt} воин. из Норы через Туннель на №${c.id}`,
              sublabel: c.nameRu,
              category: 'map',
              toClearingId: c.id,
              legal: true,
              command: { type: 'DUCHY_MOVE_FROM_BURROW', toClearingId: c.id, count: cnt },
              explanation: {
                summary: 'Выход из Норы через Туннель',
                details: 'Нора всегда принадлежит Герцогству, поэтому перемещение из Норы на любую поляну с Туннелем всегда удовлетворяет правилу правления (§ 12.2.2).',
                lawRef: '12.2.2',
              },
            });
          }
        }
      }

      // Normal Move & Battle & Build & Dig
      for (const c of Object.values(state.board.clearings)) {
        const w = getFactionWarriorCount(c, 'duchy');
        if (w > 0) {
          for (const toC of Object.values(state.board.clearings)) {
            if (toC.id === c.id) continue;
            const mv = checkMoveLegality(state, 'duchy', c.id, toC.id);
            if (mv.legal) {
              for (const cnt of Array.from(new Set([1, w]))) {
                actions.push({
                  id: `duchy_mv_${c.id}_${toC.id}_${cnt}`,
                  label: `Собрание (Движение): ${cnt} воин. №${c.id} → №${toC.id}`,
                  sublabel: `${c.nameRu} → ${toC.nameRu}`,
                  category: 'map',
                  clearingId: c.id,
                  toClearingId: toC.id,
                  legal: true,
                  command: { type: 'DUCHY_ASM_MOVE', clearingId: c.id, toClearingId: toC.id, count: cnt },
                  explanation: mv.explanation,
                });
              }
            }
          }
          for (const seat of state.players) {
            const enemy = seat.faction;
            if (!enemy || enemy === 'duchy') continue;
            if (getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
              actions.push({
                id: `duchy_bat_${c.id}_${enemy}`,
                label: `Собрание (Бой): №${c.id} против ${FACTIONS[enemy].shortRu}`,
                sublabel: c.nameRu,
                category: 'map',
                clearingId: c.id,
                legal: true,
                command: { type: 'DUCHY_ASM_BATTLE', clearingId: c.id, targetFaction: enemy },
                explanation: { summary: 'Сражение Герцогства', details: 'Тратит 1 действие Собрания.', lawRef: '12.5.1' },
              });
            }
          }
        }

        // Build (reveal matching card in ruled clearing)
        if (getClearingRuler(state, c.id).ruler === 'duchy' && getFreeBuildingSlots(c) > 0 && !isClearingBlockedForPlacement(state, c.id, 'duchy')) {
          for (const card of player.hand) {
            if (!cardMatchesSuit(card.suit, c.suit)) continue;
            for (const bType of ['citadel', 'market'] as const) {
              if (duchy.buildingsPlaced[bType] >= 3) continue;
              const bRu = bType === 'citadel' ? 'Цитадель' : 'Рынок';
              actions.push({
                id: `duchy_bld_${bType}_${c.id}_${card.id}`,
                label: `Собрание (Стройка): показать «${card.nameRu}» → ${bRu} на №${c.id}`,
                sublabel: c.nameRu,
                category: 'map',
                clearingId: c.id,
                cardId: card.id,
                legal: true,
                command: { type: 'DUCHY_ASM_BUILD', clearingId: c.id, cardId: card.id, buildingType: bType },
                explanation: {
                  summary: `Построить ${bRu} (показав карту)`,
                  details: 'Карта показывается (вечером не-птичьи показанные карты вернутся в руку).',
                  lawRef: '12.5.1',
                },
              });
            }
          }
        }

        // Dig (SPEND matching card, place Tunnel + move up to 4 from Burrow!)
        if (!c.tokens.some((t) => t.type === 'tunnel') && duchy.tunnelsPlaced < 3 && !isClearingBlockedForPlacement(state, c.id, 'duchy')) {
          for (const card of player.hand) {
            if (!cardMatchesSuit(card.suit, c.suit)) continue;
            actions.push({
              id: `duchy_dig_${c.id}_${card.id}`,
              label: `Собрание (Подкоп): потратить «${card.nameRu}» → Туннель на №${c.id} (+до 4 из Норы)`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              cardId: card.id,
              legal: true,
              command: { type: 'DUCHY_ASM_DIG', clearingId: c.id, cardId: card.id },
              explanation: {
                summary: 'Прорыть новый Туннель из Норы',
                details: 'Потрать карту масти поляны, положи туда жетон Туннеля и сразу выведи туда до 4 воинов из Норы!',
                lawRef: '12.5.1',
              },
            });
          }
        }
      }
    }

    // Parliament: swayed Ministers
    for (const mId of duchy.ministersSwayed) {
      if (duchy.ministersUsedThisTurn.includes(mId)) continue;
      const def = DUCHY_MINISTERS[mId];
      if (mId === 'duchess' || mId === 'baron' || mId === 'earl') {
        const vp =
          mId === 'duchess'
            ? (duchy.tunnelsPlaced >= 3 ? 2 : 0)
            : mId === 'baron'
              ? duchy.buildingsPlaced.market
              : duchy.buildingsPlaced.citadel;
        actions.push({
          id: `duchy_min_${mId}`,
          label: `Парламент (${def.nameRu}): получить +${vp} ПО`,
          sublabel: def.abilityRu,
          category: 'faction',
          legal: vp > 0,
          command: { type: 'DUCHY_USE_LORD', ministerId: mId },
          explanation: { summary: def.nameRu, details: def.abilityRu, lawRef: '12.5.2' },
        });
      } else if (mId === 'banker') {
        for (const card of player.hand) {
          actions.push({
            id: `duchy_banker_${card.id}`,
            label: `Парламент (Банкир): потратить «${card.nameRu}» → +1 ПО`,
            category: 'card',
            cardId: card.id,
            legal: true,
            command: { type: 'DUCHY_USE_BANKER', cardId: card.id },
            explanation: { summary: def.nameRu, details: def.abilityRu, lawRef: '12.5.2' },
          });
        }
      } else if (mId === 'marshal' || mId === 'brigadier') {
        for (const c of Object.values(state.board.clearings)) {
          const w = getFactionWarriorCount(c, 'duchy');
          if (w <= 0) continue;
          for (const toC of Object.values(state.board.clearings)) {
            if (toC.id === c.id) continue;
            const mv = checkMoveLegality(state, 'duchy', c.id, toC.id);
            if (mv.legal) {
              actions.push({
                id: `duchy_min_mv_${mId}_${c.id}_${toC.id}`,
                label: `Парламент (${def.nameRu}): движение ${w} воин. №${c.id} → №${toC.id}`,
                category: 'map',
                clearingId: c.id,
                toClearingId: toC.id,
                legal: true,
                command: { type: 'DUCHY_MINISTER_MOVE', ministerId: mId, clearingId: c.id, toClearingId: toC.id, count: w },
                explanation: { summary: def.nameRu, details: def.abilityRu, lawRef: '12.5.2' },
              });
            }
          }
        }
      } else if (mId === 'captain') {
        for (const c of Object.values(state.board.clearings)) {
          if (getFactionWarriorCount(c, 'duchy') <= 0) continue;
          for (const seat of state.players) {
            const enemy = seat.faction;
            if (enemy && enemy !== 'duchy' && getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
              actions.push({
                id: `duchy_min_bat_${c.id}_${enemy}`,
                label: `Парламент (Капитан): бой на №${c.id} против ${FACTIONS[enemy].shortRu}`,
                category: 'map',
                clearingId: c.id,
                legal: true,
                command: { type: 'DUCHY_MINISTER_BATTLE', ministerId: 'captain', clearingId: c.id, targetFaction: enemy },
                explanation: { summary: def.nameRu, details: def.abilityRu, lawRef: '12.5.2' },
              });
            }
          }
        }
      }
    }

    // Sway 1 Minister (§ 12.5.3)
    if (!duchy.swayedThisTurn) {
      const clearingsWithDuchy = Object.values(state.board.clearings).filter(
        (c) => getTotalPiecesOfFaction(state, c.id, 'duchy') > 0,
      );
      for (const mId of Object.keys(DUCHY_MINISTERS) as DuchyMinisterId[]) {
        if (duchy.ministersSwayed.includes(mId)) continue;
        const def = DUCHY_MINISTERS[mId];
        if (duchy.crownsAvailable[def.rank] <= 0) continue;
        const matchedCards = findSwayCards(player.hand, clearingsWithDuchy.map((c) => c.suit), def.cardsToSway);
        const vp = def.rank === 'squire' ? 1 : def.rank === 'noble' ? 2 : 3;
        actions.push({
          id: `duchy_sway_${mId}`,
          label: `Привлечь министра «${def.nameRu}» (${def.cardsToSway} карт · +${vp} ПО)`,
          sublabel: def.abilityRu,
          category: 'faction',
          legal: matchedCards !== null,
          command: { type: 'DUCHY_SWAY', ministerId: mId, cardIds: matchedCards ?? [] },
          explanation: {
            summary: matchedCards
              ? `Назначить министра «${def.nameRu}» (+${vp} ПО)`
              : `Нужно ${def.cardsToSway} карт в руке, совпадающих с ${def.cardsToSway} разными полянами, где есть компоненты Герцогства`,
            details: def.abilityRu,
            lawRef: '12.5.3',
          },
        });
      }
    }

    actions.push({
      id: 'duchy_to_evening',
      label: `Завершить День → Вечер (Собрание ост.: ${duchy.assemblyActionsLeft})`,
      category: 'phase',
      legal: true,
      command: { type: 'DUCHY_TO_EVENING' },
      explanation: {
        summary: 'Перейти к Вечеру Герцогства',
        details: 'Вечером показанные Птицы сбрасываются, остальные показанные карты возвращаются в руку, затем доступно Ремесло и добор.',
        lawRef: '12.6',
      },
    });
    return actions;
  }

  // Evening: Craft + Draw
  for (const card of player.hand) {
    if (card.craftCost.length === 0) continue;
    const ev = evaluateCraftCard(state, 'duchy', card);
    actions.push({
      id: `duchy_craft_${card.id}`,
      label: `Смастерить «${card.nameRu}» (через Рынки и Цитадели)`,
      category: 'card',
      cardId: card.id,
      legal: ev.legal,
      command: { type: 'CRAFT_CARD', cardId: card.id },
      explanation: ev.explanation,
    });
  }

  const drawCount = 1 + duchy.buildingsPlaced.market;
  actions.push({
    id: 'duchy_evening_finish',
    label: `Добрать карты (${drawCount}) и завершить ход`,
    category: 'phase',
    legal: true,
    command: { type: 'DUCHY_EVENING_FINISH' },
    explanation: {
      summary: 'Вечерний добор Герцогства',
      details: `Герцогство берёт 1 карту + по 1 за каждый построенный Рынок (${drawCount}).`,
      lawRef: '12.6.4',
    },
  });
  return actions;
}

function findSwayCards(
  hand: GameState['deck'],
  clearingSuits: Array<'fox' | 'rabbit' | 'mouse'>,
  needed: number,
): string[] | null {
  if (hand.length < needed || clearingSuits.length < needed) return null;
  const usedCards = new Set<string>();
  const usedClearingIdx = new Set<number>();

  // Match specific non-bird cards first
  for (const card of hand) {
    if (usedCards.size >= needed) break;
    if (card.suit === 'bird') continue;
    const cIdx = clearingSuits.findIndex((s, idx) => s === card.suit && !usedClearingIdx.has(idx));
    if (cIdx >= 0) {
      usedCards.add(card.id);
      usedClearingIdx.add(cIdx);
    }
  }
  // Fill remaining with Bird cards
  for (const card of hand) {
    if (usedCards.size >= needed) break;
    if (card.suit !== 'bird' || usedCards.has(card.id)) continue;
    const cIdx = clearingSuits.findIndex((_, idx) => !usedClearingIdx.has(idx));
    if (cIdx >= 0) {
      usedCards.add(card.id);
      usedClearingIdx.add(cIdx);
    }
  }

  return usedCards.size === needed ? Array.from(usedCards) : null;
}

export function applyDuchyCommand(state: GameState, cmd: GameCommand): boolean {
  const duchy = state.factions.duchy;
  const player = getPlayerByFaction(state, 'duchy');
  if (!duchy || !player) return false;

  switch (cmd.type) {
    case 'DUCHY_BIRDSONG': {
      if (state.phase !== 'birdsong') return false;
      const bonus =
        (duchy.buildingsPlaced.citadel >= 1 ? 1 : 0) +
        (duchy.buildingsPlaced.citadel >= 2 ? 1 : 0) +
        (duchy.buildingsPlaced.citadel >= 3 ? 2 : 0);
      const took = adjustFactionSupplyWarriors(state, 'duchy', -(1 + bonus));
      duchy.burrowWarriors += took;
      appendLog(state, 'duchy', `Утро Герцогства: в Нору прибыло ${took} воин(ов) (всего в Норе: ${duchy.burrowWarriors}).`, '12.4');
      state.phase = 'daylight';
      return true;
    }
    case 'DUCHY_ASM_RECRUIT': {
      if (state.phase !== 'daylight' || duchy.assemblyActionsLeft <= 0 || duchy.warriorSupply <= 0) return false;
      duchy.warriorSupply -= 1;
      duchy.burrowWarriors += 1;
      duchy.assemblyActionsLeft -= 1;
      return true;
    }
    case 'DUCHY_MOVE_FROM_BURROW': {
      if (state.phase !== 'daylight' || duchy.assemblyActionsLeft <= 0 || !cmd.toClearingId || !cmd.count) return false;
      const toC = state.board.clearings[cmd.toClearingId];
      if (!toC || !toC.tokens.some((t) => t.type === 'tunnel') || cmd.count > duchy.burrowWarriors) return false;
      duchy.burrowWarriors -= cmd.count;
      toC.warriors.duchy = (toC.warriors.duchy ?? 0) + cmd.count;
      duchy.assemblyActionsLeft -= 1;
      recordPhysicalOp(state, {
        faction: 'duchy',
        kind: 'place_warriors',
        titleRu: `Выведи ${cmd.count} воин(ов) Герцогства из Норы на поляну №${toC.id}`,
        detailRu: `${toC.nameRu} (через Туннель)`,
        toClearingId: toC.id,
        count: cmd.count,
      });
      triggerOutrageIfApplicable(state, 'duchy', toC.id, 'enter');
      return true;
    }
    case 'DUCHY_ASM_MOVE': {
      if (state.phase !== 'daylight' || duchy.assemblyActionsLeft <= 0 || !cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
      const mv = checkMoveLegality(state, 'duchy', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal) return false;
      if (!executeMoveWarriors(state, 'duchy', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry)) return false;
      duchy.assemblyActionsLeft -= 1;
      return true;
    }
    case 'DUCHY_ASM_BATTLE': {
      if (state.phase !== 'daylight' || duchy.assemblyActionsLeft <= 0 || !cmd.clearingId || !cmd.targetFaction) return false;
      if (!startBattle(state, cmd.clearingId, 'duchy', cmd.targetFaction)) return false;
      duchy.assemblyActionsLeft -= 1;
      return true;
    }
    case 'DUCHY_ASM_BUILD': {
      if (
        state.phase !== 'daylight' ||
        duchy.assemblyActionsLeft <= 0 ||
        !cmd.clearingId ||
        !cmd.cardId ||
        (cmd.buildingType !== 'citadel' && cmd.buildingType !== 'market')
      ) {
        return false;
      }
      const c = state.board.clearings[cmd.clearingId];
      const idx = player.hand.findIndex((card) => card.id === cmd.cardId && cardMatchesSuit(card.suit, c?.suit ?? 'fox'));
      if (!c || idx < 0 || getFreeBuildingSlots(c) <= 0 || duchy.buildingsPlaced[cmd.buildingType] >= 3) return false;
      if (getClearingRuler(state, c.id).ruler !== 'duchy' || isClearingBlockedForPlacement(state, c.id, 'duchy')) return false;
      const [shown] = player.hand.splice(idx, 1);
      if (shown) duchy.revealedCards.push(shown);
      c.buildings.push({ id: nextId(cmd.buildingType), faction: 'duchy', type: cmd.buildingType });
      duchy.buildingsPlaced[cmd.buildingType] += 1;
      duchy.assemblyActionsLeft -= 1;
      recordPhysicalOp(state, {
        faction: 'duchy',
        kind: 'place_building',
        titleRu: `Поставь «${cmd.buildingType === 'citadel' ? 'Цитадель' : 'Рынок'}» Герцогства на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      return true;
    }
    case 'DUCHY_ASM_DIG': {
      if (state.phase !== 'daylight' || duchy.assemblyActionsLeft <= 0 || !cmd.clearingId || !cmd.cardId || duchy.tunnelsPlaced >= 3) return false;
      const c = state.board.clearings[cmd.clearingId];
      const idx = player.hand.findIndex((card) => card.id === cmd.cardId && cardMatchesSuit(card.suit, c?.suit ?? 'fox'));
      if (!c || idx < 0 || c.tokens.some((t) => t.type === 'tunnel') || isClearingBlockedForPlacement(state, c.id, 'duchy')) return false;
      const [spent] = player.hand.splice(idx, 1);
      if (spent) routeDiscardedCard(state, spent);
      c.tokens.push({ id: nextId('tunnel'), faction: 'duchy', type: 'tunnel' });
      duchy.tunnelsPlaced += 1;
      const deploy = Math.min(4, duchy.burrowWarriors);
      duchy.burrowWarriors -= deploy;
      if (deploy > 0) {
        c.warriors.duchy = (c.warriors.duchy ?? 0) + deploy;
      }
      duchy.assemblyActionsLeft -= 1;
      recordPhysicalOp(state, {
        faction: 'duchy',
        kind: 'place_token',
        titleRu: `Положи Туннель и выведи ${deploy} воин(ов) из Норы на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
        count: deploy,
      });
      if (deploy > 0) triggerOutrageIfApplicable(state, 'duchy', c.id, 'enter');
      return true;
    }
    case 'DUCHY_USE_LORD': {
      if (state.phase !== 'daylight' || !cmd.ministerId || duchy.ministersUsedThisTurn.includes(cmd.ministerId)) return false;
      const vp =
        cmd.ministerId === 'duchess'
          ? (duchy.tunnelsPlaced >= 3 ? 2 : 0)
          : cmd.ministerId === 'baron'
            ? duchy.buildingsPlaced.market
            : duchy.buildingsPlaced.citadel;
      if (vp <= 0) return false;
      duchy.ministersUsedThisTurn.push(cmd.ministerId);
      awardVictoryPoints(state, 'duchy', vp, DUCHY_MINISTERS[cmd.ministerId].nameRu, '12.5.2');
      return true;
    }
    case 'DUCHY_USE_BANKER': {
      if (state.phase !== 'daylight' || !cmd.cardId || duchy.ministersUsedThisTurn.includes('banker')) return false;
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId);
      if (idx < 0) return false;
      const [spent] = player.hand.splice(idx, 1);
      if (spent) routeDiscardedCard(state, spent);
      duchy.ministersUsedThisTurn.push('banker');
      awardVictoryPoints(state, 'duchy', 1, 'Банкир Герцогства', '12.5.2');
      return true;
    }
    case 'DUCHY_MINISTER_MOVE': {
      if (state.phase !== 'daylight' || !cmd.ministerId || !cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
      if (duchy.ministersUsedThisTurn.includes(cmd.ministerId)) return false;
      const mv = checkMoveLegality(state, 'duchy', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal || !executeMoveWarriors(state, 'duchy', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry)) return false;
      duchy.ministersUsedThisTurn.push(cmd.ministerId);
      return true;
    }
    case 'DUCHY_MINISTER_BATTLE': {
      if (state.phase !== 'daylight' || !cmd.ministerId || !cmd.clearingId || !cmd.targetFaction) return false;
      if (duchy.ministersUsedThisTurn.includes(cmd.ministerId)) return false;
      if (!startBattle(state, cmd.clearingId, 'duchy', cmd.targetFaction)) return false;
      duchy.ministersUsedThisTurn.push(cmd.ministerId);
      return true;
    }
    case 'DUCHY_SWAY': {
      if (state.phase !== 'daylight' || duchy.swayedThisTurn || !cmd.ministerId || !cmd.cardIds) return false;
      const def = DUCHY_MINISTERS[cmd.ministerId];
      if (duchy.ministersSwayed.includes(cmd.ministerId) || duchy.crownsAvailable[def.rank] <= 0) return false;
      if (cmd.cardIds.length !== def.cardsToSway) return false;
      for (const cid of cmd.cardIds) {
        const idx = player.hand.findIndex((c) => c.id === cid);
        if (idx < 0) return false;
        const [card] = player.hand.splice(idx, 1);
        if (card) duchy.revealedCards.push(card);
      }
      duchy.ministersSwayed.push(cmd.ministerId);
      duchy.crownsAvailable[def.rank] -= 1;
      duchy.swayedThisTurn = true;
      const vp = def.rank === 'squire' ? 1 : def.rank === 'noble' ? 2 : 3;
      awardVictoryPoints(state, 'duchy', vp, `назначен министр «${def.nameRu}»`, '12.5.3');
      return true;
    }
    case 'DUCHY_TO_EVENING': {
      const rest = [];
      for (const card of duchy.revealedCards.splice(0)) {
        if (card.suit === 'bird') routeDiscardedCard(state, card);
        else rest.push(card);
      }
      player.hand.push(...rest);
      state.phase = 'evening';
      return true;
    }
    case 'CRAFT_CARD': {
      if (state.phase !== 'evening' || !cmd.cardId) return false;
      return executeCraftCard(state, 'duchy', cmd.cardId);
    }
    case 'DUCHY_EVENING_FINISH': {
      if (state.phase !== 'evening') return false;
      drawCards(state, 'duchy', 1 + duchy.buildingsPlaced.market);
      return true;
    }
    default:
      return false;
  }
}
