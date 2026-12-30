import { FACTIONS, LIZARDS_GARDEN_VP, SUIT_NAMES_RU } from '../constants';
import {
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
  appendLog,
  awardVictoryPoints,
  drawCards,
  executeMoveWarriors,
  placeWarriorsOnClearing,
  recordPhysicalOp,
  removeComponentFromClearing,
  removeWarriorsFromClearing,
} from '../state-helpers';
import type { ActionChoice, ClearingSuit, GameCommand, GameState } from '../types';

export function resolveLizardsLostSoulsOnBirdsongStart(state: GameState): void {
  const liz = state.factions.lizards;
  if (!liz) return;
  const counts: Record<ClearingSuit, number> = { fox: 0, rabbit: 0, mouse: 0 };
  for (const card of liz.lostSouls) {
    if (card.suit !== 'bird') {
      counts[card.suit] += 1;
    }
  }
  const max = Math.max(counts.fox, counts.rabbit, counts.mouse);
  const leaders = (['fox', 'rabbit', 'mouse'] as ClearingSuit[]).filter((s) => counts[s] === max && max > 0);

  if (leaders.length === 1 && leaders[0] !== liz.outcastSuit) {
    liz.outcastSuit = leaders[0]!;
    liz.hatedOutcast = false;
  } else {
    liz.hatedOutcast = true;
  }

  state.discardPile.push(...liz.lostSouls.splice(0));
  appendLog(
    state,
    'lizards',
    `Потерянные души определены: масть Изгнанников — ${SUIT_NAMES_RU[liz.outcastSuit]}${liz.hatedOutcast ? ' (НЕНАВИСТНЫЕ! Заговоры дешевле на 1)' : ''}.`,
    '10.4.1',
  );
}

