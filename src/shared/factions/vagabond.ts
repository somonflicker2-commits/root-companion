import { FACTIONS, ITEM_NAMES_RU, SUIT_NAMES_RU } from '../constants';
import {
  areAdjacentByOpenPath,
  evaluateCraftCard,
  getFactionWarriorCount,
  getPlayerByFaction,
  getTotalPiecesOfFaction,
} from '../board-rules';
import { startBattle } from '../combat';
import { executeCraftCard } from '../crafting';
import { nextId } from '../rng';
import {
  appendLog,
  awardVictoryPoints,
  drawCards,
  executeMoveWarriors,
  recordPhysicalOp,
  removeComponentFromClearing,
  removeWarriorsFromClearing,
} from '../state-helpers';
import type { ActionChoice, GameCommand, GameState, ItemType, VagabondItem } from '../types';
import { appendVagabondRoleActions, executeVagabondRoleSpecial } from './vagabond-specials';

function findReadyItem(items: VagabondItem[], type: ItemType): VagabondItem | undefined {
  return items.find((it) => it.type === type && !it.exhausted && !it.damaged);
}

function countReadyItems(items: VagabondItem[], type: ItemType): number {
  return items.filter((it) => it.type === type && !it.exhausted && !it.damaged).length;
}

function hasHostileWarriors(state: GameState, vagFaction: 'vagabond' | 'vagabond2', clearingId: number): boolean {
  const vag = state.factions[vagFaction]!;
  const c = state.board.clearings[clearingId];
  if (!c) return false;
  for (const [enemy, rel] of Object.entries(vag.relations)) {
    if (rel === 'hostile' && getFactionWarriorCount(c, enemy as keyof typeof FACTIONS) > 0) {
      return true;
    }
  }
  return false;
}

