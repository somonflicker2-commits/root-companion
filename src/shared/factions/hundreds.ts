import {
  FACTIONS,
  HUNDREDS_MOODS,
  HUNDREDS_OPPRESSION_VP,
  ITEM_NAMES_RU,
  SUIT_NAMES_RU,
} from '../constants';
import {
  areAdjacentByOpenPath,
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
import { nextId, rollMobDie } from '../rng';
import {
  appendLog,
  awardVictoryPoints,
  drawCards,
  executeMoveWarriors,
  placeWarriorsOnClearing,
  recordPhysicalOp,
  removeComponentFromClearing,
  routeDiscardedCard,
} from '../state-helpers';
import type { ActionChoice, CraftableItemType, GameCommand, GameState, HundredsMoodId } from '../types';

const COMMAND_ITEMS: CraftableItemType[] = ['tea', 'boots', 'bag', 'coin'];

function calcHoardScale(count: number): number {
  if (count <= 0) return 1;
  if (count <= 2) return 2;
  if (count === 3) return 3;
  return 4;
}

export function getHundredsCommandCapacity(hoard: CraftableItemType[]): number {
  const n = Math.min(4, hoard.filter((i) => COMMAND_ITEMS.includes(i)).length);
  return calcHoardScale(n);
}

export function getHundredsProwessCapacity(hoard: CraftableItemType[]): number {
  const n = Math.min(4, hoard.filter((i) => !COMMAND_ITEMS.includes(i)).length);
  return calcHoardScale(n);
}

function findWarlordClearingId(state: GameState): number | null {
  for (const c of Object.values(state.board.clearings)) {
    if (c.warlord) return c.id;
  }
  return null;
}

export function getHundredsActions(state: GameState): ActionChoice[] {
  const hun = state.factions.hundreds;
  const player = getPlayerByFaction(state, 'hundreds');
  if (!hun || !player) return [];
  const actions: ActionChoice[] = [];

  if (state.phase === 'birdsong') {
    if (hun.birdsongStage === 'raze') {
      const mobClearings = Object.values(state.board.clearings).filter((c) =>
        c.tokens.some((t) => t.type === 'mob'),
      );
      actions.push({
        id: 'hun_raze',
        label: `Разорение толпами (${mobClearings.length} полян) и бросок кубика толпы`,
        category: 'phase',
        legal: true,
        command: { type: 'HUNDREDS_RAZE_AND_RECRUIT' },
        explanation: {
          summary: 'Утреннее Разорение и Вербовка Повелителя сотен',
          details: 'На всех полянах с толпами уничтожаются вражеские здания, жетоны и руины (предметы из руин забираются в сокровищницу!). Затем бросается кубик толпы и выполняется вербовка у полководца и крепостей.',
          lawRef: '14.4',
        },
      });
      return actions;
    }

    if (hun.birdsongStage === 'anoint') {
      for (const c of Object.values(state.board.clearings)) {
        const hasOwnWarrior = (c.warriors.hundreds ?? 0) > 0;
        const anyOwn = Object.values(state.board.clearings).some((cl) => (cl.warriors.hundreds ?? 0) > 0);
        if (anyOwn && !hasOwnWarrior) continue;
        actions.push({
          id: `hun_anoint_${c.id}`,
          label: `Короновать нового Полководца на поляне №${c.id}`,
          sublabel: c.nameRu,
          category: 'map',
          clearingId: c.id,
          legal: true,
          command: { type: 'HUNDREDS_ANOINT', clearingId: c.id },
          explanation: {
            summary: 'Назначить нового Полководца',
            details: anyOwn
              ? 'Замени одного своего воина на карте фигуркой Полководца.'
              : 'На карте нет воинов Сотни — поставь Полководца на любую поляну.',
            lawRef: '14.4.3',
          },
        });
      }
      return actions;
    }

    // Choose new Mood (§ 14.4.4)
    for (const mId of Object.keys(HUNDREDS_MOODS) as HundredsMoodId[]) {
      if (mId === hun.mood && hun.mood !== 'lavish') continue;
      const def = HUNDREDS_MOODS[mId];
      const blocked = Boolean(def.blockedByItem && hun.hoardItems.includes(def.blockedByItem));
      actions.push({
        id: `hun_mood_${mId}`,
        label: `Настроение: «${def.nameRu}»`,
        sublabel: blocked && def.blockedByItem
          ? `Заблокировано предметом «${ITEM_NAMES_RU[def.blockedByItem]}» в сокровищнице`
          : def.effectRu,
        category: 'faction',
        legal: !blocked,
        command: { type: 'HUNDREDS_PICK_MOOD', moodId: mId },
        explanation: {
          summary: blocked
            ? `Нельзя выбрать «${def.nameRu}» из-за сокровища`
            : `Сменить настроение Полководца на «${def.nameRu}»`,
          details: def.effectRu,
          lawRef: '14.4.4',
        },
      });
    }
    return actions;
  }

  if (state.phase === 'daylight') {
    // Craft via Strongholds (Hoard vs VP choice!)
    for (const card of player.hand) {
      if (card.craftCost.length === 0) continue;
      const ev = evaluateCraftCard(state, 'hundreds', card);
      if (card.kind === 'item') {
        actions.push({
          id: `hun_craft_hoard_${card.id}`,
          label: `Смастерить «${card.nameRu}» → В сокровищницу (0 ПО, усилит шкалу)`,
          category: 'card',
          cardId: card.id,
          legal: ev.legal,
          command: { type: 'HUNDREDS_CRAFT', cardId: card.id, flag: false },
          explanation: ev.explanation,
        });
        actions.push({
          id: `hun_craft_vp_${card.id}`,
          label: `Смастерить «${card.nameRu}» → Сжечь ради +${card.vpReward ?? 1} ПО`,
          category: 'card',
          cardId: card.id,
          legal: ev.legal,
          command: { type: 'HUNDREDS_CRAFT', cardId: card.id, flag: true },
          explanation: {
            summary: 'Презрение к роскоши (§ 14.2.3)',
            details: 'Создавая предмет, Повелитель сотен выбирает: положить его в сокровищницу без ПО ИЛИ навсегда убрать предмет из игры ради указанных на карте ПО.',
            lawRef: '14.2.3',
          },
        });
      } else {
        actions.push({
          id: `hun_craft_${card.id}`,
          label: `Смастерить «${card.nameRu}»`,
          category: 'card',
          cardId: card.id,
          legal: ev.legal,
          command: { type: 'HUNDREDS_CRAFT', cardId: card.id, flag: false },
          explanation: ev.explanation,
        });
      }
    }

    // Command actions
    if (hun.commandLeft > 0) {
      for (const c of Object.values(state.board.clearings)) {
        const w = getFactionWarriorCount(c, 'hundreds');
        if (w > 0) {
          for (const toC of Object.values(state.board.clearings)) {
            if (toC.id === c.id) continue;
            const mv = checkMoveLegality(state, 'hundreds', c.id, toC.id);
            if (mv.legal) {
              actions.push({
                id: `hun_cmd_mv_${c.id}_${toC.id}`,
                label: `Командование: переместить отряд (${w}) №${c.id} → №${toC.id}`,
                sublabel: `${c.nameRu} → ${toC.nameRu}`,
                category: 'map',
                clearingId: c.id,
                toClearingId: toC.id,
                legal: true,
                command: { type: 'HUNDREDS_CMD_MOVE', clearingId: c.id, toClearingId: toC.id, count: w, flag: c.warlord },
                explanation: mv.explanation,
              });
            }
          }
          for (const seat of state.players) {
            const enemy = seat.faction;
            if (!enemy || enemy === 'hundreds') continue;
            if (getTotalPiecesOfFaction(state, c.id, enemy) > 0) {
              actions.push({
                id: `hun_cmd_bat_${c.id}_${enemy}`,
                label: `Командование: бой на №${c.id} против ${FACTIONS[enemy].shortRu}`,
                category: 'map',
                clearingId: c.id,
                legal: true,
                command: { type: 'HUNDREDS_CMD_BATTLE', clearingId: c.id, targetFaction: enemy },
                explanation: { summary: 'Бой по Командованию', details: 'Тратит 1 очко Командования.', lawRef: '14.5.2' },
              });
              if (seat.craftedItems.length > 0 && enemy !== 'vagabond' && enemy !== 'vagabond2') {
                actions.push({
                  id: `hun_cmd_loot_${c.id}_${enemy}`,
                  label: `Командование (Грабёж!): атаковать ${FACTIONS[enemy].shortRu} на №${c.id} ради предмета`,
                  sublabel: 'Без урона с кубика, но заберёшь предмет, если будешь править после боя',
                  category: 'map',
                  clearingId: c.id,
                  legal: true,
                  command: { type: 'HUNDREDS_CMD_BATTLE', clearingId: c.id, targetFaction: enemy, flag: true },
                  explanation: {
                    summary: 'Грабёж (Looting, § 14.2.4)',
                    details: 'Ты не наносишь выпавшие на кубике удары, но если после боя правишь поляной — отбираешь у защитника предмет в сокровищницу!',
                    lawRef: '14.2.4',
                  },
                });
              }
            }
          }
        }

        // Build Stronghold
        if (
          hun.strongholdsPlaced < 6 &&
          getClearingRuler(state, c.id).ruler === 'hundreds' &&
          getFreeBuildingSlots(c) > 0 &&
          !isClearingBlockedForPlacement(state, c.id, 'hundreds')
        ) {
          for (const card of player.hand) {
            if (!cardMatchesSuit(card.suit, c.suit)) continue;
            actions.push({
              id: `hun_build_${c.id}_${card.id}`,
              label: `Командование: Крепость на №${c.id} за «${card.nameRu}»`,
              sublabel: c.nameRu,
              category: 'map',
              clearingId: c.id,
              cardId: card.id,
              legal: true,
              command: { type: 'HUNDREDS_BUILD', clearingId: c.id, cardId: card.id },
              explanation: {
                summary: 'Возвести Крепость Сотни',
                details: 'Потрать 1 очко Командования и карту масти подконтрольной поляны со свободным слотом.',
                lawRef: '14.5.2',
              },
            });
          }
        }
      }
    }

    // Advance the Warlord
    const warlordCid = findWarlordClearingId(state);
    if (warlordCid && hun.prowessLeft > 0) {
      const wc = state.board.clearings[warlordCid]!;
      const totalWithWarlord = getFactionWarriorCount(wc, 'hundreds');
      for (const toC of Object.values(state.board.clearings)) {
        if (toC.id === warlordCid) continue;
        const mv = checkMoveLegality(state, 'hundreds', warlordCid, toC.id);
        if (mv.legal) {
          actions.push({
            id: `hun_adv_mv_${toC.id}`,
            label: `Продвижение Полководца: марш (${totalWithWarlord}) №${warlordCid} → №${toC.id}`,
            sublabel: `${wc.nameRu} → ${toC.nameRu}`,
            category: 'map',
            clearingId: warlordCid,
            toClearingId: toC.id,
            legal: true,
            command: { type: 'HUNDREDS_ADVANCE_MOVE', clearingId: warlordCid, toClearingId: toC.id, count: totalWithWarlord },
            explanation: {
              summary: 'Марш во главе с Полководцем',
              details: 'Тратит 1 Продвижение (по шкале Доблести), после чего Полководец может также бесплатно сразиться на новой поляне!',
              lawRef: '14.5.3',
            },
          });
        }
      }
      for (const seat of state.players) {
        const enemy = seat.faction;
        if (!enemy || enemy === 'hundreds') continue;
        if (getTotalPiecesOfFaction(state, warlordCid, enemy) > 0) {
          actions.push({
            id: `hun_adv_bat_${enemy}`,
            label: `Продвижение Полководца: бой на №${warlordCid} против ${FACTIONS[enemy].shortRu}`,
            category: 'map',
            clearingId: warlordCid,
            legal: true,
            command: { type: 'HUNDREDS_ADVANCE_BATTLE', clearingId: warlordCid, targetFaction: enemy },
            explanation: { summary: 'Бой Полководца по шкале Доблести', details: 'Использует 1 Продвижение Полководца.', lawRef: '14.5.3' },
          });
        }
      }
    }

    actions.push({
      id: 'hun_to_evening',
      label: `Завершить День → Вечер (Команд.: ${hun.commandLeft} · Продвиж.: ${hun.prowessLeft})`,
      category: 'phase',
      legal: true,
      command: { type: 'HUNDREDS_TO_EVENING' },
      explanation: { summary: 'Перейти к Подстрекательству и Угнетению', details: 'Вечером Сотни разжигают толпы и получают ПО за угнетённые поляны.', lawRef: '14.6' },
    });
    return actions;
  }

  // Evening: Incite Mobs + Oppression scoring
  if (hun.mobsPlaced < 5) {
    for (const c of Object.values(state.board.clearings)) {
      if (getFactionWarriorCount(c, 'hundreds') <= 0 || c.tokens.some((t) => t.type === 'mob')) continue;
      if (isClearingBlockedForPlacement(state, c.id, 'hundreds')) continue;
      for (const card of player.hand) {
        if (!cardMatchesSuit(card.suit, c.suit)) continue;
        actions.push({
          id: `hun_incite_${c.id}_${card.id}`,
          label: `Подстрекательство: Толпа на №${c.id} за «${card.nameRu}»`,
          sublabel: c.nameRu,
          category: 'map',
          clearingId: c.id,
          cardId: card.id,
          legal: true,
          command: { type: 'HUNDREDS_INCITE', clearingId: c.id, cardId: card.id },
          explanation: {
            summary: 'Разжечь Толпу на поляне со своими войсками',
            details: 'Потрать подходящую карту, чтобы положить жетон Толпы (следующим утром она сожжёт там все вражеские постройки и руины!).',
            lawRef: '14.6.1',
          },
        });
      }
    }
  }

  const oppressed = countOppressedClearings(state);
  const vp = HUNDREDS_OPPRESSION_VP[Math.min(6, oppressed)] ?? 4;
  actions.push({
    id: 'hun_evening_finish',
    label: `Угнетение (${oppressed} полян → +${vp} ПО), добор карт и конец хода`,
    category: 'phase',
    legal: true,
    command: { type: 'HUNDREDS_EVENING_FINISH' },
    explanation: {
      summary: 'Подсчёт Угнетения и добор карт',
      details: `Угнетены поляны, где правит Повелитель сотен, есть его компонент и НЕТ ни одного вражеского компонента (сейчас таких: ${oppressed} → +${vp} ПО).`,
      lawRef: '14.6.2',
    },
  });
  return actions;
}

function countOppressedClearings(state: GameState): number {
  let count = 0;
  for (const c of Object.values(state.board.clearings)) {
    if (getClearingRuler(state, c.id).ruler !== 'hundreds') continue;
    if (getTotalPiecesOfFaction(state, c.id, 'hundreds') <= 0) continue;
    const anyEnemy = state.players.some(
      (p) => p.faction && p.faction !== 'hundreds' && getTotalPiecesOfFaction(state, c.id, p.faction) > 0,
    );
    if (!anyEnemy) count += 1;
  }
  return count;
}

export function applyHundredsCommand(state: GameState, cmd: GameCommand): boolean {
  const hun = state.factions.hundreds;
  const player = getPlayerByFaction(state, 'hundreds');
  if (!hun || !player) return false;

  switch (cmd.type) {
    case 'HUNDREDS_RAZE_AND_RECRUIT': {
      if (state.phase !== 'birdsong') return false;
      const mobClearings = Object.values(state.board.clearings).filter((c) =>
        c.tokens.some((t) => t.type === 'mob'),
      );
      for (const c of mobClearings) {
        for (const b of [...c.buildings]) {
          if (b.type === 'ruin') {
            const item = b.ruinItems?.shift();
            const idx = c.buildings.findIndex((x) => x.id === b.id);
            if (idx >= 0) c.buildings.splice(idx, 1);
            if (item) {
              if (hun.hoardItems.length < 4) hun.hoardItems.push(item as CraftableItemType);
              else awardVictoryPoints(state, 'hundreds', 1, 'сокровище из руин (переполнение)', '14.4.1');
            }
            recordPhysicalOp(state, {
              faction: 'hundreds',
              kind: 'remove_building',
              titleRu: `Толпа разорила Руину на поляне №${c.id} — убери руину`,
              detailRu: c.nameRu,
              fromClearingId: c.id,
            });
          } else if (b.faction !== 'hundreds') {
            removeComponentFromClearing(state, c.id, 'building', b.id, 'hundreds');
          }
        }
        for (const t of [...c.tokens]) {
          if (t.faction !== 'hundreds' && t.faction !== 'neutral') {
            removeComponentFromClearing(state, c.id, 'token', t.id, 'hundreds');
          }
        }
        for (const pl of [...c.plots]) removeComponentFromClearing(state, c.id, 'plot', pl.id, 'hundreds');
      }

      if (mobClearings.length > 0 && hun.mobsPlaced < 5) {
        const rolledSuit = rollMobDie();
        const candidate = Object.values(state.board.clearings).find(
          (cl) =>
            cl.suit === rolledSuit &&
            !cl.tokens.some((t) => t.type === 'mob') &&
            !isClearingBlockedForPlacement(state, cl.id, 'hundreds') &&
            mobClearings.some((mc) => areAdjacentByOpenPath(state, mc.id, cl.id)),
        );
        if (candidate) {
          candidate.tokens.push({ id: nextId('mob'), faction: 'hundreds', type: 'mob' });
          hun.mobsPlaced += 1;
          recordPhysicalOp(state, {
            faction: 'hundreds',
            kind: 'place_token',
            titleRu: `Кубик толпы (${SUIT_NAMES_RU[rolledSuit]}): положи Толпу на поляну №${candidate.id}`,
            detailRu: candidate.nameRu,
            toClearingId: candidate.id,
          });
        }
      }

      // Recruit
      const prowess = getHundredsProwessCapacity(hun.hoardItems);
      const wCid = findWarlordClearingId(state);
      if (wCid) {
        placeWarriorsOnClearing(state, 'hundreds', wCid, prowess, 'вербовка у Полководца');
      }
      for (const c of Object.values(state.board.clearings)) {
        const sh = c.buildings.filter((b) => b.faction === 'hundreds' && b.type === 'stronghold').length;
        if (sh > 0) placeWarriorsOnClearing(state, 'hundreds', c.id, sh, 'вербовка в Крепости');
      }

      hun.birdsongStage = hun.warlordOnBoard ? 'mood' : 'anoint';
      return true;
    }
    case 'HUNDREDS_ANOINT': {
      if (state.phase !== 'birdsong' || !cmd.clearingId) return false;
      const c = state.board.clearings[cmd.clearingId];
      if (!c) return false;
      if ((c.warriors.hundreds ?? 0) > 0) {
        c.warriors.hundreds! -= 1;
        if (c.warriors.hundreds === 0) delete c.warriors.hundreds;
        hun.warriorSupply += 1;
      }
      c.warlord = true;
      hun.warlordOnBoard = true;
      hun.birdsongStage = 'mood';
      recordPhysicalOp(state, {
        faction: 'hundreds',
        kind: 'place_warlord',
        titleRu: `Поставь Полководца на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      return true;
    }
    case 'HUNDREDS_PICK_MOOD': {
      if (state.phase !== 'birdsong' || !cmd.moodId) return false;
      const def = HUNDREDS_MOODS[cmd.moodId];
      if (def.blockedByItem && hun.hoardItems.includes(def.blockedByItem)) return false;
      hun.mood = cmd.moodId;
      hun.commandLeft = getHundredsCommandCapacity(hun.hoardItems);
      hun.prowessLeft = getHundredsProwessCapacity(hun.hoardItems);
      state.phase = 'daylight';
      appendLog(state, 'hundreds', `Повелитель сотен выбирает настроение «${def.nameRu}» (Команд.: ${hun.commandLeft}, Доблесть: ${hun.prowessLeft}).`, '14.4.4');
      return true;
    }
    case 'HUNDREDS_CRAFT': {
      if (state.phase !== 'daylight' || !cmd.cardId) return false;
      const ok = executeCraftCard(state, 'hundreds', cmd.cardId, {
        hundredsMode: cmd.flag ? 'vp' : 'hoard',
      });
      if (ok) {
        hun.commandLeft = Math.max(hun.commandLeft, getHundredsCommandCapacity(hun.hoardItems));
        hun.prowessLeft = Math.max(hun.prowessLeft, getHundredsProwessCapacity(hun.hoardItems));
      }
      return ok;
    }
    case 'HUNDREDS_CMD_MOVE': {
      if (state.phase !== 'daylight' || hun.commandLeft <= 0 || !cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
      const mv = checkMoveLegality(state, 'hundreds', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal || !executeMoveWarriors(state, 'hundreds', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry, Boolean(cmd.flag))) return false;
      hun.commandLeft -= 1;
      return true;
    }
    case 'HUNDREDS_CMD_BATTLE': {
      if (state.phase !== 'daylight' || hun.commandLeft <= 0 || !cmd.clearingId || !cmd.targetFaction) return false;
      if (!startBattle(state, cmd.clearingId, 'hundreds', cmd.targetFaction, { looting: Boolean(cmd.flag) })) return false;
      hun.commandLeft -= 1;
      return true;
    }
    case 'HUNDREDS_BUILD': {
      if (state.phase !== 'daylight' || hun.commandLeft <= 0 || hun.strongholdsPlaced >= 6 || !cmd.clearingId || !cmd.cardId) return false;
      const c = state.board.clearings[cmd.clearingId];
      const idx = player.hand.findIndex((card) => card.id === cmd.cardId && cardMatchesSuit(card.suit, c?.suit ?? 'fox'));
      if (!c || idx < 0 || getFreeBuildingSlots(c) <= 0 || getClearingRuler(state, c.id).ruler !== 'hundreds') return false;
      if (isClearingBlockedForPlacement(state, c.id, 'hundreds')) return false;
      const [spent] = player.hand.splice(idx, 1);
      if (spent) routeDiscardedCard(state, spent);
      c.buildings.push({ id: nextId('stronghold'), faction: 'hundreds', type: 'stronghold' });
      hun.strongholdsPlaced += 1;
      hun.commandLeft -= 1;
      recordPhysicalOp(state, {
        faction: 'hundreds',
        kind: 'place_building',
        titleRu: `Поставь Крепость Сотни на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      return true;
    }
    case 'HUNDREDS_ADVANCE_MOVE': {
      if (state.phase !== 'daylight' || hun.prowessLeft <= 0 || !cmd.clearingId || !cmd.toClearingId || !cmd.count) return false;
      const mv = checkMoveLegality(state, 'hundreds', cmd.clearingId, cmd.toClearingId);
      if (!mv.legal || !executeMoveWarriors(state, 'hundreds', cmd.clearingId, cmd.toClearingId, cmd.count, mv.viaFerry, true)) return false;
      hun.prowessLeft -= 1;
      return true;
    }
    case 'HUNDREDS_ADVANCE_BATTLE': {
      if (state.phase !== 'daylight' || hun.prowessLeft <= 0 || !cmd.clearingId || !cmd.targetFaction) return false;
      if (!startBattle(state, cmd.clearingId, 'hundreds', cmd.targetFaction)) return false;
      hun.prowessLeft -= 1;
      return true;
    }
    case 'HUNDREDS_TO_EVENING': {
      state.phase = 'evening';
      return true;
    }
    case 'HUNDREDS_INCITE': {
      if (state.phase !== 'evening' || hun.mobsPlaced >= 5 || !cmd.clearingId || !cmd.cardId) return false;
      const c = state.board.clearings[cmd.clearingId];
      const idx = player.hand.findIndex((card) => card.id === cmd.cardId && cardMatchesSuit(card.suit, c?.suit ?? 'fox'));
      if (!c || idx < 0 || getFactionWarriorCount(c, 'hundreds') <= 0 || c.tokens.some((t) => t.type === 'mob')) return false;
      const [spent] = player.hand.splice(idx, 1);
      if (spent) routeDiscardedCard(state, spent);
      c.tokens.push({ id: nextId('mob'), faction: 'hundreds', type: 'mob' });
      hun.mobsPlaced += 1;
      recordPhysicalOp(state, {
        faction: 'hundreds',
        kind: 'place_token',
        titleRu: `Положи жетон Толпы на поляну №${c.id}`,
        detailRu: c.nameRu,
        toClearingId: c.id,
      });
      return true;
    }
    case 'HUNDREDS_EVENING_FINISH': {
      if (state.phase !== 'evening') return false;
      const opp = countOppressedClearings(state);
      const vp = HUNDREDS_OPPRESSION_VP[Math.min(6, opp)] ?? 4;
      if (vp > 0) awardVictoryPoints(state, 'hundreds', vp, `угнетение ${opp} полян`, '14.6.2');
      let drawCount = 1;
      if (hun.mood === 'rowdy') {
        const wCid = findWarlordClearingId(state);
        let enemyPieces = 0;
        if (wCid) {
          for (const p of state.players) {
            if (p.faction && p.faction !== 'hundreds') {
              enemyPieces += getTotalPiecesOfFaction(state, wCid, p.faction);
            }
          }
        }
        drawCount += enemyPieces >= 3 ? 2 : 1;
      }
      drawCards(state, 'hundreds', drawCount);
      return true;
    }
    default:
      return false;
  }
}
