import { EYRIE_LEADERS, EYRIE_ROOST_VP, FACTIONS, SUIT_NAMES_RU } from '../constants';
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
  appendLog,
  awardVictoryPoints,
  drawCards,
  executeMoveWarriors,
  placeWarriorsOnClearing,
  recordPhysicalOp,
  routeDiscardedCard,
} from '../state-helpers';
import type { ActionChoice, DeckCard, EyrieDecreeColumn, EyrieLeaderId, GameCommand, GameState } from '../types';

const DECREE_COLUMNS: EyrieDecreeColumn[] = ['recruit', 'move', 'battle', 'build'];
const DECREE_NAMES_RU: Record<EyrieDecreeColumn, string> = {
  recruit: 'Вербовка',
  move: 'Перемещение',
  battle: 'Сражение',
  build: 'Строительство',
};

export function getEyrieActions(state: GameState): ActionChoice[] {
  const eyrie = state.factions.eyrie;
  const player = getPlayerByFaction(state, 'eyrie');
  if (!eyrie || !player) return [];
  const actions: ActionChoice[] = [];

  if (!eyrie.leader) {
    const pool = eyrie.availableLeaders.length > 0
      ? eyrie.availableLeaders
      : (['builder', 'charismatic', 'commander', 'despot'] as EyrieLeaderId[]);
    for (const lid of pool) {
      const def = EYRIE_LEADERS[lid];
      actions.push({
        id: `eyrie_pick_leader_${lid}`,
        label: `Назначить лидера: ${def.nameRu}`,
        sublabel: `${DECREE_NAMES_RU[def.viziers[0]]} + ${DECREE_NAMES_RU[def.viziers[1]]} · ${def.bonusRu}`,
        category: 'faction',
        legal: true,
        command: { type: 'EYRIE_CHOOSE_LEADER', leaderId: lid },
        explanation: {
          summary: `Выбрать нового лидера Династий (${def.nameRu})`,
          details: def.bonusRu,
          lawRef: '7.7.4',
        },
      });
    }
    return actions;
  }

  if (state.phase === 'birdsong') {
    if (player.hand.length === 0 && eyrie.addedToDecreeThisTurn === 0) {
      actions.push({
        id: 'eyrie_emergency_orders',
        label: 'Чрезвычайные приказы (+1 карта при пустой руке)',
        category: 'faction',
        legal: true,
        command: { type: 'EYRIE_EMERGENCY_DRAW' },
        explanation: {
          summary: 'Рука пуста в начале Утра — возьми 1 карту',
          details: 'Если в начале Утра у Династий нет карт на руке, они обязаны взять 1 карту из колоды.',
          lawRef: '7.4.1',
        },
      });
      return actions;
    }

    if (eyrie.roostsPlaced === 0) {
      let minWarriors = Infinity;
      const eligible = Object.values(state.board.clearings).filter(
        (c) => !isClearingBlockedForPlacement(state, c.id, 'eyrie') && getFreeBuildingSlots(c) > 0,
      );
      for (const c of eligible) {
        const totalW = Object.values(c.warriors).reduce((a, b) => (a ?? 0) + (b ?? 0), 0) ?? 0;
        minWarriors = Math.min(minWarriors, totalW);
      }
      for (const c of eligible) {
        const totalW = Object.values(c.warriors).reduce((a, b) => (a ?? 0) + (b ?? 0), 0) ?? 0;
        if (totalW === minWarriors) {
          actions.push({
            id: `eyrie_anew_${c.id}`,
            label: `Новый старт на поляне №${c.id} (Гнездо + 3 воина)`,
            sublabel: c.nameRu,
            category: 'map',
            clearingId: c.id,
            legal: true,
            command: { type: 'EYRIE_NEW_ROOST', clearingId: c.id },
            explanation: {
              summary: 'Возрождение Династий без гнёзд',
              details: 'Если на карте не осталось ни одного гнезда, поставь гнездо и 3 воинов на поляну с наименьшим общим числом воинов.',
              lawRef: '7.4.3',
            },
          });
        }
      }
      if (actions.length > 0) return actions;
    }

    if (eyrie.addedToDecreeThisTurn < 2 && player.hand.length > 0) {
      for (const card of player.hand) {
        const birdBlocked = card.suit === 'bird' && eyrie.birdAddedToDecreeThisTurn;
        for (const col of DECREE_COLUMNS) {
          actions.push({
            id: `eyrie_add_${card.id}_${col}`,
            label: `В Указ (${DECREE_NAMES_RU[col]}): «${card.nameRu}» [${SUIT_NAMES_RU[card.suit]}]`,
            category: 'card',
            cardId: card.id,
            legal: !birdBlocked,
            command: { type: 'EYRIE_ADD_DECREE', cardId: card.id, decreeColumn: col },
            explanation: {
              summary: birdBlocked
                ? 'За одно Утро в Указ можно добавить не более одной Птицы'
                : `Добавить карту в столбец «${DECREE_NAMES_RU[col]}»`,
              details: 'В Утро ты обязан добавить 1 или 2 карты в Указ, причём среди добавленных за это Утро карт максимум одна может быть птичьей.',
              lawRef: '7.4.2',
            },
          });
        }
      }
    }

    const canProceed = eyrie.addedToDecreeThisTurn >= 1 || player.hand.length === 0;
    actions.push({
      id: 'eyrie_to_daylight',
      label: `Завершить Утро → Выполнение Указа (добавлено: ${eyrie.addedToDecreeThisTurn})`,
      category: 'phase',
      legal: canProceed,
      command: { type: 'EYRIE_START_DAYLIGHT' },
      explanation: {
        summary: canProceed
          ? 'Перейти к ремеслу и выполнению Указа'
          : 'Нужно обязательно добавить хотя бы 1 карту в Указ',
        details: 'Династии не могут пропустить добавление первой карты в Указ, если в руке есть карты.',
        lawRef: '7.4.2',
      },
    });
    return actions;
  }

  if (state.phase === 'daylight') {
    if (!eyrie.craftedThisTurn && eyrie.usedDecreeCardIds.length === 0 && eyrie.decreeColumnIndex === 0) {
      for (const card of player.hand) {
        if (card.craftCost.length === 0) continue;
        const ev = evaluateCraftCard(state, 'eyrie', card);
        actions.push({
          id: `eyrie_craft_${card.id}`,
          label: `Смастерить «${card.nameRu}»`,
          sublabel: eyrie.leader === 'builder' ? 'Строитель: полные ПО за предмет' : 'Презирающие торговлю: максимум 1 ПО за предмет',
          category: 'card',
          cardId: card.id,
          legal: ev.legal,
          command: { type: 'CRAFT_CARD', cardId: card.id },
          explanation: ev.explanation,
        });
      }
    }

    // Advance automatically past empty/completed Decree columns in view computation
    let colIdx = eyrie.decreeColumnIndex;
    while (colIdx < 4) {
      const col = DECREE_COLUMNS[colIdx]!;
      const remaining = eyrie.decree[col].filter((c) => !eyrie.usedDecreeCardIds.includes(c.id));
      if (remaining.length > 0) break;
      colIdx += 1;
    }

    if (colIdx >= 4) {
      actions.push({
        id: 'eyrie_decree_complete',
        label: 'Весь Указ успешно выполнен → Перейти к Вечеру',
        category: 'phase',
        legal: true,
        command: { type: 'EYRIE_TO_EVENING' },
        explanation: {
          summary: 'Все карты Указа выполнены без Смуты!',
          details: 'Вечером Династии получают победные очки по крайней правой открытой клетке трека гнёзд и добирают карты.',
          lawRef: '7.5.2',
        },
      });
      return actions;
    }

    const activeCol = DECREE_COLUMNS[colIdx]!;
    const remainingCards = eyrie.decree[activeCol].filter(
      (c) => !eyrie.usedDecreeCardIds.includes(c.id),
    );
    const stepChoices: ActionChoice[] = [];

    for (const dCard of remainingCards) {
      const candidates = buildDecreeCardOptions(state, activeCol, dCard);
      stepChoices.push(...candidates);
    }

    if (stepChoices.some((c) => c.legal)) {
      actions.push(...stepChoices);
    } else {
      const birdCount = DECREE_COLUMNS.flatMap((col) => eyrie.decree[col]).filter(
        (c) => c.suit === 'bird',
      ).length;
      actions.push({
        id: 'eyrie_turmoil',
        label: `СМУТА в столбце «${DECREE_NAMES_RU[activeCol]}» (−${birdCount} ПО)`,
        sublabel: 'Невозможно выполнить оставшуюся карту Указа — сменить лидера и перейти к Вечеру',
        category: 'phase',
        legal: true,
        command: { type: 'EYRIE_TRIGGER_TURMOIL' },
        explanation: {
          summary: `Смута! Невозможно выполнить столбец «${DECREE_NAMES_RU[activeCol]}»`,
          details: `По закону Смуты (§ 7.7) Династии теряют по 1 ПО за каждую птичью карту в Указе, включая двух Верных визирей (итого −${birdCount} ПО), сбрасывают Указ, меняют лидера и немедленно переходят к Вечеру.`,
          lawRef: '7.7',
        },
      });
    }
    return actions;
  }

  // Evening
  const vp = EYRIE_ROOST_VP[eyrie.roostsPlaced] ?? 0;
  const drawCount = 1 + (eyrie.roostsPlaced >= 3 ? 1 : 0) + (eyrie.roostsPlaced >= 6 ? 1 : 0);
  actions.push({
    id: 'eyrie_evening_finish',
    label: `Получить +${vp} ПО за гнёзда, взять ${drawCount} карт(ы) и завершить ход`,
    category: 'phase',
    legal: true,
    command: { type: 'EYRIE_EVENING_FINISH' },
    explanation: {
      summary: 'Вечер Крылатых династий',
      details: `За ${eyrie.roostsPlaced} гнёзд на поле начисляется +${vp} ПО (даже если в этом ходу произошла Смута!). Затем добор ${drawCount} карт(ы).`,
      lawRef: '7.6',
    },
  });
  return actions;
}

