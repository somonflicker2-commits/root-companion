import { CATS_BUILDING_COSTS, CATS_BUILDING_VP, FACTIONS, SUIT_NAMES_RU } from '../constants';
import {
  checkMoveLegality,
  checkWoodSupplyChain,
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
  routeDiscardedCard,
} from '../state-helpers';
import type { ActionChoice, GameCommand, GameState } from '../types';

const BUILDING_NAMES_RU: Record<'sawmill' | 'workshop' | 'recruiter', string> = {
  sawmill: 'Лесопилка',
  workshop: 'Мастерская',
  recruiter: 'Казарма',
};

export function getCatsActions(state: GameState): ActionChoice[] {
  const cats = state.factions.cats;
  const player = getPlayerByFaction(state, 'cats');
  if (!cats || !player) return [];
  const actions: ActionChoice[] = [];

  if (state.phase === 'birdsong') {
    const sawmills = Object.values(state.board.clearings).flatMap((c) =>
      c.buildings.filter((b) => b.faction === 'cats' && b.type === 'sawmill').map(() => c.id),
    );
    const canPlace = Math.min(cats.woodSupply, sawmills.length);
    actions.push({
      id: 'cats_birdsong_wood',
      label: `Разместить древесину (+${canPlace}) и перейти ко Дню`,
      sublabel: `Лесопилок на карте: ${sawmills.length} · В запасе дерева: ${cats.woodSupply}`,
      category: 'phase',
      legal: true,
      command: { type: 'CATS_PLACE_WOOD' },
      explanation: {
        summary: 'Утреннее производство древесины',
        details: 'В Утро Маркиза кладёт по 1 жетону дерева на каждую поляну за каждую стоящую там лесопилку (в пределах 8 жетонов запаса).',
        lawRef: '6.4',
      },
    });
    return actions;
  }

  if (state.phase === 'daylight') {
    if (cats.marchMovesLeft > 0) {
      for (const fromC of Object.values(state.board.clearings)) {
        const w = getFactionWarriorCount(fromC, 'cats');
        if (w <= 0) continue;
        for (const toC of Object.values(state.board.clearings)) {
          if (fromC.id === toC.id) continue;
          const mv = checkMoveLegality(state, 'cats', fromC.id, toC.id);
          if (mv.legal) {
            for (const cnt of Array.from(new Set([1, Math.ceil(w / 2), w]))) {
              actions.push({
                id: `cats_march2_${fromC.id}_${toC.id}_${cnt}`,
                label: `Второй шаг Марша: ${cnt} воин(ов) №${fromC.id} → №${toC.id}`,
                sublabel: `${fromC.nameRu} → ${toC.nameRu}`,
                category: 'map',
                clearingId: fromC.id,
                toClearingId: toC.id,
                legal: true,
                command: { type: 'CATS_MARCH_STEP', clearingId: fromC.id, toClearingId: toC.id, count: cnt },
                explanation: mv.explanation,
              });
            }
          }
        }
      }
      actions.push({
        id: 'cats_finish_march',
        label: 'Завершить Марш (пропустить 2-е перемещение)',
        category: 'faction',
        legal: true,
        command: { type: 'CATS_END_MARCH' },
        explanation: {
          summary: 'Второй переход Марша необязателен',
          details: 'Марш позволяет выполнить до двух перемещений за одно действие.',
          lawRef: '6.5.2',
        },
      });
      return actions;
    }

    // Crafting via workshops (does not cost an action!)
    for (const card of player.hand) {
      if (card.craftCost.length === 0) continue;
      const ev = evaluateCraftCard(state, 'cats', card);
      actions.push({
        id: `cats_craft_${card.id}`,
        label: `Смастерить «${card.nameRu}»`,
        sublabel: 'Не тратит действие Дня (через Мастерские)',
        category: 'card',
        cardId: card.id,
        legal: ev.legal,
        command: { type: 'CRAFT_CARD', cardId: card.id },
        explanation: ev.explanation,
      });
    }

    // Spend Bird card for +1 action
    const birdCards = player.hand.filter((c) => c.suit === 'bird');
    if (birdCards.length > 0) {
      for (const bc of birdCards) {
        actions.push({
          id: `cats_bird_action_${bc.id}`,
          label: `Доп. действие за Птицу («${bc.nameRu}»)`,
          sublabel: '+1 действие Маркизы',
          category: 'card',
          cardId: bc.id,
          legal: true,
          command: { type: 'CATS_SPEND_BIRD', cardId: bc.id },
          explanation: {
            summary: 'Соколиный взор (+1 действие за Птицу)',
            details: 'Днём Маркиза может сбросить любое количество карт птиц, получая по 1 дополнительному действию за каждую.',
            lawRef: '6.5',
          },
        });
      }
    } else {
      actions.push({
        id: 'cats_bird_action_none',
        label: 'Доп. действие за карту Птицы',
        sublabel: 'В руке нет карт птиц',
        category: 'faction',
        legal: false,
        command: { type: 'CATS_SPEND_BIRD' },
        explanation: {
          summary: 'В руке нет карт масти Птиц',
          details: 'Чтобы получить дополнительное дневное действие сверх трёх базовых, нужна карта Птицы в руке.',
          lawRef: '6.5',
        },
      });
    }

    const hasAct = cats.actionsLeft > 0;

    // Recruit
    const recruiterClearings = Object.values(state.board.clearings).filter((c) =>
      c.buildings.some((b) => b.faction === 'cats' && b.type === 'recruiter'),
    );
    const recruitLegal = hasAct && !cats.recruitedThisTurn && recruiterClearings.length > 0 && cats.warriorSupply > 0;
    actions.push({
      id: 'cats_recruit',
      label: cats.recruitedThisTurn
        ? 'Вербовка (уже выполнена в этот ход)'
        : `Вербовка (+${Math.min(cats.warriorSupply, recruiterClearings.length)} воин.)`,
      sublabel: `Казарм на поле: ${recruiterClearings.length} · В запасе: ${cats.warriorSupply}`,
      category: 'faction',
      legal: recruitLegal,
      command: { type: 'CATS_RECRUIT' },
      explanation: {
        summary: recruitLegal
          ? 'Разместить воинов у всех Казарм'
          : cats.recruitedThisTurn
            ? 'Вербовать можно только один раз за ход'
            : !hasAct
              ? 'Закончились дневные действия'
              : 'Нет казарм на поле или воинов в запасе',
        details: 'За 1 действие Маркиза ставит по 1 воину на каждую казарму. Даже с картами Птиц вербовка разрешена строго один раз за ход.',
        lawRef: '6.5.3',
      },
    });

    // Build Sawmill / Workshop / Recruiter
    for (const bType of ['sawmill', 'workshop', 'recruiter'] as const) {
      const placed = cats.buildingsPlaced[bType];
      if (placed >= 6) {
        actions.push({
          id: `cats_build_max_${bType}`,
          label: `Построить: ${BUILDING_NAMES_RU[bType]} (все 6 на карте)`,
          category: 'faction',
          legal: false,
          command: { type: 'CATS_BUILD', buildingType: bType },
          explanation: {
            summary: `Все 6 зданий типа «${BUILDING_NAMES_RU[bType]}» уже построены`,
            details: 'Новое здание можно будет построить, только если одно из существующих разрушат и вернут на планшет.',
            lawRef: '6.5.4',
          },
        });
        continue;
      }
      const cost = CATS_BUILDING_COSTS[placed]!;
      const vp = CATS_BUILDING_VP[bType][placed]!;

      let anyLegalClearing = false;
      for (const c of Object.values(state.board.clearings)) {
        const rulerInfo = getClearingRuler(state, c.id);
        const freeSlots = getFreeBuildingSlots(c);
        const block = isClearingBlockedForPlacement(state, c.id, 'cats');
        const woodInfo = checkWoodSupplyChain(state, c.id);
        const legal =
          hasAct &&
          rulerInfo.ruler === 'cats' &&
          freeSlots > 0 &&
          !block &&
          woodInfo.totalAvailableWood >= cost;

        if (legal) anyLegalClearing = true;
        if (legal || (rulerInfo.ruler === 'cats' && freeSlots > 0)) {
          actions.push({
            id: `cats_build_${bType}_${c.id}`,
            label: `Построить ${BUILDING_NAMES_RU[bType]} на №${c.id} (${cost} дер. · +${vp} ПО)`,
            sublabel: `${c.nameRu} · доступно дерева: ${woodInfo.totalAvailableWood}`,
            category: 'map',
            clearingId: c.id,
            legal,
            command: { type: 'CATS_BUILD', buildingType: bType, clearingId: c.id },
            explanation: {
              summary: legal
                ? `Строительство «${BUILDING_NAMES_RU[bType]}» на поляне №${c.id}`
                : !hasAct
                  ? 'Нет оставшихся действий Дня'
                  : `Не хватает дерева в цепи поставки (нужно ${cost}, доступно ${woodInfo.totalAvailableWood})`,
              details: `${woodInfo.explanationRu} Свободных слотов на поляне: ${freeSlots}.`,
              lawRef: '6.5.4',
            },
          });
        }
      }

      if (!anyLegalClearing) {
        actions.push({
          id: `cats_build_blocked_${bType}`,
          label: `Построить ${BUILDING_NAMES_RU[bType]} (цена: ${cost} дер.)`,
          sublabel: 'Нет подходящей поляны под контролем с доставкой дерева',
          category: 'faction',
          legal: false,
          command: { type: 'CATS_BUILD', buildingType: bType },
          explanation: {
            summary: `Строительство «${BUILDING_NAMES_RU[bType]}» сейчас недоступно`,
            details: `Нужно: ${hasAct ? '' : 'минимум 1 действие Дня, '}подконтрольная поляна со свободным слотом под постройку и ${cost} жетон(ов) дерева на ней или на полянах, связанных непрерывной цепью правления Маркизы.`,
            lawRef: '6.5.4',
          },
        });
      }
    }

    // March (first step)
    if (hasAct) {
      for (const fromC of Object.values(state.board.clearings)) {
        const w = getFactionWarriorCount(fromC, 'cats');
        if (w <= 0) continue;
        for (const toC of Object.values(state.board.clearings)) {
          if (fromC.id === toC.id) continue;
          const mv = checkMoveLegality(state, 'cats', fromC.id, toC.id);
          if (mv.legal) {
            for (const cnt of Array.from(new Set([1, Math.ceil(w / 2), w]))) {
              actions.push({
                id: `cats_march_${fromC.id}_${toC.id}_${cnt}`,
                label: `Марш: ${cnt} воин(ов) №${fromC.id} → №${toC.id}`,
                sublabel: `${fromC.nameRu} → ${toC.nameRu} (затем доступен 2-й переход)`,
                category: 'map',
                clearingId: fromC.id,
                toClearingId: toC.id,
                legal: true,
                command: { type: 'CATS_MARCH_START', clearingId: fromC.id, toClearingId: toC.id, count: cnt },
                explanation: mv.explanation,
              });
            }
          }
        }
      }

      // Battle
      for (const c of Object.values(state.board.clearings)) {
        if (getFactionWarriorCount(c, 'cats') <= 0) continue;
        for (const seat of state.players) {
          const enemy = seat.faction;
          if (!enemy || enemy === 'cats') continue;
          if (getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
            actions.push({
              id: `cats_battle_${c.id}_${enemy}`,
              label: `Сражение на №${c.id} против ${FACTIONS[enemy].shortRu}`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              legal: true,
              command: { type: 'CATS_BATTLE', clearingId: c.id, targetFaction: enemy },
              explanation: {
                summary: `Атаковать ${FACTIONS[enemy].nameRu} на поляне №${c.id}`,
                details: 'Тратит 1 действие Маркизы. Для начала боя править поляной не требуется — достаточно присутствия своих воинов и компонента врага.',
                lawRef: '6.5.1',
              },
            });
          }
        }
      }

      // Overwork
      if (cats.woodSupply > 0) {
        for (const c of Object.values(state.board.clearings)) {
          const hasMill = c.buildings.some((b) => b.faction === 'cats' && b.type === 'sawmill');
          if (!hasMill) continue;
          for (const card of player.hand) {
            if (card.suit === c.suit || card.suit === 'bird') {
              actions.push({
                id: `cats_overwork_${c.id}_${card.id}`,
                label: `Сверхурочные на №${c.id} за «${card.nameRu}» (+1 дерево)`,
                sublabel: `${c.nameRu} [${SUIT_NAMES_RU[c.suit]}]`,
                category: 'card',
                clearingId: c.id,
                cardId: card.id,
                legal: true,
                command: { type: 'CATS_OVERWORK', clearingId: c.id, cardId: card.id },
                explanation: {
                  summary: 'Сверхурочные работы на лесопилке',
                  details: 'Потрать 1 действие и карту масти поляны с лесопилкой (или Птицу), чтобы немедленно положить там 1 жетон дерева.',
                  lawRef: '6.5.5',
                },
              });
            }
          }
        }
      }
    }

    actions.push({
      id: 'cats_to_evening',
      label: `Завершить День → Вечер (действий осталось: ${cats.actionsLeft})`,
      category: 'phase',
      legal: true,
      command: { type: 'CATS_TO_EVENING' },
      explanation: {
        summary: 'Перейти к Вечеру Маркизы',
        details: 'Вечером Маркиза добирает 1 карту + по 1 за открытые бонусы на шкале казарм (при 3 и 5 казармах на поле) и сбрасывает лишние до 5.',
        lawRef: '6.6',
      },
    });
    return actions;
  }

  // Evening
  const drawCount =
    1 +
    (cats.buildingsPlaced.recruiter >= 3 ? 1 : 0) +
    (cats.buildingsPlaced.recruiter >= 5 ? 1 : 0);
  actions.push({
    id: 'cats_evening_draw',
    label: `Добрать карты (${drawCount}) и завершить ход`,
    sublabel: `На руке сейчас: ${player.hand.length}`,
    category: 'phase',
    legal: true,
    command: { type: 'CATS_EVENING_FINISH' },
    explanation: {
      summary: 'Вечерний добор и передача хода',
      details: `Маркиза берёт ${drawCount} карт(ы). Если на руке станет больше 5 карт, откроется выбор карт для сброса.`,
      lawRef: '6.6',
    },
  });
  return actions;
}

