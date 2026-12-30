import { FACTIONS } from './constants';
import {
  areAdjacentByOpenPath,
  cardMatchesSuit,
  checkMoveLegality,
  getClearingRuler,
  getFactionWarriorCount,
  getPlayerByFaction,
  getTotalPiecesOfFaction,
  isClearingBlockedForPlacement,
} from './board-rules';
import { startBattle } from './combat';
import { randomInt } from './rng';
import {
  appendLog,
  awardVictoryPoints,
  drawCards,
  executeMoveWarriors,
  placeWarriorsOnClearing,
  recordPhysicalOp,
  removeWarriorsFromClearing,
  routeDiscardedCard,
} from './state-helpers';
import type { ActionChoice, FactionId, GameCommand, GameState } from './types';

export function getSharedCardAndMapActions(
  state: GameState,
  faction: FactionId,
): ActionChoice[] {
  const player = getPlayerByFaction(state, faction);
  if (!player) return [];
  const actions: ActionChoice[] = [];

  // Mountain Map: Clear Rubble in Daylight (+1 VP! § 16.2)
  if (state.phase === 'daylight' && state.board.mapId === 'mountain') {
    for (const p of state.board.paths) {
      if (!p.closed) continue;
      const cA = state.board.clearings[p.from]!;
      const cB = state.board.clearings[p.to]!;
      for (const card of player.hand) {
        if (cardMatchesSuit(card.suit, cA.suit) || cardMatchesSuit(card.suit, cB.suit)) {
          actions.push({
            id: `clear_rubble_${p.from}_${p.to}_${card.id}`,
            label: `Расчистить завал №${p.from} ↔ №${p.to} за «${card.nameRu}» (+1 ПО)`,
            sublabel: `${cA.nameRu} ↔ ${cB.nameRu}`,
            category: 'map',
            clearingId: p.from,
            toClearingId: p.to,
            cardId: card.id,
            legal: true,
            command: { type: 'CLEAR_MOUNTAIN_PATH', clearingId: p.from, toClearingId: p.to, cardId: card.id },
            explanation: {
              summary: 'Открыть заваленную горную тропу за +1 ПО',
              details: 'Раз в ход? Нет — любое число раз днём можно потратить карту масти любого из концов закрытой тропы, навсегда убрать жетон завала и получить +1 ПО!',
              lawRef: '16.2',
            },
          });
        }
      }
    }
  }

  // Dominance: Activate from hand or claim from Available Dominance display (§ 3.3)
  if (state.phase === 'daylight') {
    for (const dom of state.availableDominance) {
      for (const card of player.hand) {
        const matches = dom.suit === 'bird' ? card.suit === 'bird' : cardMatchesSuit(card.suit, dom.suit);
        if (matches) {
          actions.push({
            id: `claim_dom_${dom.id}_${card.id}`,
            label: `Забрать «${dom.nameRu}» с витрины за «${card.nameRu}»`,
            category: 'card',
            cardId: card.id,
            legal: true,
            command: { type: 'CLAIM_DOMINANCE', pieceId: dom.id, cardId: card.id },
            explanation: {
              summary: 'Взять сброшенную карту Превосходства в руку',
              details: 'Днём любой игрок может потратить карту совпадающей масти, чтобы забрать лежащую в открытом доступе карту Превосходства себе в руку.',
              lawRef: '3.3.3',
            },
          });
        }
      }
    }

    for (const card of player.hand) {
      if (card.kind !== 'dominance') continue;
      const canPlay = player.score >= 10 && player.dominanceSuit === null && player.coalitionWith === null;
      if (faction === 'vagabond' || faction === 'vagabond2') {
        if (state.players.length >= 4) {
          const candidates = state.players.filter(
            (p) => p.faction && p.faction !== faction && p.coalitionWith === null,
          );
          const minScore = Math.min(...candidates.map((p) => p.score));
          for (const target of candidates.filter((p) => p.score === minScore)) {
            actions.push({
              id: `coalition_${card.id}_${target.faction}`,
              label: `Коалиция с ${FACTIONS[target.faction!].shortRu} («${card.nameRu}»)`,
              sublabel: canPlay ? 'Общая победа вместо личных очков!' : 'Нужно набрать минимум 10 ПО',
              category: 'card',
              cardId: card.id,
              legal: canPlay,
              command: { type: 'ACTIVATE_DOMINANCE', cardId: card.id, targetFaction: target.faction! },
              explanation: {
                summary: 'Сформировать Коалицию Бродяги (§ 9.2.8)',
                details: 'В партии от 4 игроков при 10+ ПО Бродяга активирует карту Превосходства, чтобы вступить в неразрывную коалицию с отстающим соперником.',
                lawRef: '9.2.8',
              },
            });
          }
        }
      } else {
        actions.push({
          id: `activate_dom_${card.id}`,
          label: `Активировать «${card.nameRu}»`,
          sublabel: canPlay ? 'Сменит условие победы на контроль полян!' : `Нужно 10+ ПО (сейчас ${player.score})`,
          category: 'card',
          cardId: card.id,
          legal: canPlay,
          command: { type: 'ACTIVATE_DOMINANCE', cardId: card.id },
          explanation: {
            summary: canPlay ? 'Сменить условие победы на Превосходство' : 'Для активации Превосходства нужно не менее 10 ПО',
            details: card.textRu,
            lawRef: '3.3.1',
          },
        });
      }
    }
  }

  // Crafted Persistent Card Active Powers
  for (const pCard of player.craftedCards) {
    const usedToday = player.usedPersistentIdsThisTurn.includes(pCard.id);

    if (pCard.effectId === 'royal_claim' && state.phase === 'birdsong') {
      const ruled = Object.values(state.board.clearings).filter(
        (c) => getClearingRuler(state, c.id).ruler === faction,
      ).length;
      actions.push({
        id: `use_royal_${pCard.id}`,
        label: `Королевская заявка (сбросить → +${ruled} ПО)`,
        category: 'card',
        cardId: pCard.id,
        legal: ruled > 0,
        command: { type: 'USE_PERSISTENT', cardId: pCard.id },
        explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
      });
    } else if (pCard.effectId === 'stand_and_deliver' && state.phase === 'birdsong' && !usedToday) {
      for (const other of state.players) {
        if (!other.faction || other.faction === faction || other.hand.length === 0) continue;
        actions.push({
          id: `use_sad_${pCard.id}_${other.faction}`,
          label: `Кошелёк или жизнь: взять карту у ${FACTIONS[other.faction].shortRu} (ему +1 ПО)`,
          category: 'card',
          cardId: pCard.id,
          legal: true,
          command: { type: 'USE_PERSISTENT', cardId: pCard.id, targetFaction: other.faction },
          explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
        });
      }
    } else if (pCard.effectId === 'better_burrow_bank' && state.phase === 'birdsong' && !usedToday) {
      for (const other of state.players) {
        if (!other.faction || other.faction === faction) continue;
        actions.push({
          id: `use_bank_${pCard.id}_${other.faction}`,
          label: `Надёжный банк: +1 карта тебе и ${FACTIONS[other.faction].shortRu}`,
          category: 'card',
          cardId: pCard.id,
          legal: true,
          command: { type: 'USE_PERSISTENT', cardId: pCard.id, targetFaction: other.faction },
          explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
        });
      }
    } else if (pCard.effectId === 'saboteurs' && state.phase === 'birdsong') {
      for (const other of state.players) {
        if (!other.faction || other.faction === faction) continue;
        for (const enemyCard of other.craftedCards) {
          actions.push({
            id: `use_sab_${pCard.id}_${enemyCard.id}`,
            label: `Диверсанты: уничтожить «${enemyCard.nameRu}» у ${FACTIONS[other.faction].shortRu}`,
            category: 'card',
            cardId: pCard.id,
            legal: true,
            command: { type: 'USE_PERSISTENT', cardId: pCard.id, targetFaction: other.faction, pieceId: enemyCard.id },
            explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
          });
        }
      }
    } else if (pCard.effectId === 'false_orders' && state.phase === 'birdsong') {
      for (const c of Object.values(state.board.clearings)) {
        for (const other of state.players) {
          const ef = other.faction;
          if (!ef || ef === faction || ef === 'vagabond' || ef === 'vagabond2') continue;
          const w = c.warriors[ef] ?? 0;
          if (w <= 0) continue;
          for (const toC of Object.values(state.board.clearings)) {
            if (toC.id !== c.id && areAdjacentByOpenPath(state, c.id, toC.id)) {
              actions.push({
                id: `use_fo_${pCard.id}_${ef}_${c.id}_${toC.id}`,
                label: `Ложные приказы: увести ${Math.ceil(w / 2)} воин. ${FACTIONS[ef].shortRu} №${c.id} → №${toC.id}`,
                category: 'card',
                cardId: pCard.id,
                legal: true,
                command: { type: 'USE_PERSISTENT', cardId: pCard.id, targetFaction: ef, clearingId: c.id, toClearingId: toC.id },
                explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
              });
            }
          }
        }
      }
    } else if (pCard.effectId === 'tax_collector' && state.phase === 'daylight' && !usedToday) {
      for (const c of Object.values(state.board.clearings)) {
        if ((c.warriors[faction] ?? 0) > 0) {
          actions.push({
            id: `use_tax_${pCard.id}_${c.id}`,
            label: `Сборщик налогов: снять своего воина с №${c.id} → +1 карта`,
            category: 'card',
            cardId: pCard.id,
            clearingId: c.id,
            legal: true,
            command: { type: 'USE_PERSISTENT', cardId: pCard.id, clearingId: c.id },
            explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
          });
        }
      }
    } else if (pCard.effectId === 'codebreakers' && state.phase === 'daylight' && !usedToday) {
      for (const other of state.players) {
        if (!other.faction || other.faction === faction || other.faction === 'riverfolk') continue;
        actions.push({
          id: `use_cb_${pCard.id}_${other.faction}`,
          label: `Дешифровщики: вскрыть руку ${FACTIONS[other.faction].shortRu}`,
          category: 'card',
          cardId: pCard.id,
          legal: true,
          command: { type: 'USE_PERSISTENT', cardId: pCard.id, targetFaction: other.faction },
          explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
        });
      }
    } else if (pCard.effectId === 'command_warren' && state.phase === 'daylight' && !usedToday) {
      for (const c of Object.values(state.board.clearings)) {
        if (getFactionWarriorCount(c, faction) <= 0) continue;
        for (const other of state.players) {
          if (other.faction && other.faction !== faction && getTotalPiecesOfFaction(state, c.id, other.faction) > 0) {
            actions.push({
              id: `use_cw_${pCard.id}_${c.id}_${other.faction}`,
              label: `Командный пункт: бой на №${c.id} против ${FACTIONS[other.faction].shortRu}`,
              category: 'card',
              cardId: pCard.id,
              clearingId: c.id,
              legal: true,
              command: { type: 'USE_PERSISTENT', cardId: pCard.id, clearingId: c.id, targetFaction: other.faction },
              explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
            });
          }
        }
      }
    } else if (pCard.effectId === 'propaganda_bureau' && state.phase === 'daylight' && !usedToday) {
      for (const c of Object.values(state.board.clearings)) {
        if (isClearingBlockedForPlacement(state, c.id, faction)) continue;
        for (const hCard of player.hand) {
          if (!cardMatchesSuit(hCard.suit, c.suit)) continue;
          for (const other of state.players) {
            const ef = other.faction;
            if (!ef || ef === faction || ef === 'vagabond' || ef === 'vagabond2') continue;
            if ((c.warriors[ef] ?? 0) > 0) {
              actions.push({
                id: `use_pb_${pCard.id}_${c.id}_${ef}_${hCard.id}`,
                label: `Бюро пропаганды: завербовать воина ${FACTIONS[ef].shortRu} на №${c.id} за «${hCard.nameRu}»`,
                category: 'card',
                cardId: pCard.id,
                clearingId: c.id,
                legal: true,
                command: { type: 'USE_PERSISTENT', cardId: pCard.id, clearingId: c.id, targetFaction: ef, pieceId: hCard.id },
                explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
              });
            }
          }
        }
      }
    } else if (pCard.effectId === 'cobbler' && state.phase === 'evening' && !usedToday) {
      for (const c of Object.values(state.board.clearings)) {
        const w = getFactionWarriorCount(c, faction);
        if (w <= 0) continue;
        for (const toC of Object.values(state.board.clearings)) {
          if (toC.id === c.id) continue;
          const mv = checkMoveLegality(state, faction, c.id, toC.id);
          if (mv.legal) {
            actions.push({
              id: `use_cob_${pCard.id}_${c.id}_${toC.id}`,
              label: `Сапожник: переместить отряд (${w}) №${c.id} → №${toC.id}`,
              category: 'card',
              cardId: pCard.id,
              clearingId: c.id,
              toClearingId: toC.id,
              legal: true,
              command: { type: 'USE_PERSISTENT', cardId: pCard.id, clearingId: c.id, toClearingId: toC.id, count: w },
              explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
            });
          }
        }
      }
    } else if (pCard.effectId === 'charm_offensive' && state.phase === 'evening' && !usedToday) {
      for (const other of state.players) {
        if (!other.faction || other.faction === faction) continue;
        actions.push({
          id: `use_charm_${pCard.id}_${other.faction}`,
          label: `Обаяние: взять +1 карту (${FACTIONS[other.faction].shortRu} получит +1 ПО)`,
          category: 'card',
          cardId: pCard.id,
          legal: true,
          command: { type: 'USE_PERSISTENT', cardId: pCard.id, targetFaction: other.faction },
          explanation: { summary: pCard.nameRu, details: pCard.textRu, lawRef: '4.1' },
        });
      }
    }
  }

  return actions;
}

