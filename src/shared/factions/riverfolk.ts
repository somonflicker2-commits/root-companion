import { FACTIONS, SUIT_NAMES_RU } from '../constants';
import {
  checkMoveLegality,
  evaluateCraftCard,
  getClearingRuler,
  getFactionWarriorCount,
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
  placeWarriorsOnClearing,
  recordPhysicalOp,
} from '../state-helpers';
import type { ActionChoice, ClearingSuit, FactionId, GameCommand, GameState } from '../types';

export function getRiverfolkServiceActionsForBuyer(
  state: GameState,
  buyer: FactionId,
): ActionChoice[] {
  const rf = state.factions.riverfolk;
  const rfSeat = getPlayerByFaction(state, 'riverfolk');
  const buyerSeat = getPlayerByFaction(state, buyer);
  if (!rf || !rfSeat || !buyerSeat || buyer === 'riverfolk') return [];
  if (state.phase !== 'birdsong' || buyerSeat.riverfolkServices.buyingFinished) return [];

  let sharedPostClearings = 0;
  for (const c of Object.values(state.board.clearings)) {
    const hasPost = c.tokens.some((t) => t.faction === 'riverfolk');
    if (hasPost && getTotalPiecesOfFaction(state, c.id, buyer) > 0) {
      sharedPostClearings += 1;
    }
  }
  const maxPurchases = 1 + sharedPostClearings;
  const left = maxPurchases - buyerSeat.riverfolkServices.purchasedThisTurn;
  if (left <= 0) return [];

  const isVagabond = buyer === 'vagabond' || buyer === 'vagabond2';
  const availablePayment = isVagabond
    ? (state.factions[buyer]?.items.filter((it) => !it.exhausted && !it.damaged).length ?? 0)
    : ((state.factions[buyer] && 'warriorSupply' in state.factions[buyer]!)
        ? state.factions[buyer]!.warriorSupply
        : 0);

  const actions: ActionChoice[] = [];

  // Hand Cards (Riverfolk hand is ALWAYS public! § 11.2.2)
  for (const card of rfSeat.hand) {
    const cost = rf.prices.handCard;
    const legal = availablePayment >= cost && (!isVagabond || rf.warriorSupply >= cost);
    actions.push({
      id: `buy_rf_card_${card.id}`,
      label: `Купить у Выдр карту «${card.nameRu}» (${cost} ${isVagabond ? 'предм.' : 'воин.'})`,
      sublabel: `Лимит покупок: осталось ${left} из ${maxPurchases}`,
      category: 'service',
      cardId: card.id,
      legal,
      command: { type: 'BUY_RIVERFOLK_SERVICE', serviceType: 'handCard', cardId: card.id },
      explanation: {
        summary: legal ? `Купить карту из открытой руки Выдр за ${cost}` : 'Недостаточно воинов в запасе (или готовых предметов у Бродяги)',
        details: 'В начале Утра можно купить 1 услугу + по 1 за каждую поляну, где есть и твой компонент, и торговый пост Выдр.',
        lawRef: '11.2.5',
      },
    });
  }

  // Riverboats
  if (!buyerSeat.riverfolkServices.riverboatsActive) {
    const cost = rf.prices.riverboats;
    const legal = availablePayment >= cost && (!isVagabond || rf.warriorSupply >= cost);
    actions.push({
      id: 'buy_rf_boats',
      label: `Купить у Выдр «Речные лодки» (${cost} ${isVagabond ? 'предм.' : 'воин.'})`,
      sublabel: 'Реки считаются тропами до конца хода',
      category: 'service',
      legal,
      command: { type: 'BUY_RIVERFOLK_SERVICE', serviceType: 'riverboats' },
      explanation: {
        summary: 'Арендовать речные маршруты на этот ход',
        details: 'До конца твоего хода все реки считаются открытыми тропами.',
        lawRef: '11.2.6.II',
      },
    });
  }

  // Mercenaries (not allowed for Vagabond! § 11.2.6.III)
  if (!isVagabond && !buyerSeat.riverfolkServices.mercenariesActive) {
    const cost = rf.prices.mercenaries;
    const legal = availablePayment >= cost;
    actions.push({
      id: 'buy_rf_mercs',
      label: `Купить у Выдр «Наёмников» (${cost} воин.)`,
      sublabel: 'Воины Выдр считаются твоими для правления и боёв днём и вечером',
      category: 'service',
      legal,
      command: { type: 'BUY_RIVERFOLK_SERVICE', serviceType: 'mercenaries' },
      explanation: {
        summary: 'Нанять воинов Выдр на День и Вечер',
        details: 'Днём и Вечером этого хода воины Выдр считаются твоими для правления и сражений (кроме боёв против самих Выдр). Передвигать их нельзя.',
        lawRef: '11.2.6.III',
      },
    });
  }

  return actions;
}