export function getVagabondActions(
  state: GameState,
  vagFaction: 'vagabond' | 'vagabond2',
): ActionChoice[] {
  const vag = state.factions[vagFaction];
  const player = getPlayerByFaction(state, vagFaction);
  if (!vag || !player) return [];
  const actions: ActionChoice[] = [];

  if (state.phase === 'birdsong') {
    const exhaustedItems = vag.items.filter((it) => it.exhausted);
    const trackTeas = vag.items.filter((it) => it.type === 'tea' && it.onTrack && !it.damaged).length;
    const refreshCap = 3 + trackTeas * 2;
    if (exhaustedItems.length > 0) {
      actions.push({
        id: `${vagFaction}_refresh_all`,
        label: `Восстановить предметы (до ${Math.min(refreshCap, exhaustedItems.length)} шт.)`,
        sublabel: `Повёрнуто: ${exhaustedItems.length} · лимит с Чаем: ${refreshCap}`,
        category: 'faction',
        legal: true,
        command: { type: 'VAGABOND_REFRESH' },
        explanation: {
          summary: 'Утреннее обновление снаряжения',
          details: `Бродяга переворачивает готовой стороной вверх до 3 предметов + по 2 за каждый целый Чай на шкале (${refreshCap}).`,
          lawRef: '9.4.1',
        },
      });
    }

    if (!vag.slippedThisTurn) {
      if (vag.location.kind === 'clearing') {
        const cid = vag.location.clearingId;
        for (const toC of Object.values(state.board.clearings)) {
          if (toC.id !== cid && areAdjacentByOpenPath(state, cid, toC.id) && !toC.tokens.some((t) => t.type === 'scorched_earth')) {
            actions.push({
              id: `${vagFaction}_slip_c_${toC.id}`,
              label: `Прокрасться на поляну №${toC.id} (бесплатно, без Сапог)`,
              sublabel: toC.nameRu,
              category: 'map',
              clearingId: cid,
              toClearingId: toC.id,
              legal: true,
              command: { type: 'VAGABOND_SLIP', toClearingId: toC.id },
              explanation: {
                summary: 'Скрытный шаг Утра (Slip)',
                details: 'Один раз в Утро Бродяга может переместиться на соседнюю поляну или в соседний лес без поворота Сапог, даже на поляну с враждебными воинами!',
                lawRef: '9.4.2',
              },
            });
          }
        }
        for (const f of Object.values(state.board.forests)) {
          if (f.adjacentClearings.includes(cid)) {
            actions.push({
              id: `${vagFaction}_slip_f_${f.id}`,
              label: `Прокрасться в лес «${f.nameRu}»`,
              sublabel: 'Вечером в лесу починятся все предметы',
              category: 'map',
              legal: true,
              command: { type: 'VAGABOND_SLIP', forestId: f.id },
              explanation: {
                summary: 'Уйти в лес для вечернего ремонта',
                details: 'В лесу Бродягу никто не может атаковать, а вечером все его повреждённые и повёрнутые предметы полностью восстановятся.',
                lawRef: '9.4.2',
              },
            });
          }
        }
      } else {
        const curF = state.board.forests[vag.location.forestId];
        if (curF) {
          for (const cid of curF.adjacentClearings) {
            const toC = state.board.clearings[cid]!;
            if (!toC.tokens.some((t) => t.type === 'scorched_earth')) {
              actions.push({
                id: `${vagFaction}_slip_c_${cid}`,
                label: `Выйти из леса на поляну №${cid}`,
                sublabel: toC.nameRu,
                category: 'map',
                toClearingId: cid,
                legal: true,
                command: { type: 'VAGABOND_SLIP', toClearingId: cid },
                explanation: {
                  summary: 'Выход из леса Утром',
                  details: 'Бесплатный скрытный переход на любую поляну, граничащую с текущим лесом.',
                  lawRef: '9.4.2',
                },
              });
            }
          }
          for (const nfId of curF.adjacentForests) {
            const nf = state.board.forests[nfId];
            if (nf) {
              actions.push({
                id: `${vagFaction}_slip_f_${nf.id}`,
                label: `Прокрасться в соседний лес «${nf.nameRu}»`,
                category: 'map',
                legal: true,
                command: { type: 'VAGABOND_SLIP', forestId: nf.id },
                explanation: {
                  summary: 'Переход между соседними лесами',
                  details: 'Леса соседствуют через разделяющую их тропу (кроме зимней реки).',
                  lawRef: '9.4.2',
                },
              });
            }
          }
        }
      }
    }

    actions.push({
      id: `${vagFaction}_to_daylight`,
      label: 'Перейти ко Дню Бродяги',
      category: 'phase',
      legal: true,
      command: { type: 'VAGABOND_TO_DAYLIGHT' },
      explanation: {
        summary: 'Начать День',
        details: 'Днём Бродяга совершает действия, поворачивая готовые предметы в своём рюкзаке.',
        lawRef: '9.5',
      },
    });
    return actions;
  }

  if (state.phase === 'daylight') {
    const bootsCount = countReadyItems(vag.items, 'boots');
    const readySword = findReadyItem(vag.items, 'sword');
    const readyTorch = findReadyItem(vag.items, 'torch');
    const readyCrossbow = findReadyItem(vag.items, 'crossbow');
    const readyHammer = findReadyItem(vag.items, 'hammer');

    if (vag.location.kind === 'clearing') {
      const cid = vag.location.clearingId;
      const curC = state.board.clearings[cid]!;

      // Move via Boots
      for (const toC of Object.values(state.board.clearings)) {
        if (toC.id === cid || !areAdjacentByOpenPath(state, cid, toC.id)) continue;
        if (toC.tokens.some((t) => t.type === 'scorched_earth')) continue;
        const neededBoots = hasHostileWarriors(state, vagFaction, toC.id) ? 2 : 1;
        const legal = bootsCount >= neededBoots;
        actions.push({
          id: `${vagFaction}_move_${toC.id}`,
          label: `Идти на поляну №${toC.id} (${neededBoots} Сапог${neededBoots > 1 ? 'а · вражда!' : ''})`,
          sublabel: toC.nameRu,
          category: 'map',
          clearingId: cid,
          toClearingId: toC.id,
          legal,
          command: { type: 'VAGABOND_MOVE', toClearingId: toC.id },
          explanation: {
            summary: legal
              ? `Переместиться на поляну №${toC.id}`
              : `Не хватает готовых Сапог (нужно ${neededBoots}, готово ${bootsCount})`,
            details: neededBoots === 2
              ? 'На целевой поляне стоят воины враждебной фракции — вход туда требует повернуть 2 Сапога (§ 9.2.9.IIIb).'
              : 'Бродяга не проверяет правление при перемещении — нужен 1 готовый Сапог.',
            lawRef: '9.5.1',
          },
        });
      }

      // Explore Ruin via Torch
      const ruin = curC.buildings.find((b) => b.type === 'ruin');
      if (ruin) {
        actions.push({
          id: `${vagFaction}_explore_${cid}`,
          label: `Исследовать руины на №${cid} (Факел · +1 ПО и предмет)`,
          category: 'faction',
          clearingId: cid,
          legal: Boolean(readyTorch),
          command: { type: 'VAGABOND_EXPLORE' },
          explanation: {
            summary: readyTorch ? 'Исследовать руину Факелом' : 'Нужен готовый (неповёрнутый и целый) Факел',
            details: 'Поверни Факел, забери предмет из-под руины (+1 ПО) и убери пустую руину с поляны, освобождая слот под строительство.',
            lawRef: '9.5.3',
          },
        });
      }

      // Battle via Sword
      for (const seat of state.players) {
        const enemy = seat.faction;
        if (!enemy || enemy === vagFaction) continue;
        if (getTotalPiecesOfFaction(state, cid, enemy) > 0) {
          actions.push({
            id: `${vagFaction}_battle_${enemy}`,
            label: `Сражение против ${FACTIONS[enemy].shortRu} (Меч)`,
            sublabel: curC.nameRu,
            category: 'map',
            clearingId: cid,
            legal: Boolean(readySword),
            command: { type: 'VAGABOND_BATTLE', targetFaction: enemy },
            explanation: {
              summary: readySword ? 'Начать бой Мечом' : 'Для начала боя нужен готовый целый Меч',
              details: 'Потолок ударов Бродяги с кубика равен числу всех его целых (даже уже повёрнутых) Мечей.',
              lawRef: '9.5.2',
            },
          });
        }
      }

      // Strike via Crossbow
      if (readyCrossbow) {
        for (const seat of state.players) {
          const enemy = seat.faction;
          if (!enemy || enemy === vagFaction) continue;
          if (getTotalPiecesOfFaction(state, cid, enemy) > 0) {
            actions.push({
              id: `${vagFaction}_strike_${enemy}`,
              label: `Выстрел из Арбалета по ${FACTIONS[enemy].shortRu}`,
              sublabel: 'Мгновенно снимает 1 воина (или постройку/жетон, если воинов нет)',
              category: 'faction',
              clearingId: cid,
              legal: true,
              command: { type: 'VAGABOND_STRIKE', targetFaction: enemy },
              explanation: {
                summary: 'Точный выстрел без начала боя',
                details: 'Поверни Арбалет и сними 1 воина выбранной фракции на своей поляне (снятие воина вызовет Вражду!). Если воинов у неё здесь нет — сними здание или жетон (+1 ПО).',
                lawRef: '9.5.6',
              },
            });
          }
        }
      }

      // Aid
      const anyReadyItem = vag.items.find((it) => !it.exhausted && !it.damaged);
      for (const seat of state.players) {
        const targetF = seat.faction;
        if (!targetF || targetF === vagFaction || targetF === 'vagabond' || targetF === 'vagabond2') continue;
        if (getTotalPiecesOfFaction(state, cid, targetF) <= 0) continue;
        for (const card of player.hand) {
          const suitOk = card.suit === curC.suit || card.suit === 'bird';
          const legal = Boolean(anyReadyItem) && suitOk;
          if (legal) {
            actions.push({
              id: `${vagFaction}_aid_${targetF}_${card.id}`,
              label: `Помощь ${FACTIONS[targetF].shortRu}: отдать «${card.nameRu}»`,
              sublabel: vag.relations[targetF] === 'allied' ? 'Союзник: +2 ПО сразу!' : `Отношения: ${vag.relations[targetF] ?? 'indifferent'}`,
              category: 'card',
              cardId: card.id,
              legal: true,
              command: { type: 'VAGABOND_AID', targetFaction: targetF, cardId: card.id },
              explanation: {
                summary: `Помочь фракции ${FACTIONS[targetF].nameRu}`,
                details: 'Поверни 1 любой готовый предмет и передай карту масти текущей поляны игроку этой фракции. Можешь забрать один из её смастерённых предметов!',
                lawRef: '9.5.4',
              },
            });
          }
        }
      }

      // Quests
      for (const q of state.activeQuests) {
        if (q.suit !== curC.suit) continue;
        const [req1, req2] = q.items;
        const canNormal =
          req1 === req2
            ? countReadyItems(vag.items, req1) >= 2
            : countReadyItems(vag.items, req1) >= 1 && countReadyItems(vag.items, req2) >= 1;
        const canImprovise =
          !canNormal &&
          vag.role === 'adventurer' &&
          !vag.improvisedThisTurn &&
          (countReadyItems(vag.items, req1) >= 1 || countReadyItems(vag.items, req2) >= 1) &&
          vag.items.filter((it) => !it.exhausted && !it.damaged).length >= 2;
        const legal = canNormal || canImprovise;
        const vpGain = (vag.questsCompleted[q.suit] ?? 0) + 1;

        for (const reward of ['vp', 'cards'] as const) {
          actions.push({
            id: `${vagFaction}_quest_${q.id}_${reward}`,
            label: `Задание «${q.nameRu}» (${reward === 'vp' ? `+${vpGain} ПО` : '+2 карты'})`,
            sublabel: `Нужны: ${ITEM_NAMES_RU[req1]} + ${ITEM_NAMES_RU[req2]}${canImprovise ? ' · Импровизация!' : ''}`,
            category: 'faction',
            legal,
            command: { type: 'VAGABOND_QUEST', questId: q.id, questReward: reward },
            explanation: {
              summary: legal ? `Выполнить задание «${q.nameRu}»` : 'Не хватает готовых предметов для задания',
              details: `На поляне масти ${SUIT_NAMES_RU[q.suit]} поверни два указанных предмета и выбери награду: +2 карты ИЛИ +1 ПО за каждое выполненное задание этой масти (включая текущее).`,
              lawRef: '9.5.5',
            },
          });
        }
      }

      // Repair via Hammer
      const damagedItems = vag.items.filter((it) => it.damaged);
      if (readyHammer && damagedItems.length > 0) {
        for (const dItem of damagedItems) {
          actions.push({
            id: `${vagFaction}_repair_${dItem.id}`,
            label: `Починить «${ITEM_NAMES_RU[dItem.type]}» Молотом`,
            category: 'faction',
            legal: true,
            command: { type: 'VAGABOND_REPAIR', itemId: dItem.id },
            explanation: {
              summary: 'Ремонт повреждённого предмета',
              details: 'Поверни один целый готовый Молот, чтобы снять повреждение с одного предмета.',
              lawRef: '9.5.7',
            },
          });
        }
      }

      // Craft via Hammer(s)
      for (const card of player.hand) {
        if (card.craftCost.length === 0) continue;
        const ev = evaluateCraftCard(state, vagFaction, card);
        actions.push({
          id: `${vagFaction}_craft_${card.id}`,
          label: `Смастерить «${card.nameRu}» Молотами`,
          category: 'card',
          cardId: card.id,
          legal: ev.legal,
          command: { type: 'CRAFT_CARD', cardId: card.id },
          explanation: ev.explanation,
        });
      }

      // Role Torch Special Action (§ 9.8)
      appendVagabondRoleActions(state, vagFaction, cid, Boolean(readyTorch), actions);
    }

    actions.push({
      id: `${vagFaction}_to_evening`,
      label: 'Завершить День → Вечер Бродяги',
      category: 'phase',
      legal: true,
      command: { type: 'VAGABOND_TO_EVENING' },
      explanation: {
        summary: 'Перейти к Вечеру',
        details: vag.location.kind === 'forest'
          ? 'Ты в лесу — вечером ВСЕ повреждённые и повёрнутые предметы полностью восстановятся!'
          : 'Вечером Бродяга берёт 1 карту + по 1 за Монеты на шкале и проверяет вместимость рюкзака.',
        lawRef: '9.6',
      },
    });
    return actions;
  }

  // Evening
  const coins = vag.items.filter((it) => it.type === 'coin' && it.onTrack && !it.damaged).length;
  actions.push({
    id: `${vagFaction}_evening_finish`,
    label: `${vag.location.kind === 'forest' ? 'Отдохнуть в лесу, взять ' : 'Взять '}${1 + coins} карт(ы) и завершить ход`,
    category: 'phase',
    legal: true,
    command: { type: 'VAGABOND_EVENING_FINISH' },
    explanation: {
      summary: 'Завершение хода Бродяги',
      details: `Вместимость рюкзака: ${6 + 2 * vag.items.filter((it) => it.type === 'bag' && it.onTrack && !it.damaged).length} предметов (не считая Чая, Монет и Сумок на шкалах).`,
      lawRef: '9.6',
    },
  });
  return actions;
}

