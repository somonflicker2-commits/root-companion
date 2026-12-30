import { FACTIONS, ITEM_NAMES_RU, SUIT_NAMES_RU } from './constants';
import type {
  CardSuit,
  ClearingState,
  ClearingSuit,
  CraftCostSuit,
  DeckCard,
  FactionId,
  GameState,
  PlayerSeat,
  RuleExplanation,
} from './types';

export function cardMatchesSuit(cardSuit: CardSuit, targetSuit: ClearingSuit, birdIsWild = true): boolean {
  if (cardSuit === targetSuit) return true;
  return birdIsWild && cardSuit === 'bird';
}

export function getPlayerByFaction(state: GameState, faction: FactionId): PlayerSeat | undefined {
  return state.players.find((p) => p.faction === faction);
}

export function hasPersistentEffect(state: GameState, faction: FactionId, effectId: string): boolean {
  const player = getPlayerByFaction(state, faction);
  return Boolean(player?.craftedCards.some((c) => c.effectId === effectId));
}

export function getFactionWarriorCount(clearing: ClearingState, faction: FactionId): number {
  const base = clearing.warriors[faction] ?? 0;
  const warlordBonus = faction === 'hundreds' && clearing.warlord ? 1 : 0;
  return base + warlordBonus;
}

export function getTotalPiecesOfFaction(
  state: GameState,
  clearingId: number,
  faction: FactionId,
): number {
  const c = state.board.clearings[clearingId];
  if (!c) return 0;
  if (faction === 'vagabond' || faction === 'vagabond2') {
    const v = state.factions[faction];
    return v?.location.kind === 'clearing' && v.location.clearingId === clearingId ? 1 : 0;
  }
  const warriors = getFactionWarriorCount(c, faction);
  const buildings = c.buildings.filter((b) => b.faction === faction).length;
  const tokens = c.tokens.filter((t) => t.faction === faction).length;
  const plots = faction === 'corvids' ? c.plots.length : 0;
  const relics = faction === 'keepers' ? c.relics.length : 0;
  return warriors + buildings + tokens + plots + relics;
}

export function isClearingBlockedForPlacement(
  state: GameState,
  clearingId: number,
  faction: FactionId,
): RuleExplanation | null {
  const c = state.board.clearings[clearingId];
  if (!c) {
    return { summary: 'Поляна не существует', details: 'Некорректный номер поляны.', lawRef: '2.5' };
  }
  if (c.tokens.some((t) => t.type === 'scorched_earth')) {
    return {
      summary: 'Поляна сожжена Разбойником',
      details: `На поляне №${clearingId} лежит факел «Выжженной земли» — размещать или перемещать туда любые компоненты запрещено.`,
      lawRef: '9.8',
    };
  }
  if (faction !== 'cats' && c.tokens.some((t) => t.type === 'keep')) {
    return {
      summary: 'Заблокировано Цитаделью Маркизы',
      details: `На поляне №${clearingId} стоит жетон Цитадели Маркизы де Коте. Враги могут входить туда перемещением, но не могут размещать там воинов, здания или жетоны.`,
      lawRef: '6.2.2',
    };
  }
  if (faction !== 'corvids' && c.plots.some((p) => p.revealed && p.plotType === 'snare')) {
    return {
      summary: 'Заблокировано Капканом Ворон',
      details: `На поляне №${clearingId} раскрыт жетон Капкана Вороньего заговора — враги не могут размещать здесь компоненты.`,
      lawRef: '13.7.2',
    };
  }
  return null;
}