export function applyRiverfolkServicePurchase(
  state: GameState,
  buyer: FactionId,
  cmd: GameCommand,
): boolean {
  const rf = state.factions.riverfolk;
  const rfSeat = getPlayerByFaction(state, 'riverfolk');
  const buyerSeat = getPlayerByFaction(state, buyer);
  if (!rf || !rfSeat || !buyerSeat || !cmd.serviceType) return false;

  const isVagabond = buyer === 'vagabond' || buyer === 'vagabond2';
  if (isVagabond && cmd.serviceType === 'mercenaries') return false;
  const cost = rf.prices[cmd.serviceType];

  if (isVagabond) {
    const vag = state.factions[buyer]!;
    const ready = vag.items.filter((it) => !it.exhausted && !it.damaged);
    if (ready.length < cost || rf.warriorSupply < cost) return false;
    for (let i = 0; i < cost; i += 1) {
      ready[i]!.exhausted = true;
      rf.warriorSupply -= 1;
      rf.payments.push('riverfolk');
    }
  } else {
    const took = adjustFactionSupplyWarriors(state, buyer, -cost);
    if (took < cost) {
      adjustFactionSupplyWarriors(state, buyer, took);
      return false;
    }
    for (let i = 0; i < cost; i += 1) rf.payments.push(buyer);
  }

  if (cmd.serviceType === 'handCard') {
    const idx = rfSeat.hand.findIndex((c) => c.id === cmd.cardId);
    if (idx < 0) return false;
    const [bought] = rfSeat.hand.splice(idx, 1);
    if (bought) buyerSeat.hand.push(bought);
    appendLog(state, buyer, `${FACTIONS[buyer].shortRu} покупает у Выдр карту «${bought?.nameRu}» за ${cost}.`, '11.2.6.I');
  } else if (cmd.serviceType === 'riverboats') {
    buyerSeat.riverfolkServices.riverboatsActive = true;
    appendLog(state, buyer, `${FACTIONS[buyer].shortRu} покупает у Выдр «Речные лодки» за ${cost}.`, '11.2.6.II');
  } else if (cmd.serviceType === 'mercenaries') {
    buyerSeat.riverfolkServices.mercenariesActive = true;
    appendLog(state, buyer, `${FACTIONS[buyer].shortRu} нанимает «Наёмников» Выдр за ${cost}.`, '11.2.6.III');
  }

  buyerSeat.riverfolkServices.purchasedThisTurn += 1;
  return true;
}

