import { CORVID_PLOT_NAMES_RU, FACTIONS, SUIT_NAMES_RU } from '../constants';
import {
  cardMatchesSuit,
  checkMoveLegality,
  evaluateCraftCard,
  getFactionWarriorCount,
  getPlayerByFaction,
  getTotalPiecesOfFaction,
  isClearingBlockedForPlacement,
} from '../board-rules';
import { startBattle } from '../combat';
import { executeCraftCard } from '../crafting';
import { nextId, randomInt } from '../rng';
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
import type { ActionChoice, ClearingSuit, CorvidPlotType, FactionId, GameCommand, GameState } from '../types';

export function getExposureActionsForEnemy(
  state: GameState,
  guesser: FactionId,
): ActionChoice[] {
  if (guesser === 'corvids' || !state.factions.corvids) return [];
  if (state.phase !== 'birdsong' && state.phase !== 'daylight') return [];
  const seat = getPlayerByFaction(state, guesser);
  if (!seat || seat.hand.length === 0) return [];

  const actions: ActionChoice[] = [];
  for (const c of Object.values(state.board.clearings)) {
    const hiddenPlot = c.plots.find((p) => !p.revealed);
    if (!hiddenPlot || getTotalPiecesOfFaction(state, c.id, guesser) <= 0) continue;
    const matchingCards = seat.hand.filter((card) => cardMatchesSuit(card.suit, c.suit));
    if (matchingCards.length === 0) continue;
    const sampleCard = matchingCards[0]!;

    for (const pType of ['bomb', 'snare', 'extortion', 'raid'] as CorvidPlotType[]) {
      actions.push({
        id: `expose_${c.id}_${pType}`,
        label: `Разоблачить заговор на №${c.id}: «${CORVID_PLOT_NAMES_RU[pType]}»`,
        sublabel: `Карта на кону: «${sampleCard.nameRu}» · Угадал → +1 ПО, ошибся → отдаёшь карту Воронам`,
        category: 'service',
        clearingId: c.id,
        cardId: sampleCard.id,
        legal: true,
        command: {
          type: 'CORVIDS_EXPOSURE',
          clearingId: c.id,
          pieceId: hiddenPlot.id,
          plotType: pType,
          cardId: sampleCard.id,
        },
        explanation: {
          summary: 'Попытка разоблачения скрытого заговора',
          details: 'Покажи подходящую по масти карту и назови тип заговора. Угадал — жетон снимается без эффекта Налёта, ты получаешь +1 ПО и сохраняешь карту! Ошибся — отдаёшь эту карту в руку Воронам.',
          lawRef: '13.2.3',
        },
      });
    }
  }
  return actions;
}

export function applyCorvidsExposure(
  state: GameState,
  guesser: FactionId,
  cmd: GameCommand,
): boolean {
  const corv = state.factions.corvids;
  const guesserSeat = getPlayerByFaction(state, guesser);
  const corvSeat = getPlayerByFaction(state, 'corvids');
  if (!corv || !guesserSeat || !corvSeat || !cmd.clearingId || !cmd.pieceId || !cmd.plotType || !cmd.cardId) {
    return false;
  }
  const c = state.board.clearings[cmd.clearingId];
  const plot = c?.plots.find((p) => p.id === cmd.pieceId && !p.revealed);
  const cIdx = guesserSeat.hand.findIndex((card) => card.id === cmd.cardId && cardMatchesSuit(card.suit, c?.suit ?? 'fox'));
  if (!c || !plot || cIdx < 0) return false;

  if (plot.plotType === cmd.plotType) {
    removeComponentFromClearing(state, c.id, 'plot', plot.id, guesser, { viaExposure: true });
    appendLog(state, guesser, `Разоблачение удалось! ${FACTIONS[guesser].shortRu} угадал «${CORVID_PLOT_NAMES_RU[cmd.plotType]}» на поляне №${c.id}!`, '13.2.3');
    return true;
  }

  const [forfeited] = guesserSeat.hand.splice(cIdx, 1);
  if (forfeited) corvSeat.hand.push(forfeited);
  appendLog(
    state,
    'corvids',
    `Промах! На поляне №${c.id} НЕ «${CORVID_PLOT_NAMES_RU[cmd.plotType]}» — ${FACTIONS[guesser].shortRu} отдаёт карту Воронам.`,
    '13.2.3',
  );
  return true;
}

