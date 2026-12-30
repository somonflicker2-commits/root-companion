import { FACTIONS, ITEM_NAMES_RU } from './constants';
import {
  evaluateCraftCard,
  getCraftingPieceClearings,
  getFactionWarriorCount,
  getPlayerByFaction,
  hasPersistentEffect,
} from './board-rules';
import { nextId } from './rng';
import {
  appendLog,
  awardVictoryPoints,
  drawCards,
  removeComponentFromClearing,
  removeWarriorsFromClearing,
  routeDiscardedCard,
} from './state-helpers';
import type { ClearingSuit, CraftableItemType, FactionId, GameState } from './types';

export function executeCraftCard(
  state: GameState,
  faction: FactionId,
  cardId: string,
  options?: { hundredsMode?: 'hoard' | 'vp'; riverfolkExport?: boolean },
): boolean {
  const player = getPlayerByFaction(state, faction);
  if (!player) return false;
  const cardIdx = player.hand.findIndex((c) => c.id === cardId);
  if (cardIdx < 0) return false;
  const card = player.hand[cardIdx]!;

  const check = evaluateCraftCard(state, faction, card);
  if (!check.legal) return false;

  const allPieces = getCraftingPieceClearings(state, faction);
  for (const pid of check.pieceIds) {
    const piece = allPieces.find((p) => p.id === pid);
    if (!piece) continue;
    if (faction === 'cats') state.factions.cats?.workshopsUsedClearings.push(piece.clearingId);
    else if (faction === 'eyrie') state.factions.eyrie?.roostsUsedClearings.push(piece.clearingId);
    else if (faction === 'alliance') state.factions.alliance?.sympathyUsedClearings.push(piece.clearingId);
    else if (faction === 'lizards') state.factions.lizards?.gardensUsedClearings.push(piece.clearingId);
    else if (faction === 'duchy') state.factions.duchy?.buildingsUsedIds.push(piece.id);
    else if (faction === 'corvids') state.factions.corvids?.plotsUsedIds.push(piece.id);
    else if (faction === 'hundreds') state.factions.hundreds?.strongholdsUsedClearings.push(piece.clearingId);
    else if (faction === 'keepers') state.factions.keepers?.stationsUsedIds.push(piece.id);
    else if (faction === 'riverfolk' && state.factions.riverfolk) {
      state.factions.riverfolk.emptyTracksUsedForCraft[piece.suit] += 1;
      const fund = state.factions.riverfolk.funds.shift();
      if (fund) state.factions.riverfolk.committed.push(fund);
    } else if ((faction === 'vagabond' || faction === 'vagabond2') && state.factions[faction]) {
      const hammer = state.factions[faction]!.items.find((it) => it.id === piece.id);
      if (hammer) hammer.exhausted = true;
    }
  }

  player.hand.splice(cardIdx, 1);

  if (faction === 'riverfolk' && options?.riverfolkExport && card.kind === 'item' && state.factions.riverfolk) {
    routeDiscardedCard(state, card);
    if (state.factions.riverfolk.warriorSupply > 0) {
      state.factions.riverfolk.warriorSupply -= 1;
      state.factions.riverfolk.payments.push('riverfolk');
    }
    appendLog(state, 'riverfolk', `Экспорт «${card.nameRu}»: вместо предмета и ПО Выдры кладут 1 воина в Платежи.`, '11.5.3');
    return true;
  }

  if (card.kind === 'persistent') {
    player.craftedCards.push(card);
    appendLog(state, faction, `${FACTIONS[faction].shortRu} мастерит постоянное свойство «${card.nameRu}».`, '4.1.1');
    return true;
  }

  if (card.kind === 'item' && card.itemReward) {
    const item: CraftableItemType = card.itemReward;
    state.itemSupply[item] = Math.max(0, state.itemSupply[item] - 1);
    let vp = card.vpReward ?? 0;
    if (faction === 'eyrie' && state.factions.eyrie?.leader !== 'builder') {
      vp = 1;
    }
    if (hasPersistentEffect(state, faction, 'master_engravers')) {
      vp += 1;
    }

    if (faction === 'hundreds' && state.factions.hundreds) {
      if (options?.hundredsMode === 'vp') {
        awardVictoryPoints(state, faction, vp, `ремесло с уничтожением «${ITEM_NAMES_RU[item]}»`, '14.2.3');
      } else {
        if (state.factions.hundreds.hoardItems.length < 4) {
          state.factions.hundreds.hoardItems.push(item);
        } else {
          awardVictoryPoints(state, faction, 1, 'переполнение сокровищницы Сотни', '14.2.3');
        }
        appendLog(state, faction, `Повелитель сотен забирает «${ITEM_NAMES_RU[item]}» в сокровищницу.`, '14.2.3');
      }
    } else if ((faction === 'vagabond' || faction === 'vagabond2') && state.factions[faction]) {
      const onTrack = item === 'tea' || item === 'coin' || item === 'bag';
      const existingTrackCount = state.factions[faction]!.items.filter(
        (it) => it.type === item && it.onTrack,
      ).length;
      state.factions[faction]!.items.push({
        id: nextId('vitem'),
        type: item,
        exhausted: false,
        damaged: false,
        onTrack: onTrack && existingTrackCount < 3,
      });
      awardVictoryPoints(state, faction, vp, `ремесло «${ITEM_NAMES_RU[item]}»`, '4.1.2');
    } else {
      player.craftedItems.push(item);
      awardVictoryPoints(state, faction, vp, `ремесло «${ITEM_NAMES_RU[item]}»`, '4.1.2');
    }

    for (const other of state.players) {
      if (other.faction && other.faction !== faction && hasPersistentEffect(state, other.faction, 'murine_brokers')) {
        drawCards(state, other.faction, 1);
        appendLog(state, other.faction, 'Мышиные брокеры: +1 карта за чужое ремесло предмета.', '4.1');
      }
    }

    routeDiscardedCard(state, card);
    return true;
  }

  if (card.kind === 'immediate' && card.effectId.startsWith('favor_')) {
    const targetSuit: ClearingSuit =
      card.effectId === 'favor_foxes' ? 'fox' : card.effectId === 'favor_rabbits' ? 'rabbit' : 'mouse';
    resolveFavorCard(state, faction, targetSuit, card.nameRu);
    routeDiscardedCard(state, card);
    return true;
  }

  routeDiscardedCard(state, card);
  return true;
}