export function applyCatsCommand(state: GameState, cmd: GameCommand): boolean {
  const cats = state.factions.cats;
  const player = getPlayerByFaction(state, 'cats');
  if (!cats || !player) return false;

  switch (cmd.type) {
    case 'CATS_PLACE_WOOD': {
      if (state.phase !== 'birdsong') return false;
      let placed = 0;
      for (const c of Object.values(state.board.clearings)) {
        const mills = c.buildings.filter((b) => b.faction === 'cats' && b.type === 'sawmill').length;
        for (let i = 0; i < mills; i += 1) {
          if (cats.woodSupply <= 0) break;
          if (isClearingBlockedForPlacement(state, c.id, 'cats')) break;
          cats.woodSupply -= 1;
          c.tokens.push({ id: nextId('wood'), faction: 'cats', type: 'wood' });
          placed += 1;
          recordPhysicalOp(state, {
            faction: 'cats',
            kind: 'place_token',
            titleRu: `Положи 1 жетон дерева на поляну №${c.id}`,
            detailRu: `${c.nameRu} (производство лесопилки)`,
            toClearingId: c.id,
          });
        }
      }
      appendLog(state, 'cats', `Утро Маркизы: произведено жетонов древесины — ${placed}.`, '6.4');
      state.phase = 'daylight';
      return true;
    }
    case 'CRAFT_CARD': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      return executeCraftCard(state, 'cats', cmd.cardId);
    }
    case 'CATS_SPEND_BIRD': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId && c.suit === 'bird');
      if (idx < 0) return false;
      const [bird] = player.hand.splice(idx, 1);
      if (bird) routeDiscardedCard(state, bird);
      cats.actionsLeft += 1;
      appendLog(state, 'cats', 'Маркиза сбрасывает карту Птицы и получает +1 действие Дня.', '6.5');
      return true;
    }
    case 'CATS_RECRUIT': {
      if (state.phase !== 'daylight' || cats.actionsLeft <= 0 || cats.recruitedThisTurn) return false;
      let total = 0;
      for (const c of Object.values(state.board.clearings)) {
        const camps = c.buildings.filter((b) => b.faction === 'cats' && b.type === 'recruiter').length;
        if (camps > 0) {
          total += placeWarriorsOnClearing(state, 'cats', c.id, camps, 'вербовка у казармы');
        }
      }
      if (total === 0) return false;
      cats.recruitedThisTurn = true;
      cats.actionsLeft -= 1;
      appendLog(state, 'cats', `Маркиза проводит вербовку: +${total} воин(ов) у казарм.`, '6.5.3');
      return true;
    }
    case 'CATS_BUILD': {
      if (
        state.phase !== 'daylight' ||
        cats.actionsLeft <= 0 ||
        !cmd.clearingId ||
        (cmd.buildingType !== 'sawmill' && cmd.buildingType !== 'workshop' && cmd.buildingType !== 'recruiter')
      ) {
        return false;
      }
      const c = state.board.clearings[cmd.clearingId];
      if (!c || getFreeBuildingSlots(c) <= 0) return false;
      if (getClearingRuler(state, c.id).ruler !== 'cats') return false;
      if (isClearingBlockedForPlacement(state, c.id, 'cats')) return false;

      const placedCount = cats.buildingsPlaced[cmd.buildingType];
      if (placedCount >= 6) return false;
      const cost = CATS_BUILDING_COSTS[placedCount]!;
      const vp = CATS_BUILDING_VP[cmd.buildingType][placedCount]!;
      const chain = checkWoodSupplyChain(state, c.id);
      if (chain.totalAvailableWood < cost) return false;

      let toSpend = cost;
      const orderedSources = [c.id, ...chain.contributingClearings.filter((id) => id !== c.id)];
      for (const cid of orderedSources) {
        const cl = state.board.clearings[cid]!;
        while (toSpend > 0) {
          const wIdx = cl.tokens.findIndex((t) => t.type === 'wood');
          if (wIdx < 0) break;
          cl.tokens.splice(wIdx, 1);
          cats.woodSupply = Math.min(8, cats.woodSupply + 1);
          toSpend -= 1;
          recordPhysicalOp(state, {
            faction: 'cats',
            kind: 'remove_token',
            titleRu: `Сними 1 жетон дерева с поляны №${cid}`,
            detailRu: `Оплата строительства «${BUILDING_NAMES_RU[cmd.buildingType]}»`,
            fromClearingId: cid,
          });
        }
      }

      c.buildings.push({ id: nextId(cmd.buildingType), faction: 'cats', type: cmd.buildingType });
      cats.buildingsPlaced[cmd.buildingType] += 1;
      cats.actionsLeft -= 1;
      recordPhysicalOp(state, {
        faction: 'cats',
        kind: 'place_building',
        titleRu: `Поставь здание «${BUILDING_NAMES_RU[cmd.buildingType]}» на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      appendLog(state, 'cats', `Маркиза строит «${BUILDING_NAMES_RU[cmd.buildingType]}» на поляне №${c.id} (потрачено дерева: ${cost}).`, '6.5.4');
      awardVictoryPoints(state, 'cats', vp, `строительство «${BUILDING_NAMES_RU[cmd.buildingType]}»`, '6.5.4');
      return true;
    }
    case 'CATS_MARCH_START': {
      if (state.phase !== 'daylight' || cats.actionsLeft <= 0 || !cmd.clearingId || !cmd.toClearingId || !cmd.count) {
        return false;
      }
      const mv = checkMoveLegality(state, 'cats', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal) return false;
      if (!executeMoveWarriors(state, 'cats', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry)) {
        return false;
      }
      cats.actionsLeft -= 1;
      cats.marchMovesLeft = 1;
      return true;
    }
    case 'CATS_MARCH_STEP': {
      if (state.phase !== 'daylight' || cats.marchMovesLeft <= 0 || !cmd.clearingId || !cmd.toClearingId || !cmd.count) {
        return false;
      }
      const mv = checkMoveLegality(state, 'cats', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal) return false;
      if (!executeMoveWarriors(state, 'cats', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry)) {
        return false;
      }
      cats.marchMovesLeft = 0;
      return true;
    }
    case 'CATS_END_MARCH': {
      cats.marchMovesLeft = 0;
      return true;
    }
    case 'CATS_BATTLE': {
      if (state.phase !== 'daylight' || cats.actionsLeft <= 0 || !cmd.clearingId || !cmd.targetFaction) {
        return false;
      }
      if (!startBattle(state, cmd.clearingId, 'cats', cmd.targetFaction)) return false;
      cats.actionsLeft -= 1;
      return true;
    }
    case 'CATS_OVERWORK': {
      if (state.phase !== 'daylight' || cats.actionsLeft <= 0 || cats.woodSupply <= 0 || !cmd.clearingId || !cmd.cardId) {
        return false;
      }
      const c = state.board.clearings[cmd.clearingId];
      if (!c || !c.buildings.some((b) => b.faction === 'cats' && b.type === 'sawmill')) return false;
      if (isClearingBlockedForPlacement(state, c.id, 'cats')) return false;
      const idx = player.hand.findIndex((card) => card.id === cmd.cardId && (card.suit === c.suit || card.suit === 'bird'));
      if (idx < 0) return false;
      const [spent] = player.hand.splice(idx, 1);
      if (spent) routeDiscardedCard(state, spent);
      cats.woodSupply -= 1;
      cats.actionsLeft -= 1;
      c.tokens.push({ id: nextId('wood'), faction: 'cats', type: 'wood' });
      recordPhysicalOp(state, {
        faction: 'cats',
        kind: 'place_token',
        titleRu: `Положи 1 жетон дерева на поляну №${c.id} (Сверхурочные)`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      appendLog(state, 'cats', `Сверхурочные на поляне №${c.id}: +1 древесина.`, '6.5.5');
      return true;
    }
    case 'CATS_TO_EVENING': {
      cats.marchMovesLeft = 0;
      state.phase = 'evening';
      return true;
    }
    case 'CATS_EVENING_FINISH': {
      if (state.phase !== 'evening') return false;
      const drawCount =
        1 +
        (cats.buildingsPlaced.recruiter >= 3 ? 1 : 0) +
        (cats.buildingsPlaced.recruiter >= 5 ? 1 : 0);
      drawCards(state, 'cats', drawCount);
      return true;
    }
    default:
      return false;
  }
}
