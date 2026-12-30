import {
  BUILDING_NAMES_RU,
  CORVID_PLOT_NAMES_RU,
  DUCHY_MINISTERS,
  FACTIONS,
  ITEM_NAMES_RU,
  SUIT_NAMES_RU,
  TOKEN_NAMES_RU,
  VAGABOND_ROLES,
} from './constants';
import { getPlayerByFaction, hasPersistentEffect } from './board-rules';
import {
  assignPendingBattleHit,
  resolveAttackerCounterAmbush,
  resolveDefenderAmbushStep,
  togglePreRollEffectAndRoll,
} from './combat';
import { beginTurnOne, initFactionBoardAndDefaultSetup } from './setup-engine';
import {
  appendLog,
  placeWarriorsOnClearing,
  returnWarriorsAfterDeath,
  routeDiscardedCard,
} from './state-helpers';
import type { ActionChoice, FactionId, GameCommand, GameState, VagabondRoleId } from './types';

export function getSetupPhaseActions(state: GameState, viewerSeatIndex: number): ActionChoice[] {
  const actions: ActionChoice[] = [];
  if (state.setup.stage === 'adset_draft_and_place') {
    if (state.setup.currentSetupIndex !== viewerSeatIndex) return [];
    const remainingSeatsToPick = state.setup.currentSetupIndex + 1;
    const pickedHasMilitant = state.players.some(
      (p) => p.faction && FACTIONS[p.faction].isMilitant,
    );

    for (const fId of state.setup.factionPool) {
      const mustPickMilitant =
        !pickedHasMilitant &&
        remainingSeatsToPick === 1 &&
        !FACTIONS[fId].isMilitant;

      const corners = Object.values(state.board.clearings).filter(
        (c) => c.isCorner && !state.setup.selectedCornerClearings.includes(c.id),
      );
      if (fId === 'vagabond' || fId === 'vagabond2') {
        for (const rId of Object.keys(VAGABOND_ROLES) as VagabondRoleId[]) {
          actions.push({
            id: `adset_pick_${fId}_${rId}`,
            label: `Выбрать: ${FACTIONS[fId].nameRu} — ${VAGABOND_ROLES[rId].nameRu}`,
            sublabel: VAGABOND_ROLES[rId].specialDescRu,
            category: 'setup',
            legal: !mustPickMilitant,
            command: { type: 'ADSET_PICK_FACTION', faction: fId, roleId: rId },
            explanation: {
              summary: mustPickMilitant
                ? 'Заблокировано: в партии пока нет ни одной боевой (Militant) фракции!'
                : `Драфт ADSET: ${FACTIONS[fId].nameRu}`,
              details: FACTIONS[fId].summaryRu,
              lawRef: '16.1.8',
            },
          });
        }
      } else if (['cats', 'eyrie', 'lizards', 'duchy', 'hundreds', 'keepers'].includes(fId)) {
        for (const corner of corners) {
          actions.push({
            id: `adset_pick_${fId}_${corner.id}`,
            label: `Выбрать ${FACTIONS[fId].nameRu} (старт в углу №${corner.id})`,
            sublabel: `${corner.nameRu} [${SUIT_NAMES_RU[corner.suit]}]`,
            category: 'setup',
            clearingId: corner.id,
            legal: !mustPickMilitant,
            command: { type: 'ADSET_PICK_FACTION', faction: fId, clearingId: corner.id },
            explanation: {
              summary: mustPickMilitant
                ? 'Последний игрок обязан взять боевую фракцию, если её никто не взял'
                : `Стартовать за ${FACTIONS[fId].shortRu} в углу №${corner.id}`,
              details: FACTIONS[fId].summaryRu,
              lawRef: '16.1.8',
            },
          });
        }
      } else {
        actions.push({
          id: `adset_pick_${fId}`,
          label: `Выбрать: ${FACTIONS[fId].nameRu}`,
          sublabel: FACTIONS[fId].summaryRu,
          category: 'setup',
          legal: !mustPickMilitant,
          command: { type: 'ADSET_PICK_FACTION', faction: fId },
          explanation: {
            summary: mustPickMilitant
              ? 'Заблокировано правилом обязательной боевой фракции (§ 16.1.8)'
              : FACTIONS[fId].nameRu,
            details: FACTIONS[fId].summaryRu,
            lawRef: '16.1.8',
          },
        });
      }
    }
  } else if (state.setup.stage === 'discard_to_three') {
    const seat = state.players[viewerSeatIndex];
    if (!seat || seat.hand.length <= 3) return [];
    for (const card of seat.hand) {
      actions.push({
        id: `adset_drop_${card.id}`,
        label: `Сбросить стартовую карту «${card.nameRu}» (оставить 3 из ${seat.hand.length})`,
        sublabel: SUIT_NAMES_RU[card.suit],
        category: 'setup',
        cardId: card.id,
        legal: true,
        command: { type: 'ADSET_DISCARD_CARD', cardId: card.id },
        explanation: {
          summary: 'Оставить 3 стартовые карты из 5 (ADSET)',
          details: 'Сброшенные на подготовке карты замешиваются обратно в общую колоду.',
          lawRef: '16.1.9',
        },
      });
    }
  }
  return actions;
}

