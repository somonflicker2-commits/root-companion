import { type ReactElement, useState } from 'react';
import { FACTIONS, ITEM_NAMES_RU, SUIT_COLORS, SUIT_NAMES_RU } from '../../shared/constants';
import type { ActionChoice, DeckCard, GameCommand, GameState, PlayerSeat } from '../../shared/types';
import { playCardRustle } from '../audio';
import { ItemGlyph, SuitIcon } from '../icons';
import { ModalDialog } from './ModalDialog';

export function HandFan({
  state,
  mySeat,
  actions,
  onExecute,
}: {
  state: GameState;
  mySeat: PlayerSeat | undefined;
  actions: ActionChoice[];
  onExecute: (cmd: GameCommand, labelRu?: string) => void;
}): ReactElement | null {
  const [inspectedCard, setInspectedCard] = useState<DeckCard | null>(null);

  if (!mySeat) return null;

  const cardActions = inspectedCard
    ? actions.filter((a) => a.cardId === inspectedCard.id)
    : [];

  // Check if any other player's hand is openly visible (Riverfolk or Outrage/Codebreakers reveal!)
  const visibleOpponentHands = state.players.filter(
    (p) =>
      p.playerId !== mySeat.playerId &&
      p.hand.length > 0 &&
      p.hand.some((c) => !c.hidden),
  );

  return (
    <section className="hand-section" aria-label="Ваши карты и предметы">
      <div className="hand-meta-bar">
        <span>
          🃏 Твоя рука: <b>{mySeat.hand.length}</b>
          {mySeat.hand.length > 5 ? <em className="warn-tag"> (лимит к концу вечера: 5)</em> : null}
        </span>
        <span>
          Колода: <b>{state.deck.length}</b> · Сброс: <b>{state.discardPile.length}</b>
        </span>
      </div>

      {mySeat.craftedCards.length > 0 || mySeat.craftedItems.length > 0 ? (
        <div className="crafted-strip">
          {mySeat.craftedCards.map((cc) => (
            <span key={cc.id} className="crafted-pill" title={cc.textRu}>
              <SuitIcon suit={cc.suit} size={13} /> {cc.nameRu}
            </span>
          ))}
          {mySeat.craftedItems.map((it, idx) => (
            <span key={`${it}_${idx}`} className="crafted-item-pill">
              {ItemGlyph({ item: it })} {ITEM_NAMES_RU[it]}
            </span>
          ))}
        </div>
      ) : null}

      <div className="cards-fan-scroller">
        {mySeat.hand.length === 0 ? (
          <div className="empty-hand-note">В руке сейчас нет карт</div>
        ) : (
          mySeat.hand.map((card) => {
            const hasLegalAct = actions.some((a) => a.cardId === card.id && a.legal);
            return (
              <button
                key={card.id}
                type="button"
                className={hasLegalAct ? 'root-card playable' : 'root-card'}
                style={{ '--card-suit': SUIT_COLORS[card.suit] } as React.CSSProperties}
                onClick={() => {
                  playCardRustle();
                  setInspectedCard(card);
                }}
              >
                <div className="root-card-top">
                  <SuitIcon suit={card.suit} size={15} />
                  <span>{SUIT_NAMES_RU[card.suit]}</span>
                </div>
                <strong className="root-card-title">{card.nameRu}</strong>
                {card.craftCost.length > 0 && (
                  <div className="root-card-cost">
                    {card.craftCost.map((cs, i) => (
                      <SuitIcon key={i} suit={cs} size={13} />
                    ))}
                    {card.vpReward ? <b className="vp-tag">+{card.vpReward} ПО</b> : null}
                  </div>
                )}
                <small className="root-card-text">{card.textRu}</small>
              </button>
            );
          })
        )}
      </div>

      {visibleOpponentHands.map((op) => (
        <div key={op.playerId} className="open-hand-banner">
          <small>
            👁 Открытая рука ({op.faction ? FACTIONS[op.faction].shortRu : op.name}):{' '}
            {op.hand
              .filter((c) => !c.hidden)
              .map((c) => `${c.nameRu} [${SUIT_NAMES_RU[c.suit]}]`)
              .join(' · ')}
          </small>
        </div>
      ))}

      <ModalDialog
        open={inspectedCard !== null}
        title={inspectedCard ? `${inspectedCard.nameRu} (${SUIT_NAMES_RU[inspectedCard.suit]})` : 'Карта'}
        onClose={() => setInspectedCard(null)}
      >
        {inspectedCard && (
          <div className="card-inspect-body">
            <div className="rule-card">
              <div className="rule-card-head">
                <div className="row-inline">
                  <SuitIcon suit={inspectedCard.suit} size={20} />
                  <strong>{SUIT_NAMES_RU[inspectedCard.suit]}</strong>
                </div>
                <span className="law-pill">Законы леса · § {inspectedCard.lawRef}</span>
              </div>
              {inspectedCard.craftCost.length > 0 && (
                <p className="row-inline">
                  <span>Стоимость ремесла:</span>
                  {inspectedCard.craftCost.map((cs, i) => (
                    <SuitIcon key={i} suit={cs} size={16} />
                  ))}
                </p>
              )}
              <p>{inspectedCard.textRu}</p>
            </div>

            {cardActions.length > 0 ? (
              <div className="card-actions-stack">
                {cardActions.map((act) => (
                  <div key={act.id} className="inspect-act-item">
                    <button
                      type="button"
                      disabled={!act.legal}
                      className={act.legal ? 'primary-cta' : 'secondary-btn'}
                      onClick={() => {
                        onExecute(act.command, act.label);
                        setInspectedCard(null);
                      }}
                    >
                      {act.label}
                    </button>
                    {!act.legal && (
                      <small className="why-blocked">
                        Почему сейчас нельзя: {act.explanation.summary} ({act.explanation.details})
                      </small>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <small className="hint-line">
                В текущую фазу с этой картой нет прямых действий.
              </small>
            )}
          </div>
        )}
      </ModalDialog>
    </section>
  );
}