export function getRiverfolkActions(state: GameState): ActionChoice[] {
  const rf = state.factions.riverfolk;
  const player = getPlayerByFaction(state, 'riverfolk');
  if (!rf || !player) return [];
  const actions: ActionChoice[] = [];

  if (state.phase === 'birdsong') {
    const anyPostOnBoard = Object.values(state.board.clearings).some((c) =>
      c.tokens.some((t) => t.faction === 'riverfolk'),
    );
    const dividends = anyPostOnBoard ? Math.floor(rf.funds.length / 2) : 0;
    const protection = rf.payments.length === 0 ? Math.min(2, rf.warriorSupply) : 0;

    actions.push({
      id: 'rf_birdsong_collect',
      label: `Протекционизм (+${protection}), Дивиденды (+${dividends} ПО) и сбор Средств → День`,
      sublabel: `В платежах: ${rf.payments.length} · Незанятых средств до сбора: ${rf.funds.length}`,
      category: 'phase',
      legal: true,
      command: { type: 'RIVERFOLK_BIRDSONG' },
      explanation: {
        summary: 'Утренние расчёты Речного братства',
        details: '1) Если Платежи пусты — положи туда 2 своих воинов. 2) Если на карте стоит хотя бы 1 торговый пост — получи по 1 ПО за каждые 2 незанятых средства. 3) Собери всех воинов из Платежей и Занятых в Средства.',
        lawRef: '11.4',
      },
    });
    return actions;
  }

  if (state.phase === 'daylight') {
    const fundsCount = rf.funds.length;

    // Commit 1 fund to Draw
    actions.push({
      id: 'rf_draw_card',
      label: 'Взять 1 карту (занять 1 средство)',
      sublabel: `Доступно средств: ${fundsCount}`,
      category: 'faction',
      legal: fundsCount >= 1,
      command: { type: 'RIVERFOLK_DRAW' },
      explanation: {
        summary: fundsCount >= 1 ? 'Занять 1 средство ради карты' : 'Нет свободных средств',
        details: 'У Выдр нет бесплатного вечернего добора — карты берутся днём за временную занятость средств.',
        lawRef: '11.5.4',
      },
    });

    // Craft or Export
    for (const card of player.hand) {
      if (card.craftCost.length === 0) continue;
      const ev = evaluateCraftCard(state, 'riverfolk', card);
      actions.push({
        id: `rf_craft_${card.id}`,
        label: `Смастерить «${card.nameRu}» (занять ${card.craftCost.length} ср.)`,
        category: 'card',
        cardId: card.id,
        legal: ev.legal,
        command: { type: 'CRAFT_CARD', cardId: card.id },
        explanation: ev.explanation,
      });
      if (card.kind === 'item') {
        actions.push({
          id: `rf_export_${card.id}`,
          label: `Экспорт «${card.nameRu}» (+1 свой воин в Платежи вместо ПО)`,
          category: 'card',
          cardId: card.id,
          legal: ev.legal && rf.warriorSupply > 0,
          command: { type: 'RIVERFOLK_EXPORT', cardId: card.id },
          explanation: {
            summary: 'Экспортировать предмет вместо получения ПО',
            details: 'Сбрось карту предмета и положи 1 воина Выдр из запаса в Платежи.',
            lawRef: '11.5.3',
          },
        });
      }
    }

    // Spend 1 fund to Recruit on any River clearing
    const riverClearings = Array.from(
      new Set(state.board.rivers.flatMap((r) => [r.from, r.to])),
    );
    if (fundsCount >= 1 && rf.warriorSupply > 0) {
      for (const cid of riverClearings) {
        const c = state.board.clearings[cid];
        if (!c || isClearingBlockedForPlacement(state, cid, 'riverfolk')) continue;
        actions.push({
          id: `rf_recruit_${cid}`,
          label: `Вербовка на речной поляне №${cid} (потратить 1 ср.)`,
          sublabel: c.nameRu,
          category: 'map',
          clearingId: cid,
          legal: true,
          command: { type: 'RIVERFOLK_RECRUIT', clearingId: cid },
          explanation: {
            summary: 'Нанять 1 воина Выдр на реке',
            details: 'Внимание: это действие ТРАТИТ 1 средство (возвращает воина его владельцу в запас), а не занимает его.',
            lawRef: '11.5.5',
          },
        });
      }
    }

    // Establish Trade Post + Garrison (spend 2 funds OF RULER! § 11.5.6)
    for (const c of Object.values(state.board.clearings)) {
      if (c.tokens.some((t) => t.faction === 'riverfolk')) continue;
      if (rf.tradepostsPlaced[c.suit] + rf.tradepostsDestroyed[c.suit] >= 3) continue;
      if (isClearingBlockedForPlacement(state, c.id, 'riverfolk')) continue;

      const ruler = getClearingRuler(state, c.id).ruler;
      const rulerFunds = ruler ? rf.funds.filter((f) => f === ruler).length : 0;
      const legal = Boolean(ruler) && rulerFunds >= 2;
      if (legal || ruler) {
        actions.push({
          id: `rf_post_${c.id}`,
          label: `Торговый пост на №${c.id} (+2 ПО · 2 средства ${ruler ? FACTIONS[ruler].shortRu : ''})`,
          sublabel: `${c.nameRu} [${SUIT_NAMES_RU[c.suit]}] · средств правителя: ${rulerFunds}/2`,
          category: 'map',
          clearingId: c.id,
          legal,
          command: { type: 'RIVERFOLK_TRADEPOST', clearingId: c.id },
          explanation: {
            summary: legal
              ? `Открыть торговый пост (+2 ПО и 1 воин гарнизона)`
              : `Не хватает средств правителя этой поляны (${ruler ? FACTIONS[ruler].shortRu : 'никто не правит'}: ${rulerFunds}/2)`,
            details: 'Чтобы открыть торговый пост на поляне, нужно потратить (вернуть владельцу) 2 средства именно той фракции, которая сейчас правит этой поляной!',
            lawRef: '11.5.6',
          },
        });
      }
    }

    // Move & Battle (commit 1 fund)
    if (fundsCount >= 1) {
      for (const c of Object.values(state.board.clearings)) {
        const w = getFactionWarriorCount(c, 'riverfolk');
        if (w <= 0) continue;
        for (const toC of Object.values(state.board.clearings)) {
          if (c.id === toC.id) continue;
          const mv = checkMoveLegality(state, 'riverfolk', c.id, toC.id);
          if (mv.legal) {
            for (const cnt of Array.from(new Set([1, w]))) {
              actions.push({
                id: `rf_move_${c.id}_${toC.id}_${cnt}`,
                label: `Движение (1 ср.): ${cnt} воин. №${c.id} → №${toC.id}`,
                sublabel: `${c.nameRu} → ${toC.nameRu}`,
                category: 'map',
                clearingId: c.id,
                toClearingId: toC.id,
                legal: true,
                command: { type: 'RIVERFOLK_MOVE', clearingId: c.id, toClearingId: toC.id, count: cnt },
                explanation: mv.explanation,
              });
            }
          }
        }
        for (const seat of state.players) {
          const enemy = seat.faction;
          if (!enemy || enemy === 'riverfolk') continue;
          if (getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
            actions.push({
              id: `rf_battle_${c.id}_${enemy}`,
              label: `Сражение (1 ср.) на №${c.id} против ${FACTIONS[enemy].shortRu}`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              legal: true,
              command: { type: 'RIVERFOLK_BATTLE', clearingId: c.id, targetFaction: enemy },
              explanation: {
                summary: 'Сражение за 1 занятое средство',
                details: 'Передвинь 1 средство в Занятые и начни бой.',
                lawRef: '11.5.2',
              },
            });
          }
        }
      }
    }

    actions.push({
      id: 'rf_to_evening',
      label: `Завершить День → Вечер (свободных средств: ${fundsCount})`,
      category: 'phase',
      legal: true,
      command: { type: 'RIVERFOLK_TO_EVENING' },
      explanation: {
        summary: 'Перейти к установке цен',
        details: 'Незанятые средства сохранятся на планшете и смогут принести Дивиденды следующим утром (если на поле есть торговый пост).',
        lawRef: '11.6',
      },
    });
    return actions;
  }

  // Evening: adjust prices & finish
  for (const svc of ['handCard', 'riverboats', 'mercenaries'] as const) {
    const svcRu = svc === 'handCard' ? 'Карты руки' : svc === 'riverboats' ? 'Речные лодки' : 'Наёмники';
    for (const p of [1, 2, 3, 4] as const) {
      if (rf.prices[svc] === p) continue;
      actions.push({
        id: `rf_price_${svc}_${p}`,
        label: `Цена «${svcRu}»: установить ${p}`,
        sublabel: `Текущая цена: ${rf.prices[svc]}`,
        category: 'faction',
        legal: true,
        command: { type: 'RIVERFOLK_SET_PRICE', serviceType: svc, price: p },
        explanation: {
          summary: `Изменить цену услуги «${svcRu}» на ${p}`,
          details: 'Каждая услуга стоит от 1 до 4 воинов.',
          lawRef: '11.6.2',
        },
      });
    }
  }

  actions.push({
    id: 'rf_evening_finish',
    label: `Утвердить цены (${rf.prices.handCard}/${rf.prices.riverboats}/${rf.prices.mercenaries}) и завершить ход`,
    category: 'phase',
    legal: true,
    command: { type: 'RIVERFOLK_EVENING_FINISH' },
    explanation: {
      summary: 'Завершить ход Речного братства',
      details: 'Если на руке больше 5 карт, лишние нужно будет сбросить.',
      lawRef: '11.6',
    },
  });
  return actions;
}