export function getClearingRuler(
  state: GameState,
  clearingId: number,
): { ruler: FactionId | null; reasonRu: string } {
  const c = state.board.clearings[clearingId];
  if (!c) return { ruler: null, reasonRu: 'Поляна не найдена.' };

  if (c.buildings.some((b) => b.faction === 'lizards')) {
    return {
      ruler: 'lizards',
      reasonRu: `Поляной №${clearingId} правит Культ ящериц благодаря способности «Сады» (§ 10.2.2), перебивая даже численный перевес и Династии.`,
    };
  }

  const activeBuyer =
    state.activeFaction &&
    state.activeFaction !== 'riverfolk' &&
    (state.phase === 'daylight' || state.phase === 'evening') &&
    getPlayerByFaction(state, state.activeFaction)?.riverfolkServices.mercenariesActive
      ? state.activeFaction
      : null;

  const scores = new Map<FactionId, number>();
  for (const player of state.players) {
    const f = player.faction;
    if (!f || f === 'vagabond' || f === 'vagabond2') continue;
    let total = getFactionWarriorCount(c, f) + c.buildings.filter((b) => b.faction === f).length;

    if (activeBuyer === f) {
      total += getFactionWarriorCount(c, 'riverfolk');
    } else if (activeBuyer && f === 'riverfolk') {
      total -= getFactionWarriorCount(c, 'riverfolk');
    }

    if (hasPersistentEffect(state, f, 'soup_kitchens')) {
      const tokenCount =
        c.tokens.filter((t) => t.faction === f).length + (f === 'corvids' ? c.plots.length : 0);
      total += tokenCount * 2;
    }

    if (total > 0) {
      scores.set(f, total);
    }
  }

  if (scores.size === 0) {
    return { ruler: null, reasonRu: `На поляне №${clearingId} нет воинов и зданий — никто не правит (§ 2.5).` };
  }

  let bestScore = 0;
  let tied: FactionId[] = [];
  for (const [f, pts] of scores.entries()) {
    if (pts > bestScore) {
      bestScore = pts;
      tied = [f];
    } else if (pts === bestScore) {
      tied.push(f);
    }
  }

  if (tied.length === 1) {
    const winner = tied[0]!;
    return {
      ruler: winner,
      reasonRu: `${FACTIONS[winner].nameRu} правит поляной №${clearingId} с силой правления ${bestScore} (§ 2.5).`,
    };
  }

  if (tied.includes('eyrie')) {
    return {
      ruler: 'eyrie',
      reasonRu: `Ничья по силе правления (${bestScore}), но Крылатые династии выигрывают ничью благодаря свойству «Владыки леса» (§ 7.2.2).`,
    };
  }

  const names = tied.map((f) => FACTIONS[f].shortRu).join(' и ');
  return {
    ruler: null,
    reasonRu: `На поляне №${clearingId} ничья (${bestScore}) между ${names} — никто не правит (§ 2.5).`,
  };
}

export function getFreeBuildingSlots(clearing: ClearingState): number {
  return Math.max(0, clearing.buildingSlots - clearing.buildings.length);
}

export function areAdjacentByOpenPath(state: GameState, a: number, b: number): boolean {
  return state.board.paths.some(
    (p) => !p.closed && ((p.from === a && p.to === b) || (p.from === b && p.to === a)),
  );
}

export function areAdjacentByRiver(state: GameState, a: number, b: number): boolean {
  return state.board.rivers.some(
    (r) => (r.from === a && r.to === b) || (r.from === b && r.to === a),
  );
}