export function getLizardsActions(state: GameState): ActionChoice[] {
  const liz = state.factions.lizards;
  const player = getPlayerByFaction(state, 'lizards');
  if (!liz || !player) return [];
  const actions: ActionChoice[] = [];

  if (state.phase === 'birdsong') {
    const discount = liz.hatedOutcast ? 1 : 0;
    const crusadeCost = 2 - discount;
    const convertCost = 2 - discount;
    const sanctifyCost = 3 - discount;

    for (const c of Object.values(state.board.clearings)) {
      if (c.suit !== liz.outcastSuit) continue;

      // Crusade: Battle OR Move
      if (getFactionWarriorCount(c, 'lizards') > 0) {
        for (const seat of state.players) {
          const enemy = seat.faction;
          if (!enemy || enemy === 'lizards') continue;
          if (getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
            actions.push({
              id: `liz_crusade_bat_${c.id}_${enemy}`,
              label: `Крестовый поход (${crusadeCost} посл.): бой на №${c.id} против ${FACTIONS[enemy].shortRu}`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              legal: liz.acolyteCount >= crusadeCost,
              command: { type: 'LIZARDS_CRUSADE_BATTLE', clearingId: c.id, targetFaction: enemy },
              explanation: {
                summary: liz.acolyteCount >= crusadeCost ? 'Провести бой за послушников' : `Нужно ${crusadeCost} послушников`,
                details: 'Заговоры проводятся только на полянах текущей масти Изгнанников.',
                lawRef: '10.4.3.I',
              },
            });
          }
        }
        for (const toC of Object.values(state.board.clearings)) {
          if (toC.id === c.id) continue;
          const mv = checkMoveLegality(state, 'lizards', c.id, toC.id);
          if (mv.legal) {
            const w = getFactionWarriorCount(c, 'lizards');
            actions.push({
              id: `liz_crusade_mv_${c.id}_${toC.id}`,
              label: `Крестовый поход (${crusadeCost} посл.): марш ${w} воин. №${c.id} → №${toC.id}`,
              sublabel: `${c.nameRu} → ${toC.nameRu}`,
              category: 'map',
              clearingId: c.id,
              toClearingId: toC.id,
              legal: liz.acolyteCount >= crusadeCost,
              command: { type: 'LIZARDS_CRUSADE_MOVE', clearingId: c.id, toClearingId: toC.id, count: w },
              explanation: mv.explanation,
            });
          }
        }
      }

      // Convert: replace enemy warrior with Lizard warrior
      if (!isClearingBlockedForPlacement(state, c.id, 'lizards')) {
        for (const seat of state.players) {
          const enemy = seat.faction;
          if (!enemy || enemy === 'lizards' || enemy === 'vagabond' || enemy === 'vagabond2') continue;
          if ((c.warriors[enemy] ?? 0) > 0) {
            const legal = liz.acolyteCount >= convertCost && liz.warriorSupply > 0;
            actions.push({
              id: `liz_convert_${c.id}_${enemy}`,
              label: `Обращение (${convertCost} посл.): обратить воина ${FACTIONS[enemy].shortRu} на №${c.id}`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              legal,
              command: { type: 'LIZARDS_CONVERT', clearingId: c.id, targetFaction: enemy },
              explanation: {
                summary: legal ? 'Заменить вражеского воина своим' : 'Не хватает послушников или воинов в запасе',
                details: 'Убери 1 воина противника с поляны Изгнанников и поставь туда 1 воина Культа ящериц.',
                lawRef: '10.4.3.II',
              },
            });
          }
        }

        // Sanctify: replace enemy building with Garden
        if (liz.gardensPlaced[c.suit] < 5) {
          for (const b of c.buildings) {
            if (b.faction === 'neutral' || b.faction === 'lizards') continue;
            const legal = liz.acolyteCount >= sanctifyCost;
            actions.push({
              id: `liz_sanctify_${c.id}_${b.id}`,
              label: `Освящение (${sanctifyCost} посл.): заменить постройку ${FACTIONS[b.faction].shortRu} на Сад №${c.id}`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              legal,
              command: { type: 'LIZARDS_SANCTIFY', clearingId: c.id, pieceId: b.id },
              explanation: {
                summary: legal ? 'Обратить вражеское здание в Сад (+1 ПО)' : `Нужно ${sanctifyCost} послушников`,
                details: 'Убери вражеское здание с поляны Изгнанников (+1 ПО за уничтожение постройки!) и поставь на его место свой Сад.',
                lawRef: '10.4.3.III',
              },
            });
          }
        }
      }
    }

    actions.push({
      id: 'liz_to_daylight',
      label: `Завершить заговоры → День (послушников: ${liz.acolyteCount})`,
      category: 'phase',
      legal: true,
      command: { type: 'LIZARDS_TO_DAYLIGHT' },
      explanation: {
        summary: 'Перейти к дневным Ритуалам',
        details: 'Днём Культ показывает карты с руки для строительства садов, вербовки и жертвоприношений (в ритуалах Птица НЕ заменяет другие масти!).',
        lawRef: '10.5',
      },
    });
    return actions;
  }

  if (state.phase === 'daylight') {
    for (const card of player.hand) {
      if (card.suit === 'bird') {
        actions.push({
          id: `liz_sacrifice_${card.id}`,
          label: `Жертва: показать «${card.nameRu}» (+1 послушник из запаса)`,
          sublabel: 'Карта вернётся в руку вечером',
          category: 'card',
          cardId: card.id,
          legal: liz.warriorSupply > 0,
          command: { type: 'LIZARDS_SACRIFICE', cardId: card.id },
          explanation: {
            summary: 'Ритуал Жертвы (Птица → Послушник)',
            details: 'Покажи птичью карту и перенеси 1 воина из запаса в послушники. Вечером показанная карта вернётся в руку!',
            lawRef: '10.5.4',
          },
        });
        continue;
      }

      const suit: ClearingSuit = card.suit;

      // Score VP (SPENDS card, once per suit per turn! § 10.5.3)
      const gardensCount = liz.gardensPlaced[suit];
      const vp = LIZARDS_GARDEN_VP[gardensCount] ?? 0;
      const canScore = !liz.scoredSuitsThisTurn[suit] && vp > 0;
      actions.push({
        id: `liz_score_${card.id}`,
        label: `Ритуал очков (${SUIT_NAMES_RU[suit]}): потратить «${card.nameRu}» → +${vp} ПО`,
        sublabel: liz.scoredSuitsThisTurn[suit] ? 'Эта масть уже приносила ПО сегодня' : `Садов масти: ${gardensCount}`,
        category: 'card',
        cardId: card.id,
        legal: canScore,
        command: { type: 'LIZARDS_SCORE', cardId: card.id },
        explanation: {
          summary: canScore
            ? `Получить +${vp} ПО за сады масти ${SUIT_NAMES_RU[suit]}`
            : liz.scoredSuitsThisTurn[suit]
              ? 'Начислять очки за одну масть можно только раз за ход'
              : 'Нужно минимум 2 построенных сада этой масти',
          details: 'В отличие от остальных ритуалов, для получения очков карта ТРАТИТСЯ (сбрасывается в Потерянные души), а не просто показывается.',
          lawRef: '10.5.3',
        },
      });

      // Build Garden & Recruit in matching clearings (REVEALS card — returns in Evening!)
      for (const c of Object.values(state.board.clearings)) {
        if (c.suit !== suit) continue;
        if (isClearingBlockedForPlacement(state, c.id, 'lizards')) continue;

        if (liz.warriorSupply > 0) {
          actions.push({
            id: `liz_rec_${card.id}_${c.id}`,
            label: `Ритуал вербовки: показать «${card.nameRu}» → +1 воин на №${c.id}`,
            sublabel: `${c.nameRu} (контроль поляны не требуется!)`,
            category: 'map',
            clearingId: c.id,
            cardId: card.id,
            legal: true,
            command: { type: 'LIZARDS_RECRUIT', cardId: card.id, clearingId: c.id },
            explanation: {
              summary: 'Явить воина Культа на любой подходящей поляне',
              details: 'Покажи карту масти поляны (не Птицу!) и поставь туда 1 воина Культа — даже если поляной правит враг.',
              lawRef: '10.5.2',
            },
          });
        }

        if (
          liz.gardensPlaced[suit] < 5 &&
          getFreeBuildingSlots(c) > 0 &&
          getClearingRuler(state, c.id).ruler === 'lizards'
        ) {
          actions.push({
            id: `liz_build_${card.id}_${c.id}`,
            label: `Ритуал стройки: показать «${card.nameRu}» → Сад на №${c.id}`,
            sublabel: c.nameRu,
            category: 'map',
            clearingId: c.id,
            cardId: card.id,
            legal: true,
            command: { type: 'LIZARDS_BUILD', cardId: card.id, clearingId: c.id },
            explanation: {
              summary: 'Разбить новый Сад Культа',
              details: 'Нужно править поляной и иметь свободный слот. Построенный Сад автоматически удерживает правление над этой поляной!',
              lawRef: '10.5.1',
            },
          });
        }
      }
    }

    actions.push({
      id: 'liz_to_evening',
      label: `Завершить Ритуалы → Вечер (вернуть ${liz.revealedCards.length} карт, ремесло и добор)`,
      category: 'phase',
      legal: true,
      command: { type: 'LIZARDS_TO_EVENING' },
      explanation: {
        summary: 'Вернуть показанные карты в руку и перейти к Вечеру',
        details: 'Вечером Культ забирает все показанные карты обратно в руку и может мастерить через Сады масти Изгнанников.',
        lawRef: '10.6',
      },
    });
    return actions;
  }

  // Evening: Craft via Outcast Gardens, then draw
  for (const card of player.hand) {
    if (card.craftCost.length === 0) continue;
    const ev = evaluateCraftCard(state, 'lizards', card);
    actions.push({
      id: `liz_craft_${card.id}`,
      label: `Смастерить «${card.nameRu}» (сады Изгнанников: ${SUIT_NAMES_RU[liz.outcastSuit]})`,
      category: 'card',
      cardId: card.id,
      legal: ev.legal,
      command: { type: 'CRAFT_CARD', cardId: card.id },
      explanation: ev.explanation,
    });
  }

  const bonusDraws = (['fox', 'rabbit', 'mouse'] as ClearingSuit[]).filter(
    (s) => liz.gardensPlaced[s] >= 2,
  ).length;
  actions.push({
    id: 'liz_evening_finish',
    label: `Добрать карты (${1 + bonusDraws}) и завершить ход`,
    category: 'phase',
    legal: true,
    command: { type: 'LIZARDS_EVENING_FINISH' },
    explanation: {
      summary: 'Вечерний добор Культа ящериц',
      details: `Культ берёт 1 карту + по 1 за каждую масть, где построено хотя бы 2 сада (${1 + bonusDraws}).`,
      lawRef: '10.6.3',
    },
  });
  return actions;
}