function buildDecreeCardOptions(
  state: GameState,
  col: EyrieDecreeColumn,
  dCard: DeckCard,
): ActionChoice[] {
  const eyrie = state.factions.eyrie!;
  const opts: ActionChoice[] = [];

  if (col === 'recruit') {
    const recruitCount = eyrie.leader === 'charismatic' ? 2 : 1;
    if (eyrie.warriorSupply < recruitCount) {
      return [];
    }
    for (const c of Object.values(state.board.clearings)) {
      const hasRoost = c.buildings.some((b) => b.faction === 'eyrie' && b.type === 'roost');
      if (!hasRoost || !cardMatchesSuit(dCard.suit, c.suit)) continue;
      if (isClearingBlockedForPlacement(state, c.id, 'eyrie')) continue;
      opts.push({
        id: `eyrie_dec_rec_${dCard.id}_${c.id}`,
        label: `Указ (Вербовка · ${SUIT_NAMES_RU[dCard.suit]}): +${recruitCount} воин. на №${c.id}`,
        sublabel: c.nameRu,
        category: 'map',
        clearingId: c.id,
        cardId: dCard.id,
        legal: true,
        command: { type: 'EYRIE_EXEC_DECREE', decreeColumn: 'recruit', cardId: dCard.id, clearingId: c.id },
        explanation: {
          summary: `Вербовка по карте Указа «${dCard.nameRu}»`,
          details: eyrie.leader === 'charismatic'
            ? 'Лидер Харизматик обязан разместить 2 воинов из запаса (если в запасе остался только 1 воин — начинается Смута!).'
            : 'Размести 1 воина на поляне с гнездом подходящей масти.',
          lawRef: '7.5.2.I',
        },
      });
    }
  } else if (col === 'move') {
    for (const fromC of Object.values(state.board.clearings)) {
      if (!cardMatchesSuit(dCard.suit, fromC.suit)) continue;
      const w = getFactionWarriorCount(fromC, 'eyrie');
      if (w <= 0) continue;
      for (const toC of Object.values(state.board.clearings)) {
        if (fromC.id === toC.id) continue;
        const mv = checkMoveLegality(state, 'eyrie', fromC.id, toC.id);
        if (mv.legal) {
          for (const cnt of Array.from(new Set([1, Math.ceil(w / 2), w]))) {
            opts.push({
              id: `eyrie_dec_mv_${dCard.id}_${fromC.id}_${toC.id}_${cnt}`,
              label: `Указ (Движение · ${SUIT_NAMES_RU[dCard.suit]}): ${cnt} воин. №${fromC.id} → №${toC.id}`,
              sublabel: `${fromC.nameRu} → ${toC.nameRu}`,
              category: 'map',
              clearingId: fromC.id,
              toClearingId: toC.id,
              cardId: dCard.id,
              legal: true,
              command: {
                type: 'EYRIE_EXEC_DECREE',
                decreeColumn: 'move',
                cardId: dCard.id,
                clearingId: fromC.id,
                toClearingId: toC.id,
                count: cnt,
              },
              explanation: mv.explanation,
            });
          }
        }
      }
    }
  } else if (col === 'battle') {
    for (const c of Object.values(state.board.clearings)) {
      if (!cardMatchesSuit(dCard.suit, c.suit)) continue;
      if (getFactionWarriorCount(c, 'eyrie') <= 0) continue;
      for (const seat of state.players) {
        const enemy = seat.faction;
        if (!enemy || enemy === 'eyrie') continue;
        if (getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
          opts.push({
            id: `eyrie_dec_bat_${dCard.id}_${c.id}_${enemy}`,
            label: `Указ (Бой · ${SUIT_NAMES_RU[dCard.suit]}): №${c.id} против ${FACTIONS[enemy].shortRu}`,
            sublabel: c.nameRu,
            category: 'map',
            clearingId: c.id,
            cardId: dCard.id,
            legal: true,
            command: {
              type: 'EYRIE_EXEC_DECREE',
              decreeColumn: 'battle',
              cardId: dCard.id,
              clearingId: c.id,
              targetFaction: enemy,
            },
            explanation: {
              summary: `Бой по Указу на поляне №${c.id}`,
              details: 'В столбце Сражения масть карты Указа должна совпадать с поляной боя.',
              lawRef: '7.5.2.III',
            },
          });
        }
      }
    }
  } else if (col === 'build') {
    if (eyrie.roostsPlaced >= 7) return [];
    for (const c of Object.values(state.board.clearings)) {
      if (!cardMatchesSuit(dCard.suit, c.suit)) continue;
      if (c.buildings.some((b) => b.faction === 'eyrie' && b.type === 'roost')) continue;
      if (getFreeBuildingSlots(c) <= 0) continue;
      if (getClearingRuler(state, c.id).ruler !== 'eyrie') continue;
      if (isClearingBlockedForPlacement(state, c.id, 'eyrie')) continue;
      opts.push({
        id: `eyrie_dec_bld_${dCard.id}_${c.id}`,
        label: `Указ (Стройка · ${SUIT_NAMES_RU[dCard.suit]}): Гнездо на №${c.id}`,
        sublabel: c.nameRu,
        category: 'map',
        clearingId: c.id,
        cardId: dCard.id,
        legal: true,
        command: { type: 'EYRIE_EXEC_DECREE', decreeColumn: 'build', cardId: dCard.id, clearingId: c.id },
        explanation: {
          summary: `Построить Гнездо на поляне №${c.id}`,
          details: 'Нужно править подходящей по масти поляной, где есть свободный слот и ещё нет твоего Гнезда.',
          lawRef: '7.5.2.IV',
        },
      });
    }
  }

  return opts;
}