export function getInterruptActions(state: GameState, viewerFaction: FactionId): ActionChoice[] {
  const intr = state.interrupts[0]!;
  const player = getPlayerByFaction(state, viewerFaction);
  if (!player) return [];
  const actions: ActionChoice[] = [];

  if (intr.kind === 'field_hospital' && viewerFaction === 'cats') {
    const c = state.board.clearings[intr.clearingId]!;
    for (const card of player.hand) {
      if (card.suit === c.suit || card.suit === 'bird') {
        actions.push({
          id: `fh_save_${card.id}`,
          label: `Полевой госпиталь: спасти ${intr.warriorsLost} воин. за «${card.nameRu}»`,
          sublabel: 'Воины перенесутся на поляну с Цитаделью',
          category: 'reaction',
          cardId: card.id,
          legal: true,
          command: { type: 'RESOLVE_INTERRUPT', cardId: card.id },
          explanation: {
            summary: 'Спасти погибших воинов Маркизы у Цитадели',
            details: 'Потрать карту масти поляны потери (или Птицу), чтобы разместить всех только что снятых с этой поляны воинов у своей Цитадели.',
            lawRef: '6.2.3',
          },
        });
      }
    }
    actions.push({
      id: 'fh_skip',
      label: 'Не использовать Полевой госпиталь',
      category: 'reaction',
      legal: true,
      command: { type: 'RESOLVE_INTERRUPT' },
      explanation: { summary: 'Вернуть воинов в запас', details: 'Сохранить карты в руке.', lawRef: '6.2.3' },
    });
  } else if (intr.kind === 'outrage_pay' && viewerFaction === intr.offender) {
    for (const card of player.hand) {
      if (card.suit === intr.suit || card.suit === 'bird') {
        actions.push({
          id: `outrage_give_${card.id}`,
          label: `Возмущение Союза: отдать «${card.nameRu}» [${SUIT_NAMES_RU[card.suit]}]`,
          category: 'reaction',
          cardId: card.id,
          legal: true,
          command: { type: 'RESOLVE_INTERRUPT', cardId: card.id },
          explanation: {
            summary: 'Оплата Возмущения Лесного союза',
            details: 'Выбери одну подходящую по масти (или птичью) карту с руки для передачи в сторонники Союза.',
            lawRef: '8.2.6',
          },
        });
      }
    }
  } else if (intr.kind === 'price_of_failure' && viewerFaction === 'duchy') {
    for (const mId of intr.highestRankMinisters) {
      actions.push({
        id: `pof_${mId}`,
        label: `Цена неудачи: уволить «${DUCHY_MINISTERS[mId].nameRu}»`,
        category: 'reaction',
        legal: true,
        command: { type: 'RESOLVE_INTERRUPT', ministerId: mId },
        explanation: {
          summary: 'Выбор министра для отставки (§ 12.2.3)',
          details: 'Корона уволенного министра навсегда убирается из игры.',
          lawRef: '12.2.3',
        },
      });
    }
  } else if (intr.kind === 'discard_to_limit' && viewerFaction === intr.faction) {
    for (const card of player.hand) {
      actions.push({
        id: `discard_lim_${card.id}`,
        label: `Сбросить лишнюю карту «${card.nameRu}» (оставить ${intr.limit} из ${player.hand.length})`,
        sublabel: SUIT_NAMES_RU[card.suit],
        category: 'reaction',
        cardId: card.id,
        legal: true,
        command: { type: 'RESOLVE_INTERRUPT', cardId: card.id },
        explanation: {
          summary: 'Вечерний лимит руки — 5 карт',
          details: 'Сбрось лишние карты до 5, после чего ход автоматически перейдёт следующему игроку.',
          lawRef: '1.4.3',
        },
      });
    }
  }
  return actions;
}

