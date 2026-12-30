import { type CSSProperties, type ReactElement, useState } from 'react';
import { FACTIONS, ITEM_NAMES_RU, SUIT_COLORS, SUIT_NAMES_RU } from '../../shared/constants';
import type { ActionChoice, DeckCard, GameCommand, GameState, PlayerSeat } from '../../shared/types';
import { playCardRustle } from '../audio';
import { ItemSprite, SuitIcon, UiIcon } from '../icons';
import { ModalDialog } from './ModalDialog';

function getKindBadgeRu(kind: DeckCard['kind']): string {
  switch (kind) {
    case 'persistent':
      return 'Постоянный эффект';
    case 'item':
      return 'Ремесло предмета';
    case 'immediate':
      return 'Разовый эффект';
    case 'ambush':
      return 'Засада в бою';
    case 'dominance':
      return 'Условие победы';
  }
}

function PhysicalRootCard({
  card,
  playable,
  large = false,
  onClick,
}: {
  card: DeckCard;
  playable?: boolean;
  large?: boolean;
  onClick?: () => void;
}): ReactElement {
  const isRabbit = card.suit === 'rabbit';
  const cls = [
    'root-card',
    `kind-${card.kind}`,
    playable ? 'playable' : '',
    large ? 'is-large' : '',
    isRabbit ? 'suit-light-header' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const inner = (
    <>
      <div className="root-card-banner">
        <span className="root-card-suit-crest">
          <SuitIcon suit={card.suit} size={large ? 20 : 15} />
        </span>
        <strong className="root-card-title">{card.nameRu}</strong>
      </div>

      <div className="root-card-mid">
        {card.craftCost.length > 0 && (
          <div className="root-card-cost-ribbon" title="Требуемые мастерские для ремесла">
            {card.craftCost.map((cs, i) => (
              <span key={i} className="cost-pip">
                <SuitIcon suit={cs} size={large ? 16 : 13} />
              </span>
            ))}
          </div>
        )}

        <div className="root-card-art-space">
          <span className="card-suit-label">{SUIT_NAMES_RU[card.suit]}</span>
          {card.itemReward && (
            <div className="card-reward-row">
              <ItemSprite item={card.itemReward} size={large ? 38 : 28} />
              {card.vpReward ? <span className="card-vp-seal">+{card.vpReward} ПО</span> : null}
            </div>
          )}
          {!card.itemReward && card.vpReward ? (
            <div className="card-reward-row">
              <span className="card-vp-seal">+{card.vpReward} ПО</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className={`root-card-textbox box-${card.kind}`}>
        <span className="card-kind-kicker">{getKindBadgeRu(card.kind)}</span>
        <p className="root-card-text">{card.textRu}</p>
      </div>
    </>
  );

  const style = { '--card-suit': SUIT_COLORS[card.suit] } as CSSProperties;

  if (!onClick) {
    return (
      <article className={cls} style={style}>
        {inner}
      </article>
    );
  }

  return (
    <button type="button" className={cls} style={style} onClick={onClick}>
      {inner}
    </button>
  );
}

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

  const visibleOpponentHands = state.players.filter(
    (p) =>
      p.playerId !== mySeat.playerId &&
      p.hand.length > 0 &&
      p.hand.some((c) => !c.hidden),
  );

  return (
    <section className="rulebook-box hand-section" aria-label="Ваши карты и предметы">
      <div className="hand-meta-bar">
        <span className="row-inline-tight">
          <UiIcon name="cards" size={16} />
          <span>
            Рука: <b>{mySeat.hand.length}</b>
            {mySeat.hand.length > 5 ? <em className="warn-tag"> (лимит вечером: 5)</em> : null}
          </span>
        </span>
        <span className="deck-counts">
          Колода: <b>{state.deck.length}</b> · Сброс: <b>{state.discardPile.length}</b>
        </span>
      </div>

      {mySeat.craftedCards.length > 0 || mySeat.craftedItems.length > 0 ? (
        <div className="crafted-strip">
          {mySeat.craftedCards.map((cc) => (
            <span key={cc.id} className="crafted-pill" title={cc.textRu}>
              <SuitIcon suit={cc.suit} size={13} />
              <span>{cc.nameRu}</span>
            </span>
          ))}
          {mySeat.craftedItems.map((it, idx) => (
            <span key={`${it}_${idx}`} className="crafted-item-pill">
              <ItemSprite item={it} size={20} />
              <span>{ITEM_NAMES_RU[it]}</span>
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
              <PhysicalRootCard
                key={card.id}
                card={card}
                playable={hasLegalAct}
                onClick={() => {
                  playCardRustle();
                  setInspectedCard(card);
                }}
              />
            );
          })
        )}
      </div>

      {visibleOpponentHands.map((op) => (
        <div key={op.playerId} className="open-hand-banner">
          <small>
            Открытая рука ({op.faction ? FACTIONS[op.faction].shortRu : op.name}):{' '}
            {op.hand
              .filter((c) => !c.hidden)
              .map((c) => `${c.nameRu} [${SUIT_NAMES_RU[c.suit]}]`)
              .join(' · ')}
          </small>
        </div>
      ))}

      <ModalDialog
        open={inspectedCard !== null}
        title={inspectedCard ? `${inspectedCard.nameRu} — § ${inspectedCard.lawRef}` : 'Карта'}
        onClose={() => setInspectedCard(null)}
      >
        {inspectedCard && (
          <div className="card-inspect-body">
            <div className="card-inspect-showcase">
              <PhysicalRootCard card={inspectedCard} large />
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
                        Недоступно: {act.explanation.summary} ({act.explanation.details})
                      </small>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <small className="hint-line">
                В текущую фазу для этой карты нет прямых розыгрышей.
              </small>
            )}
          </div>
        )}
      </ModalDialog>
    </section>
  );
}