export function applyEyrieCommand(state: GameState, cmd: GameCommand): boolean {
  const eyrie = state.factions.eyrie;
  const player = getPlayerByFaction(state, 'eyrie');
  if (!eyrie || !player) return false;

  switch (cmd.type) {
    case 'EYRIE_CHOOSE_LEADER': {
      if (!cmd.leaderId) return false;
      if (eyrie.availableLeaders.length === 0) {
        eyrie.availableLeaders = ['builder', 'charismatic', 'commander', 'despot'];
      }
      if (!eyrie.availableLeaders.includes(cmd.leaderId)) return false;
      eyrie.leader = cmd.leaderId;
      eyrie.availableLeaders = eyrie.availableLeaders.filter((l) => l !== cmd.leaderId);

      const viz1: DeckCard = {
        id: 'vizier_1',
        effectId: 'loyal_vizier',
        nameRu: 'Верный визирь',
        suit: 'bird',
        kind: 'persistent',
        craftCost: [],
        textRu: 'Неотъемлемая птичья карта Указа лидера.',
        lawRef: '7.3',
      };
      const viz2: DeckCard = { ...viz1, id: 'vizier_2' };
      eyrie.decree = { recruit: [], move: [], battle: [], build: [] };
      const cols = EYRIE_LEADERS[cmd.leaderId].viziers;
      eyrie.decree[cols[0]].push(viz1);
      eyrie.decree[cols[1]].push(viz2);
      appendLog(state, 'eyrie', `Новым лидером Династий становится «${EYRIE_LEADERS[cmd.leaderId].nameRu}».`, '7.7.4');
      return true;
    }
    case 'EYRIE_EMERGENCY_DRAW': {
      if (state.phase !== 'birdsong' || player.hand.length > 0) return false;
      drawCards(state, 'eyrie', 1);
      appendLog(state, 'eyrie', 'Чрезвычайные приказы: Династии берут 1 карту при пустой руке.', '7.4.1');
      return true;
    }
    case 'EYRIE_NEW_ROOST': {
      if (state.phase !== 'birdsong' || eyrie.roostsPlaced > 0 || !cmd.clearingId) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c || getFreeBuildingSlots(c) <= 0 || isClearingBlockedForPlacement(state, c.id, 'eyrie')) return false;
      c.buildings.push({ id: nextId('roost'), faction: 'eyrie', type: 'roost' });
      eyrie.roostsPlaced = 1;
      recordPhysicalOp(state, {
        faction: 'eyrie',
        kind: 'place_building',
        titleRu: `Поставь новое Гнездо на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      placeWarriorsOnClearing(state, 'eyrie', c.id, 3, 'возрождение Династий');
      appendLog(state, 'eyrie', `Возрождение Династий: новое Гнездо и воины на поляне №${c.id}.`, '7.4.3');
      return true;
    }
    case 'EYRIE_ADD_DECREE': {
      if (state.phase !== 'birdsong' || eyrie.addedToDecreeThisTurn >= 2 || !cmd.cardId || !cmd.decreeColumn) {
        return false;
      }
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId);
      if (idx < 0) return false;
      const card = player.hand[idx]!;
      if (card.suit === 'bird' && eyrie.birdAddedToDecreeThisTurn) return false;
      player.hand.splice(idx, 1);
      eyrie.decree[cmd.decreeColumn].push(card);
      eyrie.addedToDecreeThisTurn += 1;
      if (card.suit === 'bird') eyrie.birdAddedToDecreeThisTurn = true;
      appendLog(
        state,
        'eyrie',
        `Династии добавляют «${card.nameRu}» [${SUIT_NAMES_RU[card.suit]}] в Указ (${DECREE_NAMES_RU[cmd.decreeColumn]}).`,
        '7.4.2',
      );
      return true;
    }
    case 'EYRIE_START_DAYLIGHT': {
      if (state.phase !== 'birdsong') return false;
      if (eyrie.addedToDecreeThisTurn < 1 && player.hand.length > 0) return false;
      state.phase = 'daylight';
      eyrie.decreeColumnIndex = 0;
      eyrie.usedDecreeCardIds = [];
      return true;
    }
    case 'CRAFT_CARD': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      return executeCraftCard(state, 'eyrie', cmd.cardId);
    }
    case 'EYRIE_EXEC_DECREE': {
      if (state.phase !== 'daylight' || !cmd.decreeColumn || !cmd.cardId) return false;
      while (eyrie.decreeColumnIndex < 4) {
        const col = DECREE_COLUMNS[eyrie.decreeColumnIndex]!;
        if (eyrie.decree[col].some((c) => !eyrie.usedDecreeCardIds.includes(c.id))) break;
        eyrie.decreeColumnIndex += 1;
      }
      const expectedCol = DECREE_COLUMNS[eyrie.decreeColumnIndex];
      if (expectedCol !== cmd.decreeColumn) return false;
      const dCard = eyrie.decree[expectedCol].find(
        (c) => c.id === cmd.cardId && !eyrie.usedDecreeCardIds.includes(c.id),
      );
      if (!dCard) return false;

      if (expectedCol === 'recruit') {
        if (!cmd.clearingId) return false;
        const cnt = eyrie.leader === 'charismatic' ? 2 : 1;
        if (eyrie.warriorSupply < cnt) return false;
        const placed = placeWarriorsOnClearing(state, 'eyrie', cmd.clearingId, cnt, 'Указ Династий');
        if (placed < cnt) return false;
      } else if (expectedCol === 'move') {
        if (!cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
        const mv = checkMoveLegality(state, 'eyrie', cmd.clearingId, cmd.toClearingId);
        if (!mv.legal) return false;
        if (!executeMoveWarriors(state, 'eyrie', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry)) {
          return false;
        }
      } else if (expectedCol === 'battle') {
        if (!cmd.clearingId || !cmd.targetFaction) return false;
        if (!startBattle(state, cmd.clearingId, 'eyrie', cmd.targetFaction)) return false;
      } else if (expectedCol === 'build') {
        if (!cmd.clearingId || eyrie.roostsPlaced >= 7) return false;
        const c = state.board.clearings[cmd.clearingId];
        if (!c || getFreeBuildingSlots(c) <= 0 || getClearingRuler(state, c.id).ruler !== 'eyrie') return false;
        if (c.buildings.some((b) => b.faction === 'eyrie' && b.type === 'roost')) return false;
        c.buildings.push({ id: nextId('roost'), faction: 'eyrie', type: 'roost' });
        eyrie.roostsPlaced += 1;
        recordPhysicalOp(state, {
          faction: 'eyrie',
          kind: 'place_building',
          titleRu: `Поставь Гнездо Династий на поляну №${c.id}`,
          detailRu: c.nameRu,
          toClearingId: c.id,
        });
      }

      eyrie.usedDecreeCardIds.push(dCard.id);
      while (eyrie.decreeColumnIndex < 4) {
        const col = DECREE_COLUMNS[eyrie.decreeColumnIndex]!;
        if (eyrie.decree[col].some((c) => !eyrie.usedDecreeCardIds.includes(c.id))) break;
        eyrie.decreeColumnIndex += 1;
      }
      return true;
    }
    case 'EYRIE_TRIGGER_TURMOIL': {
      if (state.phase !== 'daylight') return false;
      let birds = 0;
      for (const col of DECREE_COLUMNS) {
        for (const card of eyrie.decree[col]) {
          if (card.suit === 'bird') birds += 1;
          if (card.effectId !== 'loyal_vizier') {
            routeDiscardedCard(state, card);
          }
        }
        eyrie.decree[col] = [];
      }
      awardVictoryPoints(state, 'eyrie', -birds, `Смута (${birds} птиц в Указе)`, '7.7');
      eyrie.leader = null;
      state.phase = 'evening';
      return true;
    }
    case 'EYRIE_TO_EVENING': {
      state.phase = 'evening';
      return true;
    }
    case 'EYRIE_EVENING_FINISH': {
      if (state.phase !== 'evening' || !eyrie.leader) return false;
      const vp = EYRIE_ROOST_VP[eyrie.roostsPlaced] ?? 0;
      if (vp > 0) {
        awardVictoryPoints(state, 'eyrie', vp, `${eyrie.roostsPlaced} гнёзд на поле`, '7.6.1');
      }
      const drawCount = 1 + (eyrie.roostsPlaced >= 3 ? 1 : 0) + (eyrie.roostsPlaced >= 6 ? 1 : 0);
      drawCards(state, 'eyrie', drawCount);
      return true;
    }
    default:
      return false;
  }
}
