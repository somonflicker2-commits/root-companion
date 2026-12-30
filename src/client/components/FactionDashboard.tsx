import type { ReactElement } from 'react';
import {
  ALLIANCE_SYMPATHY_VP,
  CATS_BUILDING_COSTS,
  CATS_BUILDING_VP,
  CORVID_PLOT_NAMES_RU,
  DUCHY_MINISTERS,
  EYRIE_LEADERS,
  EYRIE_ROOST_VP,
  FACTIONS,
  HUNDREDS_MOODS,
  ITEM_NAMES_RU,
  LIZARDS_GARDEN_VP,
  RELIC_NAMES_RU,
  SUIT_NAMES_RU,
  VAGABOND_ROLES,
} from '../../shared/constants';
import {
  getHundredsCommandCapacity,
  getHundredsProwessCapacity,
} from '../../shared/factions/hundreds';
import type { FactionId, GameState } from '../../shared/types';
import { ItemGlyph, SuitIcon } from '../icons';

export function FactionDashboard({
  state,
  faction,
}: {
  state: GameState;
  faction: FactionId;
}): ReactElement | null {
  if (faction === 'cats' && state.factions.cats) {
    const c = state.factions.cats;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Воины в запасе: <b>{c.warriorSupply}</b></span>
          <span>Дерево в запасе: <b>{c.woodSupply}</b></span>
          <span>Действий осталось: <b>{c.actionsLeft}</b></span>
        </div>
        <div className="tracks-list">
          {(['sawmill', 'workshop', 'recruiter'] as const).map((k) => {
            const title = k === 'sawmill' ? 'Лесопилки' : k === 'workshop' ? 'Мастерские' : 'Казармы';
            const placed = c.buildingsPlaced[k];
            const nextCost = placed < 6 ? `${CATS_BUILDING_COSTS[placed]} дер.` : 'макс.';
            return (
              <div key={k} className="track-row">
                <span className="track-label">{title} <small>({nextCost})</small></span>
                <div className="track-cells">
                  {CATS_BUILDING_VP[k].map((vp, idx) => (
                    <span
                      key={idx}
                      className={idx < placed ? 't-cell placed' : idx === placed ? 't-cell next' : 't-cell'}
                    >
                      {idx < placed ? '✓' : `+${vp}`}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (faction === 'eyrie' && state.factions.eyrie) {
    const e = state.factions.eyrie;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Лидер: <b>{e.leader ? EYRIE_LEADERS[e.leader].nameRu : 'Выбор после Смуты'}</b></span>
          <span>Воины в запасе: <b>{e.warriorSupply}</b></span>
          <span>Гнёзд: <b>{e.roostsPlaced}/7</b> (+{EYRIE_ROOST_VP[e.roostsPlaced]} ПО/вечер)</span>
        </div>
        <div className="decree-grid">
          {(['recruit', 'move', 'battle', 'build'] as const).map((col, idx) => {
            const colTitle = col === 'recruit' ? 'Вербовка' : col === 'move' ? 'Движение' : col === 'battle' ? 'Бой' : 'Стройка';
            return (
              <div key={col} className={e.decreeColumnIndex === idx && state.phase === 'daylight' ? 'decree-col active' : 'decree-col'}>
                <strong>{colTitle}</strong>
                <div className="decree-cards">
                  {e.decree[col].map((card) => (
                    <span
                      key={card.id}
                      className={e.usedDecreeCardIds.includes(card.id) ? 'mini-card done' : 'mini-card'}
                    >
                      <SuitIcon suit={card.suit} size={13} />
                      {card.effectId === 'loyal_vizier' ? 'Визирь' : SUIT_NAMES_RU[card.suit]}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (faction === 'alliance' && state.factions.alliance) {
    const a = state.factions.alliance;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Сторонников: <b>{a.supporters.length}</b></span>
          <span>Офицеров: <b>{a.officers}</b></span>
          <span>Воины в запасе: <b>{a.warriorSupply}</b></span>
          <span>Сочувствий: <b>{a.sympathyPlaced}/10</b> (след. +{ALLIANCE_SYMPATHY_VP[a.sympathyPlaced] ?? 4} ПО)</span>
        </div>
        <div className="stat-chips">
          {(['fox', 'rabbit', 'mouse'] as const).map((s) => (
            <span key={s} className={a.basesBuilt[s] ? 'badge-on' : 'badge-off'}>
              База {SUIT_NAMES_RU[s]}: {a.basesBuilt[s] ? 'На карте ✓' : 'На планшете'}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if ((faction === 'vagabond' || faction === 'vagabond2') && state.factions[faction]) {
    const v = state.factions[faction]!;
    const role = VAGABOND_ROLES[v.role];
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Роль: <b>{role.nameRu}</b> ({role.specialNameRu})</span>
          <span>
            Позиция:{' '}
            <b>
              {v.location.kind === 'clearing'
                ? `Поляна №${v.location.clearingId}`
                : `Лес «${state.board.forests[v.location.forestId]?.nameRu ?? v.location.forestId}»`}
            </b>
          </span>
        </div>
        <div className="satchel-grid">
          {v.items.map((it) => (
            <span
              key={it.id}
              className={`item-chip ${it.damaged ? 'damaged' : it.exhausted ? 'exhausted' : 'ready'}`}
              title={`${ITEM_NAMES_RU[it.type]}${it.onTrack ? ' (на шкале)' : ''}`}
            >
              {ItemGlyph({ item: it.type })} {ITEM_NAMES_RU[it.type]}
              {it.damaged ? ' ✕' : it.exhausted ? ' ↻' : ''}
            </span>
          ))}
        </div>
        <div className="stat-chips">
          {Object.entries(v.relations).map(([fId, rel]) => (
            <span key={fId} className={rel === 'hostile' ? 'rel-hostile' : rel === 'allied' ? 'rel-allied' : ''}>
              {FACTIONS[fId as FactionId].shortRu}:{' '}
              <b>{rel === 'hostile' ? 'Вражда ⚔' : rel === 'allied' ? 'Союз ★' : rel === 'cordial' ? 'Дружба' : 'Нейтр.'}</b>
            </span>
          ))}
        </div>
        <div className="quests-strip">
          {state.activeQuests.map((q) => (
            <span key={q.id} className="quest-pill">
              <SuitIcon suit={q.suit} size={13} /> {q.nameRu} ({ITEM_NAMES_RU[q.items[0]]} + {ITEM_NAMES_RU[q.items[1]]})
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (faction === 'riverfolk' && state.factions.riverfolk) {
    const r = state.factions.riverfolk;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Цены: Карта <b>{r.prices.handCard}</b> · Лодки <b>{r.prices.riverboats}</b> · Наёмники <b>{r.prices.mercenaries}</b></span>
          <span>Воины в запасе: <b>{r.warriorSupply}</b></span>
        </div>
        <div className="stat-chips">
          <span>Платежи: <b>{r.payments.length}</b></span>
          <span>Свободные средства: <b>{r.funds.length}</b> {r.funds.map((f, i) => <i key={i} className="fund-dot" style={{ background: FACTIONS[f].color }} />)}</span>
          <span>Занято: <b>{r.committed.length}</b></span>
        </div>
      </div>
    );
  }

  if (faction === 'lizards' && state.factions.lizards) {
    const l = state.factions.lizards;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>
            Изгнанники: <b>{SUIT_NAMES_RU[l.outcastSuit]}</b>
            {l.hatedOutcast ? ' 🔥 НЕНАВИСТЬ (−1 цена)' : ''}
          </span>
          <span>Послушники: <b>{l.acolyteCount}</b></span>
          <span>Потерянные души: <b>{l.lostSouls.length}</b></span>
          <span>Запас воинов: <b>{l.warriorSupply}</b></span>
        </div>
        <div className="stat-chips">
          {(['fox', 'rabbit', 'mouse'] as const).map((s) => (
            <span key={s}>
              Сады {SUIT_NAMES_RU[s]}: <b>{l.gardensPlaced[s]}/5</b> (+{LIZARDS_GARDEN_VP[l.gardensPlaced[s]]} ПО)
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (faction === 'duchy' && state.factions.duchy) {
    const d = state.factions.duchy;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>В Норе: <b>{d.burrowWarriors} воин.</b></span>
          <span>Запас: <b>{d.warriorSupply}</b></span>
          <span>Цитадели: <b>{d.buildingsPlaced.citadel}/3</b> · Рынки: <b>{d.buildingsPlaced.market}/3</b> · Туннели: <b>{d.tunnelsPlaced}/3</b></span>
        </div>
        <div className="stat-chips">
          <span>
            Министры ({d.ministersSwayed.length}):{' '}
            <b>
              {d.ministersSwayed.length > 0
                ? d.ministersSwayed.map((m) => DUCHY_MINISTERS[m].nameRu).join(', ')
                : 'пока не назначены'}
            </b>
          </span>
        </div>
      </div>
    );
  }

  if (faction === 'corvids' && state.factions.corvids) {
    const cv = state.factions.corvids;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Запас воинов: <b>{cv.warriorSupply}</b></span>
          <span>Действий осталось: <b>{cv.actionsLeft}</b></span>
        </div>
        <div className="stat-chips">
          {(['bomb', 'snare', 'extortion', 'raid'] as const).map((pt) => (
            <span key={pt}>
              {CORVID_PLOT_NAMES_RU[pt]}: <b>{cv.plotReserve[pt]}</b>
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (faction === 'hundreds' && state.factions.hundreds) {
    const h = state.factions.hundreds;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Настроение: <b>{HUNDREDS_MOODS[h.mood].nameRu}</b></span>
          <span>Командование: <b>{h.commandLeft}/{getHundredsCommandCapacity(h.hoardItems)}</b></span>
          <span>Доблесть: <b>{h.prowessLeft}/{getHundredsProwessCapacity(h.hoardItems)}</b></span>
          <span>Запас воинов: <b>{h.warriorSupply}</b></span>
        </div>
        <div className="stat-chips">
          <span>
            Сокровищница:{' '}
            <b>
              {h.hoardItems.length > 0
                ? h.hoardItems.map((i) => ITEM_NAMES_RU[i]).join(', ')
                : 'пуста'}
            </b>
          </span>
          <span>Крепостей: <b>{h.strongholdsPlaced}/6</b> · Толп: <b>{h.mobsPlaced}/5</b></span>
        </div>
      </div>
    );
  }

  if (faction === 'keepers' && state.factions.keepers) {
    const kp = state.factions.keepers;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Воины в запасе: <b>{kp.warriorSupply}</b></span>
          <span>Станций на поле: <b>{3 - kp.waystationsAvailable.length}/3</b></span>
        </div>
        <div className="decree-grid">
          {(['move', 'battle_delve', 'move_recover'] as const).map((col, idx) => {
            const name = idx === 0 ? '1. Движение' : idx === 1 ? '2. Бой и поиск' : '3. Возврат';
            return (
              <div key={col} className="decree-col">
                <strong>{name}</strong>
                <div className="decree-cards">
                  {kp.retinue[col].map((c) => (
                    <span key={c.id} className={kp.usedRetinueCardIds.includes(c.id) ? 'mini-card done' : 'mini-card'}>
                      <SuitIcon suit={c.suit} size={13} /> {SUIT_NAMES_RU[c.suit]}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="stat-chips">
          {(['figure', 'tablet', 'jewelry'] as const).map((rt) => (
            <span key={rt}>
              {RELIC_NAMES_RU[rt]}:{' '}
              <b>
                {kp.recoveredBoard[rt].map((r) => (r ? r.value : '·')).join(' ')}
              </b>
            </span>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