export function getBattleActions(state: GameState, viewerFaction: FactionId): ActionChoice[] {
  const b = state.battle!;
  const c = state.board.clearings[b.clearingId]!;
  const player = getPlayerByFaction(state, viewerFaction);
  if (!player) return [];
  const actions: ActionChoice[] = [];

  if (b.stage === 'defender_ambush_window' && viewerFaction === b.defender) {
    const scoutingImmune = hasPersistentEffect(state, b.attacker, 'scouting_party');
    actions.push({
      id: 'ambush_pass',
      label: 'Продолжить бой (без Засады)',
      sublabel: 'Окно защиты блефа — соперники не знают, есть ли у тебя Засада',
      category: 'reaction',
      legal: true,
      command: { type: 'BATTLE_AMBUSH_DECISION' },
      explanation: {
        summary: 'Перейти к броску кубиков без Засады',
        details: 'Окно реакции показывается защитнику перед каждым боем, чтобы отсутствие паузы не выдавало состав твоей руки.',
        lawRef: '4.3.1',
      },
    });

    for (const card of player.hand) {
      if (card.kind === 'ambush' && (card.suit === c.suit || card.suit === 'bird')) {
        actions.push({
          id: `ambush_play_${card.id}`,
          label: `Устроить ЗАСАДУ («${card.nameRu}» · ${SUIT_NAMES_RU[card.suit]}) — 2 удара до кубов!`,
          category: 'reaction',
          cardId: card.id,
          legal: !scoutingImmune,
          command: { type: 'BATTLE_AMBUSH_DECISION', cardId: card.id },
          explanation: {
            summary: scoutingImmune
              ? 'У атакующего выложены «Разведчики» — он неуязвим к Засадам!'
              : 'Нанести 2 удара до броска кубиков',
            details: card.textRu,
            lawRef: '4.3.1',
          },
        });
      }
    }
    return actions;
  }

  if (b.stage === 'attacker_counter_ambush' && viewerFaction === b.attacker) {
    actions.push({
      id: 'counter_ambush_take',
      label: 'Принять Засаду (2 удара)',
      category: 'reaction',
      legal: true,
      command: { type: 'BATTLE_COUNTER_AMBUSH' },
      explanation: { summary: 'Не тратить встречную Засаду', details: 'Засада защитника нанесёт 2 удара.', lawRef: '4.3.1' },
    });
    for (const card of player.hand) {
      if (card.kind === 'ambush' && (card.suit === c.suit || card.suit === 'bird')) {
        actions.push({
          id: `counter_ambush_${card.id}`,
          label: `Встречная Засада («${card.nameRu}») — ОТМЕНИТЬ оба удара!`,
          category: 'reaction',
          cardId: card.id,
          legal: true,
          command: { type: 'BATTLE_COUNTER_AMBUSH', cardId: card.id },
          explanation: { summary: 'Отменить вражескую Засаду', details: 'Обе карты Засады сбрасываются без урона.', lawRef: '4.3.1' },
        });
      }
    }
    return actions;
  }

  if (b.stage === 'pre_roll_effects' && viewerFaction === b.attacker) {
    actions.push({
      id: 'roll_now_plain',
      label: 'Бросить кубики боя',
      category: 'reaction',
      legal: true,
      command: { type: 'BATTLE_ROLL', flag: false },
      explanation: { summary: 'Бросить 2 кубика Root (0..3)', details: 'Обычный бросок без дополнительных жертв.', lawRef: '4.3.2' },
    });
    if (hasPersistentEffect(state, b.attacker, 'brutal_tactics')) {
      actions.push({
        id: 'roll_brutal',
        label: 'Бросить с «Жестокой тактикой» (+1 удар, защитнику +1 ПО)',
        category: 'reaction',
        legal: true,
        command: { type: 'BATTLE_ROLL', flag: true },
        explanation: { summary: 'Жестокая тактика', details: 'Нанеси +1 дополнительный удар, но защитник сразу получит +1 ПО.', lawRef: '4.1' },
      });
    }
    return actions;
  }

  if (
    (b.stage === 'assign_hits_defender' && viewerFaction === b.defender) ||
    (b.stage === 'assign_hits_attacker' && viewerFaction === b.attacker)
  ) {
    const left = b.stage === 'assign_hits_defender' ? b.pendingHitsToDefender : b.pendingHitsToAttacker;
    if (viewerFaction === 'vagabond' || viewerFaction === 'vagabond2') {
      const vag = state.factions[viewerFaction]!;
      for (const it of vag.items.filter((x) => !x.damaged)) {
        actions.push({
          id: `hit_vitem_${it.id}`,
          label: `Повредить предмет «${ITEM_NAMES_RU[it.type]}» (осталось ударов: ${left})`,
          category: 'reaction',
          legal: true,
          command: { type: 'BATTLE_ASSIGN_HIT', pieceId: it.id },
          explanation: { summary: 'Выбор предмета Бродяги для повреждения', details: 'Владелец сам решает, какие предметы повредить от полученных ударов.', lawRef: '9.2.9' },
        });
      }
    } else {
      for (const bld of c.buildings.filter((x) => x.faction === viewerFaction)) {
        actions.push({
          id: `hit_bld_${bld.id}`,
          label: `Потерять постройку «${BUILDING_NAMES_RU[bld.type]}» на №${c.id} (ост. ударов: ${left})`,
          category: 'reaction',
          legal: true,
          command: { type: 'BATTLE_ASSIGN_HIT', pieceId: bld.id },
          explanation: { summary: 'Владелец сам распределяет потери зданий и жетонов (§ 4.3.4)', details: 'Соперник получит +1 ПО за каждый снятый жетон или здание.', lawRef: '4.3.4' },
        });
      }
      for (const tok of c.tokens.filter((x) => x.faction === viewerFaction)) {
        actions.push({
          id: `hit_tok_${tok.id}`,
          label: `Потерять жетон «${TOKEN_NAMES_RU[tok.type]}» на №${c.id} (ост. ударов: ${left})`,
          category: 'reaction',
          legal: true,
          command: { type: 'BATTLE_ASSIGN_HIT', pieceId: tok.id },
          explanation: { summary: 'Потерять жетон от удара', details: 'Соперник получит +1 ПО.', lawRef: '4.3.4' },
        });
      }
      if (viewerFaction === 'corvids') {
        for (const pl of c.plots) {
          const pLabel = pl.plotType === 'hidden' ? 'Заговор' : CORVID_PLOT_NAMES_RU[pl.plotType];
          actions.push({
            id: `hit_plot_${pl.id}`,
            label: `Потерять заговор «${pLabel}» (ост. ударов: ${left})`,
            category: 'reaction',
            legal: true,
            command: { type: 'BATTLE_ASSIGN_HIT', pieceId: pl.id },
            explanation: { summary: 'Снять жетон заговора', details: 'Если это Налёт, он сработает!', lawRef: '13.7.4' },
          });
        }
      }
    }
  }

  return actions;
}