export function getCraftingPieceClearings(state: GameState, faction: FactionId): Array<{ id: string; clearingId: number; suit: ClearingSuit }> {
  const pieces: Array<{ id: string; clearingId: number; suit: ClearingSuit }> = [];
  for (const c of Object.values(state.board.clearings)) {
    if (faction === 'cats') {
      c.buildings
        .filter((b) => b.faction === 'cats' && b.type === 'workshop')
        .forEach((b, idx) => {
          if (!(state.factions.cats?.workshopsUsedClearings.filter((x) => x === c.id).length ?? 0 > idx)) {
            pieces.push({ id: b.id, clearingId: c.id, suit: c.suit });
          }
        });
    } else if (faction === 'eyrie') {
      c.buildings
        .filter((b) => b.faction === 'eyrie' && b.type === 'roost')
        .forEach((b) => {
          if (!state.factions.eyrie?.roostsUsedClearings.includes(c.id)) {
            pieces.push({ id: b.id, clearingId: c.id, suit: c.suit });
          }
        });
    } else if (faction === 'alliance') {
      c.tokens
        .filter((t) => t.faction === 'alliance' && t.type === 'sympathy')
        .forEach((t) => {
          if (!state.factions.alliance?.sympathyUsedClearings.includes(c.id)) {
            pieces.push({ id: t.id, clearingId: c.id, suit: c.suit });
          }
        });
    } else if (faction === 'lizards') {
      const outcast = state.factions.lizards?.outcastSuit;
      if (outcast && c.suit === outcast) {
        c.buildings
          .filter((b) => b.faction === 'lizards')
          .forEach((b, idx) => {
            const usedHere = state.factions.lizards?.gardensUsedClearings.filter((x) => x === c.id).length ?? 0;
            if (idx >= usedHere) {
              pieces.push({ id: b.id, clearingId: c.id, suit: c.suit });
            }
          });
      }
    } else if (faction === 'duchy') {
      c.buildings
        .filter((b) => b.faction === 'duchy' && (b.type === 'citadel' || b.type === 'market'))
        .forEach((b) => {
          if (!state.factions.duchy?.buildingsUsedIds.includes(b.id)) {
            pieces.push({ id: b.id, clearingId: c.id, suit: c.suit });
          }
        });
    } else if (faction === 'corvids') {
      c.plots.forEach((p) => {
        if (!state.factions.corvids?.plotsUsedIds.includes(p.id)) {
          pieces.push({ id: p.id, clearingId: c.id, suit: c.suit });
        }
      });
    } else if (faction === 'hundreds') {
      c.buildings
        .filter((b) => b.faction === 'hundreds' && b.type === 'stronghold')
        .forEach((b) => {
          if (!state.factions.hundreds?.strongholdsUsedClearings.includes(c.id)) {
            pieces.push({ id: b.id, clearingId: c.id, suit: c.suit });
          }
        });
    } else if (faction === 'keepers') {
      c.buildings
        .filter((b) => b.faction === 'keepers')
        .forEach((b) => {
          if (!state.factions.keepers?.stationsUsedIds.includes(b.id)) {
            pieces.push({ id: b.id, clearingId: c.id, suit: c.suit });
          }
        });
    }
  }

  if (faction === 'riverfolk' && state.factions.riverfolk) {
    const rf = state.factions.riverfolk;
    for (const suit of ['fox', 'rabbit', 'mouse'] as ClearingSuit[]) {
      const openSlots = rf.tradepostsPlaced[suit] - rf.emptyTracksUsedForCraft[suit];
      for (let i = 0; i < openSlots; i += 1) {
        pieces.push({ id: `rf_${suit}_${i}`, clearingId: 0, suit });
      }
    }
  }

  if ((faction === 'vagabond' || faction === 'vagabond2') && state.factions[faction]) {
    const v = state.factions[faction]!;
    if (v.location.kind === 'clearing') {
      const cSuit = state.board.clearings[v.location.clearingId]?.suit;
      if (cSuit) {
        v.items
          .filter((it) => it.type === 'hammer' && !it.exhausted && !it.damaged)
          .forEach((it) => {
            pieces.push({ id: it.id, clearingId: v.location.kind === 'clearing' ? v.location.clearingId : 0, suit: cSuit });
          });
      }
    }
  }

  return pieces;
}

export function matchCraftingCost(
  cost: CraftCostSuit[],
  available: Array<{ id: string; clearingId: number; suit: ClearingSuit }>,
): string[] | null {
  if (cost.length === 0) return null;
  const remaining = [...available];
  const chosen: string[] = [];

  const specific = cost.filter((s): s is ClearingSuit => s !== 'any');
  const wilds = cost.filter((s) => s === 'any').length;

  for (const req of specific) {
    const idx = remaining.findIndex((p) => p.suit === req);
    if (idx < 0) return null;
    chosen.push(remaining[idx]!.id);
    remaining.splice(idx, 1);
  }

  if (remaining.length < wilds) return null;
  for (let i = 0; i < wilds; i += 1) {
    chosen.push(remaining[i]!.id);
  }
  return chosen;
}