export function getCorvidsActions(state: GameState): ActionChoice[] {
  const corv = state.factions.corvids;
  const player = getPlayerByFaction(state, 'corvids');
  if (!corv || !player) return [];
  const actions: ActionChoice[] = [];

  if (state.phase === 'birdsong') {
    // Craft via plots
    for (const card of player.hand) {
      if (card.craftCost.length > 0) {
        const ev = evaluateCraftCard(state, 'corvids', card);
        actions.push({
          id: `corv_craft_${card.id}`,
          label: `Смастерить «${card.nameRu}» (через жетоны заговоров)`,
          category: 'card',
          cardId: card.id,
          legal: ev.legal,
          command: { type: 'CRAFT_CARD', cardId: card.id },
          explanation: ev.explanation,
        });
      }
    }

    // Flip face-down plots where Corvid warrior is present
    const totalFaceUp = Object.values(state.board.clearings).reduce(
      (sum, cl) => sum + cl.plots.filter((p) => p.revealed).length,
      0,
    );
    for (const c of Object.values(state.board.clearings)) {
      const hasWarrior = getFactionWarriorCount(c, 'corvids') > 0;
      for (const pl of c.plots) {
        if (pl.revealed) continue;
        const pName = pl.plotType === 'hidden' ? 'Заговор' : CORVID_PLOT_NAMES_RU[pl.plotType];
        actions.push({
          id: `corv_flip_${c.id}_${pl.id}`,
          label: `Раскрыть заговор «${pName}» на №${c.id} (+${totalFaceUp + 1} ПО)`,
          sublabel: hasWarrior ? c.nameRu : 'На поляне нет воина Ворон!',
          category: 'map',
          clearingId: c.id,
          legal: hasWarrior,
          command: { type: 'CORVIDS_FLIP', clearingId: c.id, pieceId: pl.id },
          explanation: {
            summary: hasWarrior
              ? `Перевернуть заговор за +${totalFaceUp + 1} ПО и применить эффект`
              : 'Для раскрытия заговора на этой поляне обязан стоять хотя бы 1 воин Ворон',
            details: 'Сначала начисляется по 1 ПО за каждый открытый заговор на карте (включая новый!), и только затем срабатывает эффект Бомбы или Вымогательства.',
            lawRef: '13.4.2',
          },
        });
      }
    }

    // Recruit once per turn spending a card -> 1 warrior in EVERY clearing of that suit
    if (!corv.recruitedThisTurn && corv.warriorSupply > 0) {
      for (const card of player.hand) {
        const targetSuits: ClearingSuit[] =
          card.suit === 'bird' ? ['fox', 'rabbit', 'mouse'] : [card.suit];
        for (const s of targetSuits) {
          actions.push({
            id: `corv_rec_${card.id}_${s}`,
            label: `Вербовка за «${card.nameRu}»: по 1 воину на все поляны «${SUIT_NAMES_RU[s]}»`,
            category: 'card',
            cardId: card.id,
            legal: true,
            command: { type: 'CORVIDS_RECRUIT', cardId: card.id, suit: s },
            explanation: {
              summary: 'Массовая вербовка Ворон',
              details: 'Один раз в Утро потрать карту, чтобы поставить по 1 воину Ворон на каждую поляну выбранной масти.',
              lawRef: '13.4.3',
            },
          });
        }
      }
    }

    actions.push({
      id: 'corv_to_daylight',
      label: 'Завершить Утро → День (3 действия)',
      category: 'phase',
      legal: true,
      command: { type: 'CORVIDS_TO_DAYLIGHT' },
      explanation: { summary: 'Перейти к дневным операциям Ворон', details: 'Днём Воронам доступно до 3 действий.', lawRef: '13.5' },
    });
    return actions;
  }

  if (state.phase === 'daylight') {
    if (corv.actionsLeft > 0) {
      const plotCostWarriors = 1 + corv.plotsPlacedThisTurn;

      for (const c of Object.values(state.board.clearings)) {
        const w = getFactionWarriorCount(c, 'corvids');
        if (w <= 0) continue;

        // Place new Plot
        if (c.plots.length === 0 && w >= plotCostWarriors && !isClearingBlockedForPlacement(state, c.id, 'corvids')) {
          for (const pType of ['bomb', 'snare', 'extortion', 'raid'] as CorvidPlotType[]) {
            if (corv.plotReserve[pType] <= 0) continue;
            actions.push({
              id: `corv_plot_${c.id}_${pType}`,
              label: `Заложить тайный заговор «${CORVID_PLOT_NAMES_RU[pType]}» на №${c.id} (−${plotCostWarriors} воин.)`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              legal: true,
              command: { type: 'CORVIDS_PLOT', clearingId: c.id, plotType: pType },
              explanation: {
                summary: `Скрытно разместить «${CORVID_PLOT_NAMES_RU[pType]}»`,
                details: `Убери ${plotCostWarriors} своих воин(ов) с поляны №${c.id} (1 за первый заговор хода, 2 за второй, 3 за третий) и положи жетон лицом вниз.`,
                lawRef: '13.5.2',
              },
            });
          }
        }

        // Move (Nimble ignores rule!)
        for (const toC of Object.values(state.board.clearings)) {
          if (toC.id === c.id) continue;
          const mv = checkMoveLegality(state, 'corvids', c.id, toC.id);
          if (mv.legal) {
            for (const cnt of Array.from(new Set([1, w]))) {
              actions.push({
                id: `corv_mv_${c.id}_${toC.id}_${cnt}`,
                label: `Движение (Ловкость): ${cnt} воин. №${c.id} → №${toC.id}`,
                sublabel: `${c.nameRu} → ${toC.nameRu}`,
                category: 'map',
                clearingId: c.id,
                toClearingId: toC.id,
                legal: true,
                command: { type: 'CORVIDS_MOVE', clearingId: c.id, toClearingId: toC.id, count: cnt },
                explanation: {
                  summary: 'Ловкое перемещение без проверки правления',
                  details: 'Благодаря способности «Ловкость» (§ 13.2.2) Вороны перемещаются независимо от того, кто правит полянами.',
                  lawRef: '13.2.2',
                },
              });
            }
          }
        }

        // Battle
        for (const seat of state.players) {
          const enemy = seat.faction;
          if (!enemy || enemy === 'corvids') continue;
          if (getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
            actions.push({
              id: `corv_bat_${c.id}_${enemy}`,
              label: `Сражение на №${c.id} против ${FACTIONS[enemy].shortRu}`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              legal: true,
              command: { type: 'CORVIDS_BATTLE', clearingId: c.id, targetFaction: enemy },
              explanation: { summary: 'Атаковать противника', details: 'Тратит 1 действие Ворон.', lawRef: '13.5.1' },
            });
          }
        }
      }

      // Trick: swap two face-down or two face-up plots
      const allPlots = Object.values(state.board.clearings).flatMap((cl) =>
        cl.plots.map((p) => ({ clearingId: cl.id, plot: p })),
      );
      for (let i = 0; i < allPlots.length; i += 1) {
        for (let j = i + 1; j < allPlots.length; j += 1) {
          const a = allPlots[i]!;
          const b = allPlots[j]!;
          if (a.plot.revealed === b.plot.revealed) {
            actions.push({
              id: `corv_trick_${a.clearingId}_${b.clearingId}`,
              label: `Уловка: поменять местами заговоры №${a.clearingId} ↔ №${b.clearingId}`,
              sublabel: a.plot.revealed ? 'Оба открытые' : 'Оба закрытые',
              category: 'faction',
              legal: true,
              command: { type: 'CORVIDS_TRICK', clearingId: a.clearingId, toClearingId: b.clearingId },
              explanation: {
                summary: 'Подменить два заговора одинакового статуса',
                details: 'Поменяй местами два закрытых или два открытых жетона заговора на любых полянах.',
                lawRef: '13.5.4',
              },
            });
          }
        }
      }
    }

    actions.push({
      id: 'corv_to_evening',
      label: `Перейти к Вечеру (действий осталось: ${corv.actionsLeft})`,
      category: 'phase',
      legal: true,
      command: { type: 'CORVIDS_TO_EVENING' },
      explanation: { summary: 'Перейти к Вечеру Ворон', details: 'Вечером можно либо сделать ещё 1 действие без добора карт, либо добрать карты.', lawRef: '13.6' },
    });
    return actions;
  }

  // Evening: Exert (+1 Daylight action, skip draw) OR Draw (1 + open Extortions)
  const openExtortions = Object.values(state.board.clearings).reduce(
    (sum, cl) => sum + cl.plots.filter((p) => p.revealed && p.plotType === 'extortion').length,
    0,
  );
  if (!corv.eveningExertUsed) {
    actions.push({
      id: 'corv_exert',
      label: 'Сверхусилие: выполнить ещё 1 дневное действие (ПРОПУСТИТЬ весь добор карт)',
      category: 'faction',
      legal: true,
      command: { type: 'CORVIDS_EXERT' },
      explanation: {
        summary: 'Дополнительное действие ценой вечернего добора',
        details: 'Если выбираешь Сверхусилие, получаешь 1 действие, но не берёшь карты на шаге добора этого Вечера.',
        lawRef: '13.6.1',
      },
    });
  }

  actions.push({
    id: 'corv_evening_finish',
    label: corv.eveningExertUsed
      ? 'Завершить ход (без добора после Сверхусилия)'
      : `Добрать карты (${1 + openExtortions}) и завершить ход`,
    category: 'phase',
    legal: true,
    command: { type: 'CORVIDS_EVENING_FINISH' },
    explanation: {
      summary: 'Завершить Вечер Вороньего заговора',
      details: `Открытых жетонов Вымогательства на карте: ${openExtortions}.`,
      lawRef: '13.6.2',
    },
  });
  return actions;
}