export function applyVagabondCommand(
  state: GameState,
  vagFaction: 'vagabond' | 'vagabond2',
  cmd: GameCommand,
): boolean {
  const vag = state.factions[vagFaction];
  const player = getPlayerByFaction(state, vagFaction);
  if (!vag || !player) return false;

  switch (cmd.type) {
    case 'VAGABOND_REFRESH': {
      if (state.phase !== 'birdsong') return false;
      const trackTeas = vag.items.filter((it) => it.type === 'tea' && it.onTrack && !it.damaged).length;
      let left = 3 + trackTeas * 2;
      for (const it of vag.items) {
        if (it.exhausted && left > 0) {
          it.exhausted = false;
          left -= 1;
        }
      }
      return true;
    }
    case 'VAGABOND_SLIP': {
      if (state.phase !== 'birdsong' || vag.slippedThisTurn) return false;
      if (cmd.toClearingId) {
        const toC = state.board.clearings[cmd.toClearingId];
        if (!toC || toC.tokens.some((t) => t.type === 'scorched_earth')) return false;
        vag.location = { kind: 'clearing', clearingId: toC.id };
        vag.slippedThisTurn = true;
        recordPhysicalOp(state, {
          faction: vagFaction,
          kind: 'move_vagabond',
          titleRu: `Переставь фишку ${FACTIONS[vagFaction].shortRu} на поляну №${toC.id}`,
          detailRu: `${toC.nameRu} (утренний скрытный шаг)`,
          toClearingId: toC.id,
        });
        appendLog(state, vagFaction, `${FACTIONS[vagFaction].shortRu} прокрадывается на поляну №${toC.id}.`, '9.4.2');
        return true;
      }
      if (cmd.forestId && state.board.forests[cmd.forestId]) {
        vag.location = { kind: 'forest', forestId: cmd.forestId };
        vag.slippedThisTurn = true;
        recordPhysicalOp(state, {
          faction: vagFaction,
          kind: 'move_vagabond',
          titleRu: `Переставь фишку ${FACTIONS[vagFaction].shortRu} в лес «${state.board.forests[cmd.forestId]!.nameRu}»`,
          detailRu: 'Утренний уход в лес',
          forestId: cmd.forestId,
        });
        appendLog(state, vagFaction, `${FACTIONS[vagFaction].shortRu} скрывается в лесу «${state.board.forests[cmd.forestId]!.nameRu}».`, '9.4.2');
        return true;
      }
      return false;
    }
    case 'VAGABOND_TO_DAYLIGHT': {
      state.phase = 'daylight';
      return true;
    }
    case 'VAGABOND_MOVE': {
      if (state.phase !== 'daylight' || vag.location.kind !== 'clearing' || !cmd.toClearingId) return false;
      const fromId = vag.location.clearingId;
      const toC = state.board.clearings[cmd.toClearingId];
      if (!toC || !areAdjacentByOpenPath(state, fromId, toC.id)) return false;
      const needed = hasHostileWarriors(state, vagFaction, toC.id) ? 2 : 1;
      const readyBoots = vag.items.filter((it) => it.type === 'boots' && !it.exhausted && !it.damaged);
      if (readyBoots.length < needed) return false;
      for (let i = 0; i < needed; i += 1) readyBoots[i]!.exhausted = true;
      vag.location = { kind: 'clearing', clearingId: toC.id };
      recordPhysicalOp(state, {
        faction: vagFaction,
        kind: 'move_vagabond',
        titleRu: `Перемести ${FACTIONS[vagFaction].shortRu}: поляна №${fromId} → №${toC.id}`,
        detailRu: toC.nameRu,
        fromClearingId: fromId,
        toClearingId: toC.id,
      });
      if (cmd.targetFaction && vag.relations[cmd.targetFaction] === 'allied' && cmd.count) {
        executeMoveWarriors(state, cmd.targetFaction, fromId, toC.id, cmd.count);
      }
      appendLog(state, vagFaction, `${FACTIONS[vagFaction].shortRu} переходит на поляну №${toC.id}.`, '9.5.1');
      return true;
    }
    case 'VAGABOND_EXPLORE': {
      if (state.phase !== 'daylight' || vag.location.kind !== 'clearing') return false;
      const torch = findReadyItem(vag.items, 'torch');
      const curC = state.board.clearings[vag.location.clearingId]!;
      const rIdx = curC.buildings.findIndex((b) => b.type === 'ruin');
      if (!torch || rIdx < 0) return false;
      torch.exhausted = true;
      const ruin = curC.buildings[rIdx]!;
      const foundItem = ruin.ruinItems?.shift();
      if (!ruin.ruinItems || ruin.ruinItems.length === 0) {
        curC.buildings.splice(rIdx, 1);
      } else {
        ruin.ruinCount = ruin.ruinItems.length;
      }
      if (foundItem) {
        const onTrack = foundItem === 'bag' && vag.items.filter((i) => i.type === 'bag' && i.onTrack).length < 3;
        vag.items.push({
          id: nextId('vitem'),
          type: foundItem,
          exhausted: false,
          damaged: false,
          onTrack,
        });
        appendLog(state, vagFaction, `Исследование руин на №${curC.id}: найден предмет «${ITEM_NAMES_RU[foundItem]}»!`, '9.5.3');
      }
      recordPhysicalOp(state, {
        faction: vagFaction,
        kind: 'remove_building',
        titleRu: `Убери жетон Руин с поляны №${curC.id}`,
        detailRu: `${FACTIONS[vagFaction].shortRu} исследовал руины`,
        fromClearingId: curC.id,
      });
      awardVictoryPoints(state, vagFaction, 1, 'исследование руин', '9.5.3');
      return true;
    }
    case 'VAGABOND_BATTLE': {
      if (state.phase !== 'daylight' || vag.location.kind !== 'clearing' || !cmd.targetFaction) return false;
      return startBattle(state, vag.location.clearingId, vagFaction, cmd.targetFaction);
    }
    case 'VAGABOND_STRIKE': {
      if (state.phase !== 'daylight' || vag.location.kind !== 'clearing' || !cmd.targetFaction) return false;
      const cb = findReadyItem(vag.items, 'crossbow');
      if (!cb) return false;
      const cid = vag.location.clearingId;
      const curC = state.board.clearings[cid]!;
      cb.exhausted = true;
      if (cmd.targetFaction === 'vagabond' || cmd.targetFaction === 'vagabond2') {
        const otherVag = state.factions[cmd.targetFaction];
        const unbroken = otherVag?.items.find((it) => !it.damaged);
        if (unbroken) {
          unbroken.damaged = true;
          unbroken.onTrack = false;
        }
        return true;
      }
      if (getFactionWarriorCount(curC, cmd.targetFaction) > 0) {
        removeWarriorsFromClearing(state, cid, cmd.targetFaction, 1, vagFaction);
      } else {
        const b = curC.buildings.find((x) => x.faction === cmd.targetFaction);
        const t = curC.tokens.find((x) => x.faction === cmd.targetFaction);
        const pl = cmd.targetFaction === 'corvids' ? curC.plots[0] : undefined;
        if (b) removeComponentFromClearing(state, cid, 'building', b.id, vagFaction);
        else if (t) removeComponentFromClearing(state, cid, 'token', t.id, vagFaction);
        else if (pl) removeComponentFromClearing(state, cid, 'plot', pl.id, vagFaction);
      }
      appendLog(state, vagFaction, `${FACTIONS[vagFaction].shortRu} стреляет из Арбалета по ${FACTIONS[cmd.targetFaction].shortRu}!`, '9.5.6');
      return true;
    }
    case 'VAGABOND_AID': {
      if (state.phase !== 'daylight' || vag.location.kind !== 'clearing' || !cmd.targetFaction || !cmd.cardId) return false;
      const curC = state.board.clearings[vag.location.clearingId]!;
      const ready = vag.items.find((it) => !it.exhausted && !it.damaged);
      const cIdx = player.hand.findIndex(
        (c) => c.id === cmd.cardId && (c.suit === curC.suit || c.suit === 'bird'),
      );
      const targetSeat = getPlayerByFaction(state, cmd.targetFaction);
      if (!ready || cIdx < 0 || !targetSeat) return false;

      ready.exhausted = true;
      const [given] = player.hand.splice(cIdx, 1);
      if (given) targetSeat.hand.push(given);

      if (targetSeat.craftedItems.length > 0) {
        const taken = targetSeat.craftedItems.shift()!;
        const onTrack = (taken === 'tea' || taken === 'coin' || taken === 'bag') &&
          vag.items.filter((i) => i.type === taken && i.onTrack && !i.damaged).length < 3;
        vag.items.push({ id: nextId('vitem'), type: taken, exhausted: false, damaged: false, onTrack });
      }

      const rel = vag.relations[cmd.targetFaction] ?? 'indifferent';
      if (rel === 'allied') {
        awardVictoryPoints(state, vagFaction, 2, `помощь союзнику (${FACTIONS[cmd.targetFaction].shortRu})`, '9.2.9.IIa');
      } else if (rel !== 'hostile') {
        const count = (vag.aidCountThisTurn[cmd.targetFaction] ?? 0) + 1;
        vag.aidCountThisTurn[cmd.targetFaction] = count;
        if (rel === 'indifferent' && count >= 1) {
          vag.relations[cmd.targetFaction] = 'cordial';
          vag.aidCountThisTurn[cmd.targetFaction] = 0;
          awardVictoryPoints(state, vagFaction, 1, `дружелюбие с ${FACTIONS[cmd.targetFaction].shortRu}`, '9.2.9.I');
        } else if (rel === 'cordial' && count >= 2) {
          vag.relations[cmd.targetFaction] = 'allied';
          vag.aidCountThisTurn[cmd.targetFaction] = 0;
          awardVictoryPoints(state, vagFaction, 2, `СОЮЗ с ${FACTIONS[cmd.targetFaction].shortRu}!`, '9.2.9.II');
        }
      }
      return true;
    }
    case 'VAGABOND_QUEST': {
      if (state.phase !== 'daylight' || vag.location.kind !== 'clearing' || !cmd.questId) return false;
      const curC = state.board.clearings[vag.location.clearingId]!;
      const qIdx = state.activeQuests.findIndex((q) => q.id === cmd.questId && q.suit === curC.suit);
      if (qIdx < 0) return false;
      const quest = state.activeQuests[qIdx]!;
      const [r1, r2] = quest.items;

      const it1 = findReadyItem(vag.items, r1);
      if (it1) it1.exhausted = true;
      const it2 = findReadyItem(vag.items, r2);
      if (it2) {
        it2.exhausted = true;
      } else if (vag.role === 'adventurer' && !vag.improvisedThisTurn) {
        const sub = vag.items.find((it) => !it.exhausted && !it.damaged);
        if (!sub) {
          if (it1) it1.exhausted = false;
          return false;
        }
        sub.exhausted = true;
        sub.damaged = true;
        sub.onTrack = false;
        vag.improvisedThisTurn = true;
      } else {
        if (it1) it1.exhausted = false;
        return false;
      }

      if (!it1 && vag.role === 'adventurer' && !vag.improvisedThisTurn) {
        const sub = vag.items.find((it) => !it.exhausted && !it.damaged);
        if (!sub) return false;
        sub.exhausted = true;
        sub.damaged = true;
        sub.onTrack = false;
        vag.improvisedThisTurn = true;
      } else if (!it1) {
        return false;
      }

      state.activeQuests.splice(qIdx, 1);
      const nextQ = state.questDeck.pop();
      if (nextQ) state.activeQuests.push(nextQ);
      vag.questsCompleted[quest.suit] += 1;

      if (cmd.questReward === 'cards') {
        drawCards(state, vagFaction, 2);
        appendLog(state, vagFaction, `Задание «${quest.nameRu}» выполнено: +2 карты.`, '9.5.5');
      } else {
        awardVictoryPoints(
          state,
          vagFaction,
          vag.questsCompleted[quest.suit],
          `задание «${quest.nameRu}»`,
          '9.5.5',
        );
      }
      return true;
    }
    case 'VAGABOND_REPAIR': {
      if (state.phase !== 'daylight' || !cmd.itemId) return false;
      const hammer = findReadyItem(vag.items, 'hammer');
      const broken = vag.items.find((it) => it.id === cmd.itemId && it.damaged);
      if (!hammer || !broken) return false;
      hammer.exhausted = true;
      broken.damaged = false;
      if (
        (broken.type === 'tea' || broken.type === 'coin' || broken.type === 'bag') &&
        vag.items.filter((i) => i.type === broken.type && i.onTrack && !i.damaged).length < 3
      ) {
        broken.onTrack = true;
      }
      return true;
    }
    case 'CRAFT_CARD': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      return executeCraftCard(state, vagFaction, cmd.cardId);
    }
    case 'VAGABOND_ROLE_SPECIAL': {
      if (state.phase !== 'daylight' || vag.location.kind !== 'clearing') return false;
      const torch = findReadyItem(vag.items, 'torch');
      if (!torch) return false;
      return executeVagabondRoleSpecial(state, vagFaction, torch, cmd);
    }
    case 'VAGABOND_TO_EVENING': {
      state.phase = 'evening';
      return true;
    }
    case 'VAGABOND_EVENING_FINISH': {
      if (state.phase !== 'evening') return false;
      if (vag.location.kind === 'forest') {
        for (const it of vag.items) {
          it.damaged = false;
          it.exhausted = false;
          if (
            (it.type === 'tea' || it.type === 'coin' || it.type === 'bag') &&
            vag.items.filter((x) => x.type === it.type && x.onTrack).length < 3
          ) {
            it.onTrack = true;
          }
        }
        appendLog(state, vagFaction, 'Вечерний отдых в лесу: все предметы Бродяги починены и готовы.', '9.6.1');
      }
      const coins = vag.items.filter((it) => it.type === 'coin' && it.onTrack && !it.damaged).length;
      drawCards(state, vagFaction, 1 + coins);
      const bags = vag.items.filter((it) => it.type === 'bag' && it.onTrack && !it.damaged).length;
      const cap = 6 + bags * 2;
      const satchelItems = vag.items.filter((it) => !it.onTrack);
      if (satchelItems.length > cap) {
        const overflow = satchelItems.length - cap;
        for (let i = 0; i < overflow; i += 1) {
          const drop = satchelItems.pop();
          if (drop) {
            const idx = vag.items.findIndex((x) => x.id === drop.id);
            if (idx >= 0) vag.items.splice(idx, 1);
          }
        }
      }
      return true;
    }
    default:
      return false;
  }
}