export function evaluateCraftCard(
  state: GameState,
  faction: FactionId,
  card: DeckCard,
): { legal: boolean; pieceIds: string[]; explanation: RuleExplanation } {
  if (card.kind === 'ambush' || card.kind === 'dominance' || card.craftCost.length === 0) {
    return {
      legal: false,
      pieceIds: [],
      explanation: {
        summary: 'Эта карта не создаётся ремеслом',
        details: `«${card.nameRu}» разыгрывается напрямую по своему условию, а не через компоненты ремесла.`,
        lawRef: card.lawRef,
      },
    };
  }

  if (card.kind === 'persistent' && hasPersistentEffect(state, faction, card.effectId)) {
    return {
      legal: false,
      pieceIds: [],
      explanation: {
        summary: 'Копия этого свойства уже лежит перед тобой',
        details: `Нельзя смастерить вторую копию постоянного свойства «${card.nameRu}», пока первая находится в игре.`,
        lawRef: '4.1.1',
      },
    };
  }

  if (card.kind === 'item' && card.itemReward) {
    const left = state.itemSupply[card.itemReward];
    if (left <= 0) {
      return {
        legal: false,
        pieceIds: [],
        explanation: {
          summary: `В общем запасе закончился предмет «${ITEM_NAMES_RU[card.itemReward]}»`,
          details: 'По правилам ремесла создать карту предмета нельзя, если соответствующего жетона больше нет в общем запасе на поле.',
          lawRef: '4.1.2',
        },
      };
    }
  }

  if (faction === 'riverfolk' && state.factions.riverfolk) {
    if (state.factions.riverfolk.funds.length < card.craftCost.length) {
      return {
        legal: false,
        pieceIds: [],
        explanation: {
          summary: 'Не хватает свободных средств Выдр',
          details: `Для ремесла «${card.nameRu}» нужно занять ${card.craftCost.length} средств на открытых ячейках торговых постов, а доступно только ${state.factions.riverfolk.funds.length}.`,
          lawRef: '11.5.3',
        },
      };
    }
  }

  const pieces = getCraftingPieceClearings(state, faction);
  const matched = matchCraftingCost(card.craftCost, pieces);
  if (!matched) {
    const reqText = card.craftCost
      .map((s) => (s === 'any' ? 'Любая масть' : SUIT_NAMES_RU[s]))
      .join(' + ');
    const haveText =
      pieces.length > 0
        ? pieces.map((p) => SUIT_NAMES_RU[p.suit]).join(', ')
        : 'нет готовых компонентов ремесла';
    return {
      legal: false,
      pieceIds: [],
      explanation: {
        summary: 'Не хватает готовых компонентов ремесла нужных мастей',
        details: `Требуется: ${reqText}. Сейчас доступно у твоей фракции: ${haveText}. Каждый компонент ремесла активируется не более одного раза за ход.`,
        lawRef: '4.1',
      },
    };
  }

  return {
    legal: true,
    pieceIds: matched,
    explanation: {
      summary: `Можно смастерить «${card.nameRu}»`,
      details: card.textRu,
      lawRef: card.lawRef,
    },
  };
}