export function handleSetupCommand(state: GameState, seatIndex: number, cmd: GameCommand): boolean {
  if (cmd.type === 'ADSET_PICK_FACTION' && state.setup.stage === 'adset_draft_and_place') {
    if (seatIndex !== state.setup.currentSetupIndex || !cmd.faction) return false;
    if (!state.setup.factionPool.includes(cmd.faction)) return false;

    const pickedHasMilitant = state.players.some((p) => p.faction && FACTIONS[p.faction].isMilitant);
    if (!pickedHasMilitant && state.setup.currentSetupIndex === 0 && !FACTIONS[cmd.faction].isMilitant) {
      return false;
    }

    const seat = state.players[seatIndex]!;
    seat.faction = cmd.faction;
    state.setup.factionPool = state.setup.factionPool.filter((f) => f !== cmd.faction);
    initFactionBoardAndDefaultSetup(state, cmd.faction, cmd.clearingId, cmd.roleId);

    if (state.setup.currentSetupIndex > 0) {
      state.setup.currentSetupIndex -= 1;
    } else {
      state.setup.stage = 'discard_to_three';
      state.setup.currentSetupIndex = 0;
    }
    return true;
  }

  if (cmd.type === 'ADSET_DISCARD_CARD' && state.setup.stage === 'discard_to_three' && cmd.cardId) {
    const seat = state.players[seatIndex];
    if (!seat || seat.hand.length <= 3) return false;
    const idx = seat.hand.findIndex((c) => c.id === cmd.cardId);
    if (idx < 0) return false;
    const [returned] = seat.hand.splice(idx, 1);
    if (returned) state.deck.unshift(returned);

    if (state.players.every((p) => p.hand.length <= 3)) {
      beginTurnOne(state);
    }
    return true;
  }
  return false;
}

