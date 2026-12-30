import { FACTIONS, RELIC_NAMES_RU, SUIT_NAMES_RU } from '../constants';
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
  removeWarriorsFromClearing,
  routeDiscardedCard,
} from '../state-helpers';
import type {
  ActionChoice,
  GameCommand,
  GameState,
  KeepersRetinueColumn,
  RelicType,
  WaystationPairId,
} from '../types';

const PAIR_SIDES: Record<WaystationPairId, [RelicType, RelicType]> = {
  figure_tablet: ['figure', 'tablet'],
  tablet_jewelry: ['tablet', 'jewelry'],
  jewelry_figure: ['jewelry', 'figure'],
};

const RETINUE_COLS: KeepersRetinueColumn[] = ['move', 'battle_delve', 'move_recover'];

export function getKeepersActions(state: GameState): ActionChoice[] {
  const kp = state.factions.keepers;
  const player = getPlayerByFaction(state, 'keepers');
  if (!kp || !player) return [];
  const actions: ActionChoice[] = [];

  if (state.phase === 'birdsong') {
    const anyKeeperOnMap = Object.values(state.board.clearings).some(
      (c) => getTotalPiecesOfFaction(state, c.id, 'keepers') > 0,
    );
    if (!anyKeeperOnMap && kp.waystationsAvailable.length > 0) {
      const pair = kp.waystationsAvailable[0]!;
      const side = PAIR_SIDES[pair][0];
      for (const c of Object.values(state.board.clearings)) {
        if (!c.isCorner || getFreeBuildingSlots(c) <= 0 || isClearingBlockedForPlacement(state, c.id, 'keepers')) continue;
        actions.push({
          id: `kp_reenter_${c.id}`,
          label: `Возвращение в лес: Станция + воин в углу №${c.id}`,
          sublabel: c.nameRu,
          category: 'map',
          clearingId: c.id,
          legal: true,
          command: { type: 'KEEPERS_ENCAMP', clearingId: c.id, waystationPair: pair, waystationSide: side, flag: true },
          explanation: {
            summary: 'На карте нет компонентов Хранителей',
            details: 'Поставь путевую станцию и 1 воина на краевую поляну.',
            lawRef: '15.4.1',
          },
        });
      }
      return actions;
    }

    // Encamp: replace warrior with waystation
    for (const pair of kp.waystationsAvailable) {
      for (const side of PAIR_SIDES[pair]) {
        for (const c of Object.values(state.board.clearings)) {
          if (kp.encampedClearings.includes(c.id)) continue;
          if (getFactionWarriorCount(c, 'keepers') <= 0 || getFreeBuildingSlots(c) <= 0) continue;
          if (c.buildings.some((b) => b.faction === 'keepers' && b.type === `waystation_${side}`)) continue;
          if (isClearingBlockedForPlacement(state, c.id, 'keepers')) continue;
          actions.push({
            id: `kp_encamp_${c.id}_${pair}_${side}`,
            label: `Лагерь на №${c.id}: воин → Станция (${RELIC_NAMES_RU[side]})`,
            sublabel: c.nameRu,
            category: 'map',
            clearingId: c.id,
            legal: true,
            command: { type: 'KEEPERS_ENCAMP', clearingId: c.id, waystationPair: pair, waystationSide: side },
            explanation: {
              summary: 'Разбить путевую станцию',
              details: 'Замени своего воина станцией выбранной стороной вверх (до 1 раза на каждую поляну за Утро).',
              lawRef: '15.4.1',
            },
          });
        }
      }
    }

    // Decamp: replace waystation with warrior
    if (kp.warriorSupply > 0) {
      for (const c of Object.values(state.board.clearings)) {
        if (kp.decampedClearings.includes(c.id) || kp.encampedClearings.includes(c.id)) continue;
        for (const b of c.buildings) {
          if (b.faction !== 'keepers') continue;
          actions.push({
            id: `kp_decamp_${c.id}_${b.id}`,
            label: `Свернуть станцию на №${c.id} → +1 воин`,
            sublabel: c.nameRu,
            category: 'map',
            clearingId: c.id,
            legal: true,
            command: { type: 'KEEPERS_DECAMP', clearingId: c.id, pieceId: b.id },
            explanation: { summary: 'Свернуть лагерь', details: 'Верни станцию на планшет и поставь вместо неё 1 воина.', lawRef: '15.4.2' },
          });
        }
      }
    }

    // Recruit: spend matching card -> +2 warriors at matching Waystation
    if (kp.warriorSupply > 0) {
      for (const c of Object.values(state.board.clearings)) {
        if (!c.buildings.some((b) => b.faction === 'keepers')) continue;
        if (isClearingBlockedForPlacement(state, c.id, 'keepers')) continue;
        for (const card of player.hand) {
          if (!cardMatchesSuit(card.suit, c.suit)) continue;
          actions.push({
            id: `kp_rec_${c.id}_${card.id}`,
            label: `Вербовка на станции №${c.id} за «${card.nameRu}» (+2 воин.)`,
            sublabel: c.nameRu,
            category: 'card',
            clearingId: c.id,
            cardId: card.id,
            legal: true,
            command: { type: 'KEEPERS_RECRUIT', clearingId: c.id, cardId: card.id },
            explanation: {
              summary: 'Нанять 2 воинов у станции',
              details: 'Потрать карту масти поляны со станцией и поставь там 2 воинов Хранителей.',
              lawRef: '15.4.3',
            },
          });
        }
      }
    }

    actions.push({
      id: 'kp_to_daylight',
      label: 'Завершить Утро → Выполнение Свиты (День)',
      category: 'phase',
      legal: true,
      command: { type: 'KEEPERS_TO_DAYLIGHT' },
      explanation: { summary: 'Перейти ко Дню Хранителей', details: 'Днём Хранители мастерят и выполняют карты Свиты слева направо.', lawRef: '15.5' },
    });
    return actions;
  }

  if (state.phase === 'daylight') {
    for (const card of player.hand) {
      if (card.craftCost.length === 0) continue;
      const ev = evaluateCraftCard(state, 'keepers', card);
      actions.push({
        id: `kp_craft_${card.id}`,
        label: `Смастерить «${card.nameRu}» (через Станции)`,
        category: 'card',
        cardId: card.id,
        legal: ev.legal,
        command: { type: 'CRAFT_CARD', cardId: card.id },
        explanation: ev.explanation,
      });
    }

    for (let colIdx = kp.retinueColumnIndex; colIdx < 3; colIdx += 1) {
      const col = RETINUE_COLS[colIdx]!;
      const unused = kp.retinue[col].filter((c) => !kp.usedRetinueCardIds.includes(c.id));
      for (const rCard of unused) {
        if (col === 'move' || col === 'move_recover') {
          for (const c of Object.values(state.board.clearings)) {
            if (!cardMatchesSuit(rCard.suit, c.suit)) continue;
            const w = getFactionWarriorCount(c, 'keepers');
            if (w <= 0) continue;
            for (const toC of Object.values(state.board.clearings)) {
              if (toC.id === c.id) continue;
              const mv = checkMoveLegality(state, 'keepers', c.id, toC.id);
              if (mv.legal) {
                const rel = c.relics[0];
                actions.push({
                  id: `kp_ret_mv_${col}_${rCard.id}_${c.id}_${toC.id}`,
                  label: `Свита (${SUIT_NAMES_RU[rCard.suit]}): движение ${w} воин. №${c.id} → №${toC.id}${rel ? ' (с реликвией!)' : ''}`,
                  sublabel: `${c.nameRu} → ${toC.nameRu}`,
                  category: 'map',
                  clearingId: c.id,
                  toClearingId: toC.id,
                  cardId: rCard.id,
                  legal: true,
                  command: {
                    type: 'KEEPERS_RETINUE_MOVE',
                    retinueColumn: col,
                    cardId: rCard.id,
                    clearingId: c.id,
                    toClearingId: toC.id,
                    count: w,
                    relicId: rel?.id,
                  },
                  explanation: mv.explanation,
                });
              }
            }
          }
        }

        if (col === 'battle_delve') {
          for (const c of Object.values(state.board.clearings)) {
            if (!cardMatchesSuit(rCard.suit, c.suit)) continue;
            if (getFactionWarriorCount(c, 'keepers') <= 0) continue;

            const enemiesHere = state.players
              .map((p) => p.faction)
              .filter((f): f is NonNullable<typeof f> => Boolean(f && f !== 'keepers' && getTotalPiecesOfFaction(state, c.id, f) > 0));

            for (const enemy of enemiesHere) {
              actions.push({
                id: `kp_ret_bat_${rCard.id}_${c.id}_${enemy}`,
                label: `Свита (Бой · ${SUIT_NAMES_RU[rCard.suit]}): №${c.id} против ${FACTIONS[enemy].shortRu}`,
                category: 'map',
                clearingId: c.id,
                cardId: rCard.id,
                legal: true,
                command: { type: 'KEEPERS_RETINUE_BATTLE', cardId: rCard.id, clearingId: c.id, targetFaction: enemy },
                explanation: {
                  summary: 'Бой перед поиском реликвии',
                  details: 'Во втором столбце Свиты при наличии врага на поляне сначала проводится бой.',
                  lawRef: '15.5.2.II',
                },
              });
            }

            if (getClearingRuler(state, c.id).ruler === 'keepers') {
              for (const f of Object.values(state.board.forests)) {
                if (!f.adjacentClearings.includes(c.id) || f.relics.length === 0) continue;
                actions.push({
                  id: `kp_delve_${rCard.id}_${c.id}_${f.id}`,
                  label: `Свита (Поиск реликвии): достать из «${f.nameRu}» на №${c.id}`,
                  sublabel: `Реликвий в лесу: ${f.relics.length}`,
                  category: 'map',
                  clearingId: c.id,
                  cardId: rCard.id,
                  legal: enemiesHere.length === 0,
                  command: { type: 'KEEPERS_DELVE', cardId: rCard.id, clearingId: c.id, forestId: f.id },
                  explanation: {
                    summary: enemiesHere.length === 0
                      ? 'Извлечь древнюю реликвию из леса'
                      : 'На поляне есть враги — по правилам 2-го столбца Свиты сначала нужно сразиться!',
                    details: 'Если ценность найденной реликвии (1–3) окажется выше числа подконтрольных тебе полян вокруг этого леса, эта карта Свиты сбросится (кроме Верного спутника).',
                    lawRef: '15.5.2.II',
                  },
                });
              }
            }
          }
        }

        if (col === 'move_recover') {
          for (const c of Object.values(state.board.clearings)) {
            if (!cardMatchesSuit(rCard.suit, c.suit) || c.relics.length === 0) continue;
            for (const rel of c.relics) {
              const matchingStation = c.buildings.some(
                (b) => b.faction === 'keepers' && b.type === `waystation_${rel.relicType}`,
              );
              actions.push({
                id: `kp_recover_${rCard.id}_${c.id}_${rel.id}`,
                label: `Свита (Возврат): сдать «${RELIC_NAMES_RU[rel.relicType]}» (${rel.value}) на станции №${c.id}`,
                sublabel: matchingStation ? `+${rel.value} ПО (+2 ПО за полный столбец)` : `Нужна станция типа «${RELIC_NAMES_RU[rel.relicType]}»`,
                category: 'map',
                clearingId: c.id,
                cardId: rCard.id,
                legal: matchingStation,
                command: { type: 'KEEPERS_RECOVER', cardId: rCard.id, clearingId: c.id, relicId: rel.id },
                explanation: {
                  summary: matchingStation
                    ? `Вернуть реликвию за +${rel.value} ПО`
                    : `На поляне №${c.id} нет путевой станции типа «${RELIC_NAMES_RU[rel.relicType]}»`,
                  details: 'При возвращении реликвия занимает крайнюю левую свободную ячейку своего ряда на планшете и приносит свои ПО (+2 ПО за закрытие вертикального столбца из 3 видов).',
                  lawRef: '15.5.2.III',
                },
              });
            }
          }
        }
      }
    }

    actions.push({
      id: 'kp_to_evening',
      label: 'Завершить Свиту → Вечер (Снабжение, правка Свиты и добор)',
      category: 'phase',
      legal: true,
      command: { type: 'KEEPERS_TO_EVENING' },
      explanation: {
        summary: 'Перейти к Вечеру Хранителей',
        details: 'Сначала с каждой поляны с 4+ воинами Хранителей снимается по 1 воину, затем можно пополнить Свиту.',
        lawRef: '15.6',
      },
    });
    return actions;
  }

  // Evening: add cards from hand to Retinue (<= 10 total) & finish
  const totalRetinue = RETINUE_COLS.reduce((s, col) => s + kp.retinue[col].length, 0);
  if (totalRetinue < 10) {
    for (const card of player.hand) {
      for (const col of RETINUE_COLS) {
        const colName = col === 'move' ? '1: Движение' : col === 'battle_delve' ? '2: Бой и поиск' : '3: Возврат';
        actions.push({
          id: `kp_add_ret_${card.id}_${col}`,
          label: `В Свиту (${colName}): «${card.nameRu}» [${SUIT_NAMES_RU[card.suit]}]`,
          sublabel: `Карт в Свите: ${totalRetinue}/10`,
          category: 'card',
          cardId: card.id,
          legal: true,
          command: { type: 'KEEPERS_ADD_RETINUE', cardId: card.id, retinueColumn: col },
          explanation: {
            summary: 'Пополнить Свиту картой с руки',
            details: 'Максимум в Свите может находиться до 10 карт.',
            lawRef: '15.6.2',
          },
        });
      }
    }
  }

  const stationsOnMap = 3 - kp.waystationsAvailable.length;
  actions.push({
    id: 'kp_evening_finish',
    label: `Добрать карты (${1 + stationsOnMap}) и завершить ход`,
    category: 'phase',
    legal: true,
    command: { type: 'KEEPERS_EVENING_FINISH' },
    explanation: {
      summary: 'Вечерний добор Хранителей',
      details: `Хранители берут 1 карту + по 1 за каждую путевую станцию на карте (${1 + stationsOnMap}).`,
      lawRef: '15.6.3',
    },
  });
  return actions;
}