function resolveFavorCard(
  state: GameState,
  caster: FactionId,
  suit: ClearingSuit,
  cardNameRu: string,
): void {
  appendLog(state, caster, `${FACTIONS[caster].nameRu} сотворяет «${cardNameRu}»!`, '4.1.3');
  for (const c of Object.values(state.board.clearings)) {
    if (c.suit !== suit) continue;
    for (const p of state.players) {
      const f = p.faction;
      if (!f || f === caster) continue;
      if (f === 'vagabond' || f === 'vagabond2') {
        const vag = state.factions[f];
        if (vag && vag.location.kind === 'clearing' && vag.location.clearingId === c.id) {
          let hitsLeft = 3;
          for (const it of vag.items) {
            if (!it.damaged && hitsLeft > 0) {
              it.damaged = true;
              it.onTrack = false;
              hitsLeft -= 1;
            }
          }
        }
        continue;
      }
      const wCount = getFactionWarriorCount(c, f);
      if (wCount > 0) {
        removeWarriorsFromClearing(state, c.id, f, wCount, caster);
      }
    }

    for (const b of [...c.buildings]) {
      if (b.faction !== 'neutral' && b.faction !== caster) {
        removeComponentFromClearing(state, c.id, 'building', b.id, caster);
      }
    }
    for (const t of [...c.tokens]) {
      if (t.faction !== 'neutral' && t.faction !== caster) {
        removeComponentFromClearing(state, c.id, 'token', t.id, caster);
      }
    }
    if (caster !== 'corvids') {
      for (const pl of [...c.plots]) {
        removeComponentFromClearing(state, c.id, 'plot', pl.id, caster);
      }
    }
    if (caster !== 'keepers') {
      for (const rel of [...c.relics]) {
        removeComponentFromClearing(state, c.id, 'relic', rel.id, caster);
      }
    }
  }
}