export function checkMoveLegality(
  state: GameState,
  faction: FactionId,
  fromId: number,
  toId: number,
): { legal: boolean; viaFerry: boolean; viaTunnel: boolean; explanation: RuleExplanation } {
  const fromC = state.board.clearings[fromId];
  const toC = state.board.clearings[toId];
  if (!fromC || !toC || fromId === toId) {
    return {
      legal: false,
      viaFerry: false,
      viaTunnel: false,
      explanation: { summary: 'Некорректный маршрут', details: 'Выбери две разные поляны.', lawRef: '4.2' },
    };
  }

  if (toC.tokens.some((t) => t.type === 'scorched_earth')) {
    return {
      legal: false,
      viaFerry: false,
      viaTunnel: false,
      explanation: {
        summary: 'Поляна сожжена Разбойником',
        details: `Вход на поляну №${toId} навсегда закрыт эффектом «Выжженная земля».`,
        lawRef: '9.8',
      },
    };
  }

  if (faction !== 'corvids' && fromC.plots.some((p) => p.revealed && p.plotType === 'snare')) {
    return {
      legal: false,
      viaFerry: false,
      viaTunnel: false,
      explanation: {
        summary: 'Отряд удерживается Капканом Ворон',
        details: `На поляне №${fromId} открыт Капкан — вражеские фигурки не могут перемещаться с этой поляны, пока Капкан не уничтожен.`,
        lawRef: '13.7.2',
      },
    };
  }

  const openPath = areAdjacentByOpenPath(state, fromId, toId);
  const closedPath = state.board.paths.some(
    (p) => p.closed && ((p.from === fromId && p.to === toId) || (p.from === toId && p.to === fromId)),
  );
  const riverLink = areAdjacentByRiver(state, fromId, toId);
  const player = getPlayerByFaction(state, faction);
  const canUseRiverAsPath =
    faction === 'riverfolk' ||
    Boolean(player?.riverfolkServices.riverboatsActive) ||
    hasPersistentEffect(state, faction, 'boat_builders');

  const ferryAvailable =
    state.board.ferryClearingId === fromId &&
    Boolean(fromC.isCoastal && toC.isCoastal) &&
    !state.board.ferryUsedByThisTurn.includes(faction);

  const craftClearings = new Set(getCraftingPieceClearings(state, faction).map((p) => p.clearingId));
  const viaTunnelsCard =
    hasPersistentEffect(state, faction, 'tunnels_card') &&
    craftClearings.has(fromId) &&
    craftClearings.has(toId);

  const connected =
    openPath || (riverLink && canUseRiverAsPath) || ferryAvailable || viaTunnelsCard;

  if (!connected) {
    return {
      legal: false,
      viaFerry: false,
      viaTunnel: false,
      explanation: {
        summary: closedPath
          ? `Тропа №${fromId} ↔ №${toId} завалена камнями`
          : `Поляны №${fromId} и №${toId} не соединены доступным путём`,
        details: closedPath
          ? 'На карте «Горы» заваленную тропу нельзя использовать для перемещения, пока кто-нибудь не расчистит её днём за карту подходящей масти (§ 16.2).'
          : 'Для перемещения между полянами нужна открытая тропа (или речной путь для Выдр / покупателя Лодок / карты «Корабелы», Паром на Озере или карта «Туннели»).',
        lawRef: '4.2',
      },
    };
  }

  const ignoresRule =
    faction === 'corvids' ||
    faction === 'vagabond' ||
    faction === 'vagabond2' ||
    (faction === 'riverfolk' && riverLink) ||
    hasPersistentEffect(state, faction, 'corvid_planners');

  if (!ignoresRule) {
    const rFrom = getClearingRuler(state, fromId);
    const rTo = getClearingRuler(state, toId);
    if (rFrom.ruler !== faction && rTo.ruler !== faction) {
      return {
        legal: false,
        viaFerry: false,
        viaTunnel: false,
        explanation: {
          summary: 'Ты не правишь ни начальной, ни конечной поляной',
          details: `По общему правилу перемещения (§ 4.2.1) ты обязан править поляной отправления №${fromId} ИЛИ поляной назначения №${toId}. Сейчас: ${rFrom.reasonRu} ${rTo.reasonRu}`,
          lawRef: '4.2.1',
        },
      };
    }
  }

  const viaFerry = !openPath && !(riverLink && canUseRiverAsPath) && !viaTunnelsCard && ferryAvailable;
  return {
    legal: true,
    viaFerry,
    viaTunnel: viaTunnelsCard,
    explanation: {
      summary: viaFerry
        ? `Переправа на Пароме №${fromId} → №${toId} (+1 карта)`
        : `Перемещение №${fromId} → №${toId} доступно`,
      details: viaFerry
        ? 'Паром перевезёт отряд по Озеру на прибрежную поляну, а ты сразу возьмёшь 1 карту (раз за ход).'
        : 'Маршрут открыт и условие правления выполнено.',
      lawRef: viaFerry ? '16.2' : '4.2',
    },
  };
}

export function checkWoodSupplyChain(
  state: GameState,
  targetClearingId: number,
): { totalAvailableWood: number; contributingClearings: number[]; explanationRu: string } {
  const visited = new Set<number>();
  const queue: number[] = [];

  if (getClearingRuler(state, targetClearingId).ruler === 'cats') {
    visited.add(targetClearingId);
    queue.push(targetClearingId);
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const p of state.board.paths) {
      if (p.closed) continue;
      const next = p.from === curr ? p.to : p.to === curr ? p.from : null;
      if (next !== null && !visited.has(next)) {
        if (getClearingRuler(state, next).ruler === 'cats') {
          visited.add(next);
          queue.push(next);
        }
      }
    }
  }

  let total = 0;
  const contributing: number[] = [];
  for (const cid of visited) {
    const woodHere =
      state.board.clearings[cid]?.tokens.filter((t) => t.type === 'wood').length ?? 0;
    if (woodHere > 0) {
      total += woodHere;
      contributing.push(cid);
    }
  }

  const allWoodClearings = Object.values(state.board.clearings)
    .filter((c) => c.tokens.some((t) => t.type === 'wood'))
    .map((c) => c.id);
  const disconnected = allWoodClearings.filter((id) => !visited.has(id));

  const explanationRu =
    disconnected.length > 0
      ? `Доступно дерева по цепочке подконтрольных полян: ${total}. Отрезано дерево на полянах №${disconnected.join(', №')} (нет непрерывной цепи правления Маркизы, § 6.5.4).`
      : `Доступно дерева по цепочке подконтрольных полян: ${total} (§ 6.5.4).`;

  return { totalAvailableWood: total, contributingClearings: contributing, explanationRu };
}