export function applyKeepersCommand(state: GameState, cmd: GameCommand): boolean {
  const kp = state.factions.keepers;
  const player = getPlayerByFaction(state, 'keepers');
  if (!kp || !player) return false;

  switch (cmd.type) {
    case 'KEEPERS_ENCAMP': {
      if (state.phase !== 'birdsong' || !cmd.clearingId || !cmd.waystationPair || !cmd.waystationSide) return false;
      if (!kp.waystationsAvailable.includes(cmd.waystationPair)) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c || getFreeBuildingSlots(c) <= 0 || isClearingBlockedForPlacement(state, c.id, 'keepers')) return false;

      if (!cmd.flag) {
        if ((c.warriors.keepers ?? 0) <= 0) return false;
        removeWarriorsFromClearing(state, c.id, 'keepers', 1, null);
      } else {
        placeWarriorsOnClearing(state, 'keepers', c.id, 1, 'возвращение Хранителей');
      }

      kp.waystationsAvailable = kp.waystationsAvailable.filter((p) => p !== cmd.waystationPair);
      kp.encampedClearings.push(c.id);
      const bType = `waystation_${cmd.waystationSide}` as const;
      c.buildings.push({
        id: nextId('station'),
        faction: 'keepers',
        type: bType,
        waystationPair: cmd.waystationPair,
      });
      recordPhysicalOp(state, {
        faction: 'keepers',
        kind: 'place_building',
        titleRu: `Поставь Станцию Хранителей (${RELIC_NAMES_RU[cmd.waystationSide]}) на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      return true;
    }
    case 'KEEPERS_DECAMP': {
      if (state.phase !== 'birdsong' || !cmd.clearingId || !cmd.pieceId || kp.warriorSupply <= 0) return false;
      const c = state.board.clearings[cmd.clearingId];
      const idx = c?.buildings.findIndex((b) => b.id === cmd.pieceId && b.faction === 'keepers') ?? -1;
      if (!c || idx < 0) return false;
      const [b] = c.buildings.splice(idx, 1);
      if (b?.waystationPair) kp.waystationsAvailable.push(b.waystationPair);
      kp.decampedClearings.push(c.id);
      placeWarriorsOnClearing(state, 'keepers', c.id, 1, 'свёрнута станция Хранителей');
      return true;
    }
    case 'KEEPERS_RECRUIT': {
      if (state.phase !== 'birdsong' || !cmd.clearingId || !cmd.cardId || kp.warriorSupply <= 0) return false;
      const c = state.board.clearings[cmd.clearingId];
      const idx = player.hand.findIndex((card) => card.id === cmd.cardId && cardMatchesSuit(card.suit, c?.suit ?? 'fox'));
      if (!c || idx < 0 || !c.buildings.some((b) => b.faction === 'keepers')) return false;
      const [spent] = player.hand.splice(idx, 1);
      if (spent) routeDiscardedCard(state, spent);
      placeWarriorsOnClearing(state, 'keepers', c.id, 2, 'вербовка у станции Хранителей');
      return true;
    }
    case 'KEEPERS_TO_DAYLIGHT': {
      state.phase = 'daylight';
      kp.retinueColumnIndex = 0;
      kp.usedRetinueCardIds = [];
      return true;
    }
    case 'CRAFT_CARD': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      return executeCraftCard(state, 'keepers', cmd.cardId);
    }
    case 'KEEPERS_RETINUE_MOVE': {
      if (state.phase !== 'daylight' || !cmd.retinueColumn || !cmd.cardId || !cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
      const colIdx = RETINUE_COLS.indexOf(cmd.retinueColumn);
      if (colIdx < kp.retinueColumnIndex) return false;
      const mv = checkMoveLegality(state, 'keepers', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal || !executeMoveWarriors(state, 'keepers', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry, false, cmd.relicId)) return false;
      kp.retinueColumnIndex = colIdx;
      kp.usedRetinueCardIds.push(cmd.cardId);
      return true;
    }
    case 'KEEPERS_RETINUE_BATTLE': {
      if (state.phase !== 'daylight' || !cmd.cardId || !cmd.clearingId || !cmd.targetFaction) return false;
      if (kp.retinueColumnIndex > 1) return false;
      if (!startBattle(state, cmd.clearingId, 'keepers', cmd.targetFaction)) return false;
      kp.retinueColumnIndex = 1;
      kp.usedRetinueCardIds.push(cmd.cardId);
      return true;
    }
    case 'KEEPERS_DELVE': {
      if (state.phase !== 'daylight' || !cmd.cardId || !cmd.clearingId || !cmd.forestId) return false;
      const c = state.board.clearings[cmd.clearingId];
      const f = state.board.forests[cmd.forestId];
      if (!c || !f || !f.adjacentClearings.includes(c.id) || f.relics.length === 0) return false;
      if (getClearingRuler(state, c.id).ruler !== 'keepers') return false;

      const relic = f.relics.pop()!;
      relic.revealed = true;
      c.relics.push(relic);
      kp.retinueColumnIndex = 1;
      kp.usedRetinueCardIds.push(cmd.cardId);

      const ruledAdj = f.adjacentClearings.filter(
        (cid) => getClearingRuler(state, cid).ruler === 'keepers',
      ).length;
      recordPhysicalOp(state, {
        faction: 'keepers',
        kind: 'place_relic',
        titleRu: `Переложи Реликвию из леса «${f.nameRu}» на поляну №${c.id} и открой её (${RELIC_NAMES_RU[relic.relicType]} · ${relic.value})`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });

      if (ruledAdj < relic.value) {
        discardRetinueCardIfNotFaithful(state, 'battle_delve', cmd.cardId);
        appendLog(
          state,
          'keepers',
          `Поиск реликвии: найдена «${RELIC_NAMES_RU[relic.relicType]}» (${relic.value}), но под контролем лишь ${ruledAdj} полян у леса — карта Свиты потеряна.`,
          '15.5.2.II',
        );
      } else {
        appendLog(state, 'keepers', `Успешный поиск: найдена реликвия «${RELIC_NAMES_RU[relic.relicType]}» (${relic.value})!`, '15.5.2.II');
      }
      return true;
    }
    case 'KEEPERS_RECOVER': {
      if (state.phase !== 'daylight' || !cmd.cardId || !cmd.clearingId || !cmd.relicId) return false;
      const c = state.board.clearings[cmd.clearingId];
      const rIdx = c?.relics.findIndex((r) => r.id === cmd.relicId) ?? -1;
      if (!c || rIdx < 0) return false;
      const relic = c.relics[rIdx]!;
      if (!c.buildings.some((b) => b.faction === 'keepers' && b.type === `waystation_${relic.relicType}`)) {
        return false;
      }

      c.relics.splice(rIdx, 1);
      kp.retinueColumnIndex = 2;
      kp.usedRetinueCardIds.push(cmd.cardId);

      const row = kp.recoveredBoard[relic.relicType];
      const slotIdx = row.findIndex((x) => x === null);
      if (slotIdx >= 0) row[slotIdx] = relic;

      let totalVp = relic.value;
      if (
        slotIdx >= 0 &&
        kp.recoveredBoard.figure[slotIdx] &&
        kp.recoveredBoard.tablet[slotIdx] &&
        kp.recoveredBoard.jewelry[slotIdx]
      ) {
        totalVp += 2;
      }
      recordPhysicalOp(state, {
        faction: 'keepers',
        kind: 'remove_relic',
        titleRu: `Сними Реликвию (${RELIC_NAMES_RU[relic.relicType]} · ${relic.value}) с поляны №${c.id} на планшет Хранителей`,
        detailRu: c.nameRu,
        fromClearingId: c.id,
      });
      awardVictoryPoints(state, 'keepers', totalVp, `возвращена реликвия «${RELIC_NAMES_RU[relic.relicType]}»`, '15.5.2.III');

      const ruledSuitCount = Object.values(state.board.clearings).filter(
        (cl) => cl.suit === c.suit && getClearingRuler(state, cl.id).ruler === 'keepers',
      ).length;
      if (ruledSuitCount < relic.value) {
        discardRetinueCardIfNotFaithful(state, 'move_recover', cmd.cardId);
      }
      return true;
    }
    case 'KEEPERS_TO_EVENING': {
      for (const c of Object.values(state.board.clearings)) {
        if (getFactionWarriorCount(c, 'keepers') >= 4) {
          removeWarriorsFromClearing(state, c.id, 'keepers', 1, null);
          appendLog(state, 'keepers', `Снабжение: снят 1 лишний воин Хранителей с переполненной поляны №${c.id}.`, '15.6.1');
        }
      }
      state.phase = 'evening';
      return true;
    }
    case 'KEEPERS_ADD_RETINUE': {
      if (state.phase !== 'evening' || !cmd.cardId || !cmd.retinueColumn) return false;
      const total = RETINUE_COLS.reduce((s, col) => s + kp.retinue[col].length, 0);
      if (total >= 10) return false;
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId);
      if (idx < 0) return false;
      const [card] = player.hand.splice(idx, 1);
      if (card) kp.retinue[cmd.retinueColumn].push(card);
      return true;
    }
    case 'KEEPERS_EVENING_FINISH': {
      if (state.phase !== 'evening') return false;
      const stationsOnMap = 3 - kp.waystationsAvailable.length;
      drawCards(state, 'keepers', 1 + stationsOnMap);
      return true;
    }
    default:
      return false;
  }
}

function discardRetinueCardIfNotFaithful(
  state: GameState,
  col: KeepersRetinueColumn,
  cardId: string,
): void {
  const kp = state.factions.keepers;
  if (!kp) return;
  const idx = kp.retinue[col].findIndex((c) => c.id === cardId);
  if (idx < 0) return;
  const card = kp.retinue[col][idx]!;
  if (card.effectId === 'faithful_retainer') return;
  kp.retinue[col].splice(idx, 1);
  routeDiscardedCard(state, card);
}
