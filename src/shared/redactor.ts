import type { DeckCard, FactionId, GameState, QuestCard } from './types';

const HIDDEN_CARD: DeckCard = {
  id: 'hidden_card',
  effectId: 'hidden',
  nameRu: 'Скрытая карта',
  suit: 'bird',
  kind: 'immediate',
  craftCost: [],
  textRu: 'Закрытая карта',
  lawRef: '2.1',
  hidden: true,
};

const HIDDEN_QUEST: QuestCard = {
  id: 'hidden_quest',
  nameRu: 'Скрытое задание',
  suit: 'fox',
  items: ['torch', 'boots'],
  hidden: true,
};

export function redactGameStateForViewer(
  state: GameState,
  viewerPlayerId: string | 'table_tv',
): GameState {
  const clone: GameState = structuredClone(state);
  const viewerSeat =
    viewerPlayerId === 'table_tv'
      ? undefined
      : clone.players.find((p) => p.playerId === viewerPlayerId);
  const viewerFaction: FactionId | null = viewerSeat?.faction ?? null;

  // 1. Hide draw deck & quest draw deck order from everyone
  clone.deck = clone.deck.map((_, i) => ({ ...HIDDEN_CARD, id: `deck_hidden_${i}` }));
  clone.questDeck = clone.questDeck.map((_, i) => ({ ...HIDDEN_QUEST, id: `quest_hidden_${i}` }));

  // 2. Hide player hands, EXCEPT:
  //    - viewer's own hand
  //    - Riverfolk Company's hand (Open Hand rule § 11.2.2 — always public to everyone!)
  //    - hands explicitly revealed to viewerFaction via Outrage or Codebreakers
  const revealedToViewer = viewerFaction ? (clone.revealedHandsTo[viewerFaction] ?? []) : [];
  for (const p of clone.players) {
    const isSelf = viewerSeat?.playerId === p.playerId;
    const isOpenRiverfolk = p.faction === 'riverfolk';
    const isRevealed = Boolean(p.faction && revealedToViewer.includes(p.faction));
    if (!isSelf && !isOpenRiverfolk && !isRevealed) {
      p.hand = p.hand.map((_, idx) => ({ ...HIDDEN_CARD, id: `hand_${p.seatIndex}_${idx}` }));
    }
  }

  // 3. Hide Woodland Alliance Supporters from non-Alliance viewers
  if (clone.factions.alliance && viewerFaction !== 'alliance') {
    clone.factions.alliance.supporters = clone.factions.alliance.supporters.map((_, idx) => ({
      ...HIDDEN_CARD,
      id: `sup_hidden_${idx}`,
    }));
  }

  // 4. Hide unrevealed Corvid plots, unrevealed Keepers relics, and unrevealed Ruin items
  for (const c of Object.values(clone.board.clearings)) {
    for (const b of c.buildings) {
      if (b.type === 'ruin' && b.ruinItems) {
        b.ruinCount = b.ruinItems.length;
        delete b.ruinItems;
      }
    }
    if (viewerFaction !== 'corvids') {
      for (const pl of c.plots) {
        if (!pl.revealed) {
          pl.plotType = 'hidden';
        }
      }
    }
    if (viewerFaction !== 'keepers') {
      for (const rel of c.relics) {
        if (!rel.revealed) {
          rel.value = 1;
        }
      }
    }
  }

  for (const f of Object.values(clone.board.forests)) {
    for (const rel of f.relics) {
      if (!rel.revealed && viewerFaction !== 'keepers') {
        rel.value = 1;
      }
    }
  }

  // 5. Strip secret plot reminders from physical ops for non-Corvid viewers
  if (viewerFaction !== 'corvids') {
    for (const op of clone.physicalOpsThisTurn) {
      op.detailRu = op.detailRu.replace(/\s*\(в тайне запомнено:[^)]+\)/g, '');
    }
  }

  return clone;
}