export function handleInterruptCommand(
  state: GameState,
  faction: FactionId,
  cmd: GameCommand,
  onTurnAdvance: (s: GameState) => void,
): boolean {
  if (cmd.type !== 'RESOLVE_INTERRUPT') return false;
  const intr = state.interrupts[0]!;
  const player = getPlayerByFaction(state, faction);
  if (!player) return false;

  if (intr.kind === 'field_hospital' && faction === 'cats') {
    const c = state.board.clearings[intr.clearingId]!;
    if (cmd.cardId) {
      const idx = player.hand.findIndex(
        (card) => card.id === cmd.cardId && (card.suit === c.suit || card.suit === 'bird'),
      );
      if (idx < 0) return false;
      const [spent] = player.hand.splice(idx, 1);
      if (spent) routeDiscardedCard(state, spent);
      const keepC = Object.values(state.board.clearings).find((cl) =>
        cl.tokens.some((t) => t.type === 'keep'),
      );
      if (keepC && state.factions.cats) {
        state.factions.cats.warriorSupply += intr.warriorsLost;
        placeWarriorsOnClearing(state, 'cats', keepC.id, intr.warriorsLost, 'Полевой госпиталь');
        appendLog(state, 'cats', `Полевой госпиталь спасает ${intr.warriorsLost} воин(ов) у Цитадели!`, '6.2.3');
      }
    } else {
      returnWarriorsAfterDeath(state, 'cats', intr.warriorsLost, false);
    }
    state.interrupts.shift();
    return true;
  }

  if (intr.kind === 'outrage_pay' && faction === intr.offender && cmd.cardId) {
    const idx = player.hand.findIndex(
      (card) => card.id === cmd.cardId && (card.suit === intr.suit || card.suit === 'bird'),
    );
    if (idx < 0) return false;
    const [given] = player.hand.splice(idx, 1);
    if (given && state.factions.alliance) {
      const hasBase = Object.values(state.factions.alliance.basesBuilt).some(Boolean);
      if (!hasBase && state.factions.alliance.supporters.length >= 5) {
        routeDiscardedCard(state, given);
      } else {
        state.factions.alliance.supporters.push(given);
      }
    }
    state.interrupts.shift();
    return true;
  }

  if (intr.kind === 'price_of_failure' && faction === 'duchy' && cmd.ministerId) {
    if (!intr.highestRankMinisters.includes(cmd.ministerId) || !state.factions.duchy) return false;
    state.factions.duchy.ministersSwayed = state.factions.duchy.ministersSwayed.filter(
      (m) => m !== cmd.ministerId,
    );
    appendLog(state, 'duchy', `Цена неудачи: министр «${DUCHY_MINISTERS[cmd.ministerId].nameRu}» отправлен в отставку!`, '12.2.3');
    state.interrupts.shift();
    return true;
  }

  if (intr.kind === 'discard_to_limit' && faction === intr.faction && cmd.cardId) {
    const idx = player.hand.findIndex((c) => c.id === cmd.cardId);
    if (idx < 0) return false;
    const [drop] = player.hand.splice(idx, 1);
    if (drop) routeDiscardedCard(state, drop);
    if (player.hand.length <= intr.limit) {
      state.interrupts.shift();
      onTurnAdvance(state);
    }
    return true;
  }

  return false;
}

export function handleBattleCommand(state: GameState, faction: FactionId, cmd: GameCommand): boolean {
  const b = state.battle!;
  if (cmd.type === 'BATTLE_AMBUSH_DECISION' && faction === b.defender) {
    return resolveDefenderAmbushStep(state, cmd.cardId ?? null);
  }
  if (cmd.type === 'BATTLE_COUNTER_AMBUSH' && faction === b.attacker) {
    return resolveAttackerCounterAmbush(state, cmd.cardId ?? null);
  }
  if (cmd.type === 'BATTLE_ROLL' && faction === b.attacker) {
    return togglePreRollEffectAndRoll(state, { brutalTactics: Boolean(cmd.flag) });
  }
  if (cmd.type === 'BATTLE_ASSIGN_HIT' && cmd.pieceId) {
    if (b.stage === 'assign_hits_defender' && faction === b.defender) {
      return assignPendingBattleHit(state, 'defender', cmd.pieceId);
    }
    if (b.stage === 'assign_hits_attacker' && faction === b.attacker) {
      return assignPendingBattleHit(state, 'attacker', cmd.pieceId);
    }
  }
  return false;
}