export function applySharedCardOrMapCommand(
  state: GameState,
  faction: FactionId,
  cmd: GameCommand,
): boolean {
  const player = getPlayerByFaction(state, faction);
  if (!player) return false;

  switch (cmd.type) {
    case 'CLEAR_MOUNTAIN_PATH': {
      if (state.phase !== 'daylight' || !cmd.clearingId || !cmd.toClearingId || !cmd.cardId) return false;
      const edge = state.board.paths.find(
        (p) =>
          p.closed &&
          ((p.from === cmd.clearingId && p.to === cmd.toClearingId) ||
            (p.from === cmd.toClearingId && p.to === cmd.clearingId)),
      );
      if (!edge) return false;
      const cA = state.board.clearings[edge.from]!;
      const cB = state.board.clearings[edge.to]!;
      const idx = player.hand.findIndex(
        (c) => c.id === cmd.cardId && (cardMatchesSuit(c.suit, cA.suit) || cardMatchesSuit(c.suit, cB.suit)),
      );
      if (idx < 0) return false;
      const [spent] = player.hand.splice(idx, 1);
      if (spent) routeDiscardedCard(state, spent);
      edge.closed = false;
      recordPhysicalOp(state, {
        faction,
        kind: 'open_path',
        titleRu: `Сними маркер Завала с тропы между полянами №${edge.from} и №${edge.to}`,
        detailRu: `${cA.nameRu} ↔ ${cB.nameRu}`,
        fromClearingId: edge.from,
        toClearingId: edge.to,
      });
      awardVictoryPoints(state, faction, 1, `расчистка перевала №${edge.from}–№${edge.to}`, '16.2');
      return true;
    }
    case 'CLAIM_DOMINANCE': {
      if (state.phase !== 'daylight' || !cmd.pieceId || !cmd.cardId) return false;
      const dIdx = state.availableDominance.findIndex((d) => d.id === cmd.pieceId);
      if (dIdx < 0) return false;
      const dom = state.availableDominance[dIdx]!;
      const cIdx = player.hand.findIndex((c) =>
        c.id === cmd.cardId && (dom.suit === 'bird' ? c.suit === 'bird' : cardMatchesSuit(c.suit, dom.suit)),
      );
      if (cIdx < 0) return false;
      const [spent] = player.hand.splice(cIdx, 1);
      if (spent) routeDiscardedCard(state, spent);
      state.availableDominance.splice(dIdx, 1);
      player.hand.push(dom);
      appendLog(state, faction, `${FACTIONS[faction].shortRu} забирает карту «${dom.nameRu}» с витрины.`, '3.3.3');
      return true;
    }
    case 'ACTIVATE_DOMINANCE': {
      if (state.phase !== 'daylight' || player.score < 10 || !cmd.cardId) return false;
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId && c.kind === 'dominance');
      if (idx < 0) return false;
      const [dom] = player.hand.splice(idx, 1);
      if (!dom) return false;

      if (faction === 'vagabond' || faction === 'vagabond2') {
        if (!cmd.targetFaction || state.players.length < 4) return false;
        player.coalitionWith = cmd.targetFaction;
        player.score = 0;
        appendLog(state, faction, `КОАЛИЦИЯ! ${FACTIONS[faction].nameRu} объединяется с ${FACTIONS[cmd.targetFaction].nameRu}!`, '9.2.8');
        return true;
      }

      player.dominanceSuit = dom.suit;
      player.score = 0;
      appendLog(state, faction, `${FACTIONS[faction].nameRu} активирует «${dom.nameRu}»! Маркер очков снят с трека.`, '3.3.1');
      return true;
    }
    case 'USE_PERSISTENT': {
      if (!cmd.cardId) return false;
      const pIdx = player.craftedCards.findIndex((c) => c.id === cmd.cardId);
      if (pIdx < 0) return false;
      const pCard = player.craftedCards[pIdx]!;

      if (pCard.effectId === 'royal_claim' && state.phase === 'birdsong') {
        const ruled = Object.values(state.board.clearings).filter(
          (c) => getClearingRuler(state, c.id).ruler === faction,
        ).length;
        player.craftedCards.splice(pIdx, 1);
        routeDiscardedCard(state, pCard);
        awardVictoryPoints(state, faction, ruled, 'Королевская заявка', '4.1');
        return true;
      }
      if (pCard.effectId === 'stand_and_deliver' && cmd.targetFaction) {
        const tSeat = getPlayerByFaction(state, cmd.targetFaction);
        if (!tSeat || tSeat.hand.length === 0) return false;
        player.usedPersistentIdsThisTurn.push(pCard.id);
        const rIdx = randomInt(tSeat.hand.length);
        const [stolen] = tSeat.hand.splice(rIdx, 1);
        if (stolen) player.hand.push(stolen);
        awardVictoryPoints(state, cmd.targetFaction, 1, 'компенсация за «Кошелёк или жизнь»', '4.1');
        return true;
      }
      if (pCard.effectId === 'better_burrow_bank' && cmd.targetFaction) {
        player.usedPersistentIdsThisTurn.push(pCard.id);
        drawCards(state, faction, 1);
        drawCards(state, cmd.targetFaction, 1);
        return true;
      }
      if (pCard.effectId === 'saboteurs' && cmd.targetFaction && cmd.pieceId) {
        const tSeat = getPlayerByFaction(state, cmd.targetFaction);
        const eIdx = tSeat?.craftedCards.findIndex((c) => c.id === cmd.pieceId) ?? -1;
        if (!tSeat || eIdx < 0) return false;
        const [destroyed] = tSeat.craftedCards.splice(eIdx, 1);
        if (destroyed) routeDiscardedCard(state, destroyed);
        player.craftedCards.splice(pIdx, 1);
        routeDiscardedCard(state, pCard);
        appendLog(state, faction, `Диверсанты уничтожают «${destroyed?.nameRu}» у ${FACTIONS[cmd.targetFaction].shortRu}!`, '4.1');
        return true;
      }
      if (pCard.effectId === 'false_orders' && cmd.targetFaction && cmd.clearingId && cmd.toClearingId) {
        const c = state.board.clearings[cmd.clearingId];
        const w = c?.warriors[cmd.targetFaction] ?? 0;
        if (!c || w <= 0) return false;
        player.craftedCards.splice(pIdx, 1);
        routeDiscardedCard(state, pCard);
        return executeMoveWarriors(state, cmd.targetFaction, cmd.clearingId, cmd.toClearingId, Math.ceil(w / 2));
      }
      if (pCard.effectId === 'tax_collector' && cmd.clearingId) {
        player.usedPersistentIdsThisTurn.push(pCard.id);
        removeWarriorsFromClearing(state, cmd.clearingId, faction, 1, null);
        drawCards(state, faction, 1);
        return true;
      }
      if (pCard.effectId === 'codebreakers' && cmd.targetFaction) {
        player.usedPersistentIdsThisTurn.push(pCard.id);
        const list = (state.revealedHandsTo[faction] ??= []);
        if (!list.includes(cmd.targetFaction)) list.push(cmd.targetFaction);
        appendLog(state, faction, `Дешифровщики: ${FACTIONS[faction].shortRu} просматривает руку ${FACTIONS[cmd.targetFaction].shortRu}.`, '4.1');
        return true;
      }
      if (pCard.effectId === 'command_warren' && cmd.clearingId && cmd.targetFaction) {
        player.usedPersistentIdsThisTurn.push(pCard.id);
        return startBattle(state, cmd.clearingId, faction, cmd.targetFaction);
      }
      if (pCard.effectId === 'propaganda_bureau' && cmd.clearingId && cmd.targetFaction && cmd.pieceId) {
        const hIdx = player.hand.findIndex((c) => c.id === cmd.pieceId);
        if (hIdx < 0) return false;
        const [spent] = player.hand.splice(hIdx, 1);
        if (spent) routeDiscardedCard(state, spent);
        player.usedPersistentIdsThisTurn.push(pCard.id);
        removeWarriorsFromClearing(state, cmd.clearingId, cmd.targetFaction, 1, faction);
        placeWarriorsOnClearing(state, faction, cmd.clearingId, 1, 'Бюро пропаганды');
        return true;
      }
      if (pCard.effectId === 'cobbler' && cmd.clearingId && cmd.toClearingId && cmd.count) {
        player.usedPersistentIdsThisTurn.push(pCard.id);
        const mv = checkMoveLegality(state, faction, cmd.clearingId, cmd.toClearingId);
        return mv.legal && executeMoveWarriors(state, faction, cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry);
      }
      if (pCard.effectId === 'charm_offensive' && cmd.targetFaction) {
        player.usedPersistentIdsThisTurn.push(pCard.id);
        drawCards(state, faction, 1);
        awardVictoryPoints(state, cmd.targetFaction, 1, 'Обаяние соперника', '4.1');
        return true;
      }
      return false;
    }
    default:
      return false;
  }
}