export function applyCorvidsCommand(state: GameState, cmd: GameCommand): boolean {
  const corv = state.factions.corvids;
  const player = getPlayerByFaction(state, 'corvids');
  if (!corv || !player) return false;

  switch (cmd.type) {
    case 'CRAFT_CARD': {
      if (state.phase !== 'birdsong' || !cmd.cardId) return false;
      return executeCraftCard(state, 'corvids', cmd.cardId);
    }
    case 'CORVIDS_FLIP': {
      if (state.phase !== 'birdsong' || !cmd.clearingId || !cmd.pieceId) return false;
      const c = state.board.clearings[cmd.clearingId];
      const pl = c?.plots.find((p) => p.id === cmd.pieceId && !p.revealed);
      if (!c || !pl || getFactionWarriorCount(c, 'corvids') <= 0 || pl.plotType === 'hidden') return false;

      pl.revealed = true;
      const totalOpen = Object.values(state.board.clearings).reduce(
        (sum, cl) => sum + cl.plots.filter((p) => p.revealed).length,
        0,
      );
      recordPhysicalOp(state, {
        faction: 'corvids',
        kind: 'flip_plot',
        titleRu: `Переверни заговор на поляне №${c.id} → «${CORVID_PLOT_NAMES_RU[pl.plotType]}»`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      awardVictoryPoints(state, 'corvids', totalOpen, `раскрыт заговор «${CORVID_PLOT_NAMES_RU[pl.plotType]}»`, '13.4.2');

      if (pl.plotType === 'bomb') {
        for (const seat of state.players) {
          const enemy = seat.faction;
          if (!enemy || enemy === 'corvids') continue;
          if (enemy === 'vagabond' || enemy === 'vagabond2') {
            const vag = state.factions[enemy];
            if (vag && vag.location.kind === 'clearing' && vag.location.clearingId === c.id) {
              let hits = 3;
              for (const it of vag.items) {
                if (!it.damaged && hits > 0) {
                  it.damaged = true;
                  it.onTrack = false;
                  hits -= 1;
                }
              }
            }
            continue;
          }
          const w = getFactionWarriorCount(c, enemy);
          if (w > 0) removeWarriorsFromClearing(state, c.id, enemy, w, 'corvids');
        }
        for (const b of [...c.buildings]) {
          if (b.faction !== 'neutral') removeComponentFromClearing(state, c.id, 'building', b.id, 'corvids');
        }
        for (const t of [...c.tokens]) {
          if (t.faction !== 'neutral') removeComponentFromClearing(state, c.id, 'token', t.id, 'corvids');
        }
        for (const rel of [...c.relics]) {
          removeComponentFromClearing(state, c.id, 'relic', rel.id, 'corvids');
        }
        removeComponentFromClearing(state, c.id, 'plot', pl.id, null);
      } else if (pl.plotType === 'extortion') {
        for (const seat of state.players) {
          const enemy = seat.faction;
          if (!enemy || enemy === 'corvids' || seat.hand.length === 0) continue;
          if (getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
            const rIdx = randomInt(seat.hand.length);
            const [stolen] = seat.hand.splice(rIdx, 1);
            if (stolen) player.hand.push(stolen);
          }
        }
      }
      return true;
    }
    case 'CORVIDS_RECRUIT': {
      if (state.phase !== 'birdsong' || corv.recruitedThisTurn || !cmd.cardId || !cmd.suit || cmd.suit === 'bird') return false;
      const idx = player.hand.findIndex((c) => c.id === cmd.cardId && (c.suit === cmd.suit || c.suit === 'bird'));
      if (idx < 0) return false;
      const [spent] = player.hand.splice(idx, 1);
      if (spent) routeDiscardedCard(state, spent);
      for (const c of Object.values(state.board.clearings)) {
        if (c.suit === cmd.suit) {
          placeWarriorsOnClearing(state, 'corvids', c.id, 1, 'вербовка Ворон');
        }
      }
      corv.recruitedThisTurn = true;
      return true;
    }
    case 'CORVIDS_TO_DAYLIGHT': {
      state.phase = 'daylight';
      return true;
    }
    case 'CORVIDS_PLOT': {
      const cost = 1 + corv.plotsPlacedThisTurn;
      if (state.phase !== 'daylight' || corv.actionsLeft <= 0 || !cmd.clearingId || !cmd.plotType) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c || c.plots.length > 0 || corv.plotReserve[cmd.plotType] <= 0 || getFactionWarriorCount(c, 'corvids') < cost) return false;
      if (isClearingBlockedForPlacement(state, c.id, 'corvids')) return false;
      removeWarriorsFromClearing(state, c.id, 'corvids', cost, null);
      corv.plotReserve[cmd.plotType] -= 1;
      c.plots.push({ id: nextId('plot'), plotType: cmd.plotType, revealed: false });
      corv.plotsPlacedThisTurn += 1;
      corv.actionsLeft -= 1;
      recordPhysicalOp(state, {
        faction: 'corvids',
        kind: 'place_token',
        titleRu: `Сними ${cost} воин(ов) Ворон и положи закрытый жетон Заговора на поляну №${c.id}`,
        detailRu: `${c.nameRu} (в тайне запомнено: ${CORVID_PLOT_NAMES_RU[cmd.plotType]})`,
        toClearingId: c.id,
      });
      appendLog(state, 'corvids', `Вороны закладывают скрытый заговор на поляне №${c.id}!`, '13.5.2');
      return true;
    }
    case 'CORVIDS_MOVE': {
      if (state.phase !== 'daylight' || corv.actionsLeft <= 0 || !cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
      const mv = checkMoveLegality(state, 'corvids', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal || !executeMoveWarriors(state, 'corvids', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry)) return false;
      corv.actionsLeft -= 1;
      return true;
    }
    case 'CORVIDS_BATTLE': {
      if (state.phase !== 'daylight' || corv.actionsLeft <= 0 || !cmd.clearingId || !cmd.targetFaction) return false;
      if (!startBattle(state, cmd.clearingId, 'corvids', cmd.targetFaction)) return false;
      corv.actionsLeft -= 1;
      return true;
    }
    case 'CORVIDS_TRICK': {
      if (state.phase !== 'daylight' || corv.actionsLeft <= 0 || !cmd.clearingId || !cmd.toClearingId) return false;
      const cA = state.board.clearings[cmd.clearingId];
      const cB = state.board.clearings[cmd.toClearingId];
      const pA = cA?.plots[0];
      const pB = cB?.plots[0];
      if (!cA || !cB || !pA || !pB || pA.revealed !== pB.revealed) return false;
      cA.plots[0] = pB;
      cB.plots[0] = pA;
      corv.actionsLeft -= 1;
      recordPhysicalOp(state, {
        faction: 'corvids',
        kind: 'flip_plot',
        titleRu: `Поменяй местами жетоны заговоров на полянах №${cA.id} и №${cB.id}`,
        detailRu: 'Уловка Ворон',
        fromClearingId: cA.id,
        toClearingId: cB.id,
      });
      appendLog(state, 'corvids', `Уловка: Вороны меняют местами заговоры на полянах №${cA.id} и №${cB.id}.`, '13.5.4');
      return true;
    }
    case 'CORVIDS_TO_EVENING': {
      state.phase = 'evening';
      return true;
    }
    case 'CORVIDS_EXERT': {
      if (state.phase !== 'evening' || corv.eveningExertUsed) return false;
      corv.eveningExertUsed = true;
      corv.actionsLeft = 1;
      state.phase = 'daylight';
      return true;
    }
    case 'CORVIDS_EVENING_FINISH': {
      if (state.phase !== 'evening') return false;
      if (!corv.eveningExertUsed) {
        const openExtortions = Object.values(state.board.clearings).reduce(
          (sum, cl) => sum + cl.plots.filter((p) => p.revealed && p.plotType === 'extortion').length,
          0,
        );
        drawCards(state, 'corvids', 1 + openExtortions);
      }
      return true;
    }
    default:
      return false;
  }
}