export function applyLizardsCommand(state: GameState, cmd: GameCommand): boolean {
  const liz = state.factions.lizards;
  const player = getPlayerByFaction(state, 'lizards');
  if (!liz || !player) return false;
  const discount = liz.hatedOutcast ? 1 : 0;

  switch (cmd.type) {
    case 'LIZARDS_CRUSADE_BATTLE': {
      const cost = 2 - discount;
      if (state.phase !== 'birdsong' || liz.acolyteCount < cost || !cmd.clearingId || !cmd.targetFaction) return false;
      if (!startBattle(state, cmd.clearingId, 'lizards', cmd.targetFaction)) return false;
      liz.acolyteCount -= cost;
      liz.warriorSupply += cost;
      return true;
    }
    case 'LIZARDS_CRUSADE_MOVE': {
      const cost = 2 - discount;
      if (state.phase !== 'birdsong' || liz.acolyteCount < cost || !cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
      const mv = checkMoveLegality(state, 'lizards', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal) return false;
      if (!executeMoveWarriors(state, 'lizards', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry)) return false;
      liz.acolyteCount -= cost;
      liz.warriorSupply += cost;
      return true;
    }
    case 'LIZARDS_CONVERT': {
      const cost = 2 - discount;
      if (state.phase !== 'birdsong' || liz.acolyteCount < cost || liz.warriorSupply <= 0 || !cmd.clearingId || !cmd.targetFaction) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c || c.suit !== liz.outcastSuit || (c.warriors[cmd.targetFaction] ?? 0) <= 0) return false;
      liz.acolyteCount -= cost;
      liz.warriorSupply += cost;
      removeWarriorsFromClearing(state, c.id, cmd.targetFaction, 1, 'lizards');
      placeWarriorsOnClearing(state, 'lizards', c.id, 1, 'Обращение Культа');
      appendLog(state, 'lizards', `Обращение на №${c.id}: воин ${FACTIONS[cmd.targetFaction].shortRu} обращён в Культ!`, '10.4.3.II');
      return true;
    }
    case 'LIZARDS_SANCTIFY': {
      const cost = 3 - discount;
      if (state.phase !== 'birdsong' || liz.acolyteCount < cost || !cmd.clearingId || !cmd.pieceId) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c || c.suit !== liz.outcastSuit || liz.gardensPlaced[c.suit] >= 5) return false;
      if (!removeComponentFromClearing(state, c.id, 'building', cmd.pieceId, 'lizards')) return false;
      liz.acolyteCount -= cost;
      liz.warriorSupply += cost;
      const gType = `garden_${c.suit}` as const;
      c.buildings.push({ id: nextId(gType), faction: 'lizards', type: gType });
      liz.gardensPlaced[c.suit] += 1;
      recordPhysicalOp(state, {
        faction: 'lizards',
        kind: 'place_building',
        titleRu: `Поставь Сад Ящеров на поляну №${c.id} (Освящение)`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      return true;
    }
    case 'LIZARDS_TO_DAYLIGHT': {
      state.phase = 'daylight';
      return true;
    }
    case 'LIZARDS_SACRIFICE': {
      if (state.phase !== 'daylight' || !cmd.cardId || liz.warriorSupply <= 0) return false;
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId && c.suit === 'bird');
      if (idx < 0) return false;
      const [card] = player.hand.splice(idx, 1);
      if (card) liz.revealedCards.push(card);
      liz.warriorSupply -= 1;
      liz.acolyteCount += 1;
      appendLog(state, 'lizards', 'Ритуал Жертвы: +1 послушник Культа.', '10.5.4');
      return true;
    }
    case 'LIZARDS_SCORE': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId && c.suit !== 'bird');
      if (idx < 0) return false;
      const card = player.hand[idx]!;
      const suit = card.suit as ClearingSuit;
      const vp = LIZARDS_GARDEN_VP[liz.gardensPlaced[suit]] ?? 0;
      if (liz.scoredSuitsThisTurn[suit] || vp <= 0) return false;
      player.hand.splice(idx, 1);
      liz.lostSouls.push(card);
      liz.scoredSuitsThisTurn[suit] = true;
      awardVictoryPoints(state, 'lizards', vp, `ритуал садов (${SUIT_NAMES_RU[suit]})`, '10.5.3');
      return true;
    }
    case 'LIZARDS_RECRUIT': {
      if (state.phase !== 'daylight' || !cmd.cardId || !cmd.clearingId || liz.warriorSupply <= 0) return false;
      const c = state.board.clearings[cmd.clearingId];
      const idx = player.hand.findIndex((card) => card.id === cmd.cardId && card.suit === c?.suit);
      if (!c || idx < 0 || isClearingBlockedForPlacement(state, c.id, 'lizards')) return false;
      const [shown] = player.hand.splice(idx, 1);
      if (shown) liz.revealedCards.push(shown);
      placeWarriorsOnClearing(state, 'lizards', c.id, 1, 'ритуал вербовки Культа');
      return true;
    }
    case 'LIZARDS_BUILD': {
      if (state.phase !== 'daylight' || !cmd.cardId || !cmd.clearingId) return false;
      const c = state.board.clearings[cmd.clearingId];
      const idx = player.hand.findIndex((card) => card.id === cmd.cardId && card.suit === c?.suit);
      if (!c || idx < 0 || liz.gardensPlaced[c.suit] >= 5 || getFreeBuildingSlots(c) <= 0) return false;
      if (getClearingRuler(state, c.id).ruler !== 'lizards' || isClearingBlockedForPlacement(state, c.id, 'lizards')) return false;
      const [shown] = player.hand.splice(idx, 1);
      if (shown) liz.revealedCards.push(shown);
      const gType = `garden_${c.suit}` as const;
      c.buildings.push({ id: nextId(gType), faction: 'lizards', type: gType });
      liz.gardensPlaced[c.suit] += 1;
      recordPhysicalOp(state, {
        faction: 'lizards',
        kind: 'place_building',
        titleRu: `Поставь Сад Ящеров на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      return true;
    }
    case 'LIZARDS_TO_EVENING': {
      player.hand.push(...liz.revealedCards.splice(0));
      state.phase = 'evening';
      return true;
    }
    case 'CRAFT_CARD': {
      if (state.phase !== 'evening' || !cmd.cardId) return false;
      return executeCraftCard(state, 'lizards', cmd.cardId);
    }
    case 'LIZARDS_EVENING_FINISH': {
      if (state.phase !== 'evening') return false;
      const bonus = (['fox', 'rabbit', 'mouse'] as ClearingSuit[]).filter((s) => liz.gardensPlaced[s] >= 2).length;
      drawCards(state, 'lizards', 1 + bonus);
      return true;
    }
    default:
      return false;
  }
}