export function applyRiverfolkCommand(state: GameState, cmd: GameCommand): boolean {
  const rf = state.factions.riverfolk;
  if (!rf) return false;

  switch (cmd.type) {
    case 'RIVERFOLK_BIRDSONG': {
      if (state.phase !== 'birdsong') return false;
      if (rf.payments.length === 0) {
        const prot = adjustFactionSupplyWarriors(state, 'riverfolk', -2);
        for (let i = 0; i < prot; i += 1) rf.payments.push('riverfolk');
      }
      const anyPost = Object.values(state.board.clearings).some((c) =>
        c.tokens.some((t) => t.faction === 'riverfolk'),
      );
      if (anyPost && rf.funds.length >= 2) {
        awardVictoryPoints(state, 'riverfolk', Math.floor(rf.funds.length / 2), 'дивиденды Выдр', '11.4.2');
      }
      rf.funds.push(...rf.payments.splice(0), ...rf.committed.splice(0));
      state.phase = 'daylight';
      return true;
    }
    case 'RIVERFOLK_DRAW': {
      if (state.phase !== 'daylight' || rf.funds.length < 1) return false;
      const f = rf.funds.shift()!;
      rf.committed.push(f);
      drawCards(state, 'riverfolk', 1);
      return true;
    }
    case 'CRAFT_CARD': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      return executeCraftCard(state, 'riverfolk', cmd.cardId);
    }
    case 'RIVERFOLK_EXPORT': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      return executeCraftCard(state, 'riverfolk', cmd.cardId, { riverfolkExport: true });
    }
    case 'RIVERFOLK_RECRUIT': {
      if (state.phase !== 'daylight' || rf.funds.length < 1 || !cmd.clearingId) return false;
      const spentOwner = rf.funds.shift()!;
      adjustFactionSupplyWarriors(state, spentOwner, 1);
      if (placeWarriorsOnClearing(state, 'riverfolk', cmd.clearingId, 1, 'вербовка Выдр на реке') <= 0) {
        return false;
      }
      return true;
    }
    case 'RIVERFOLK_TRADEPOST': {
      if (state.phase !== 'daylight' || !cmd.clearingId) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c || c.tokens.some((t) => t.faction === 'riverfolk')) return false;
      if (rf.tradepostsPlaced[c.suit] + rf.tradepostsDestroyed[c.suit] >= 3) return false;
      const ruler = getClearingRuler(state, c.id).ruler;
      if (!ruler) return false;
      const rulerIndices: number[] = [];
      rf.funds.forEach((f, idx) => {
        if (f === ruler && rulerIndices.length < 2) rulerIndices.push(idx);
      });
      if (rulerIndices.length < 2) return false;
      for (const idx of rulerIndices.reverse()) {
        const [owner] = rf.funds.splice(idx, 1);
        if (owner) adjustFactionSupplyWarriors(state, owner, 1);
      }

      const postType = `tradepost_${c.suit}` as `tradepost_${ClearingSuit}`;
      c.tokens.push({ id: nextId(postType), faction: 'riverfolk', type: postType });
      rf.tradepostsPlaced[c.suit] += 1;
      recordPhysicalOp(state, {
        faction: 'riverfolk',
        kind: 'place_token',
        titleRu: `Поставь Торговый пост (${SUIT_NAMES_RU[c.suit]}) на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      placeWarriorsOnClearing(state, 'riverfolk', c.id, 1, 'гарнизон торгового поста');
      awardVictoryPoints(state, 'riverfolk', 2, `торговый пост на №${c.id}`, '11.5.6');
      return true;
    }
    case 'RIVERFOLK_MOVE': {
      if (state.phase !== 'daylight' || rf.funds.length < 1 || !cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
      const mv = checkMoveLegality(state, 'riverfolk', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal) return false;
      if (!executeMoveWarriors(state, 'riverfolk', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry)) return false;
      rf.committed.push(rf.funds.shift()!);
      return true;
    }
    case 'RIVERFOLK_BATTLE': {
      if (state.phase !== 'daylight' || rf.funds.length < 1 || !cmd.clearingId || !cmd.targetFaction) return false;
      if (!startBattle(state, cmd.clearingId, 'riverfolk', cmd.targetFaction)) return false;
      rf.committed.push(rf.funds.shift()!);
      return true;
    }
    case 'RIVERFOLK_TO_EVENING': {
      state.phase = 'evening';
      return true;
    }
    case 'RIVERFOLK_SET_PRICE': {
      if (state.phase !== 'evening' || !cmd.serviceType || !cmd.price) return false;
      rf.prices[cmd.serviceType] = cmd.price;
      return true;
    }
    case 'RIVERFOLK_EVENING_FINISH': {
      return state.phase === 'evening';
    }
    default:
      return false;
  }
}
