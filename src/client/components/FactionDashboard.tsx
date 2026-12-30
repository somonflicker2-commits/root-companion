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
import {
  ItemSprite,
  SuitIcon,
  getBuildingSpriteSrc,
  getPlotSpriteSrc,
  getRelicSpriteSrc,
  getTokenSpriteSrc,
  getVagabondPortraitSrc,
} from '../icons';

function PieceMini({ src, alt, size = 20 }: { src: string; alt: string; size?: number }): ReactElement {
  return <img src={src} alt={alt} width={size} height={size} className="board-piece-mini" draggable={false} />;
}

function CatsBoard({ state }: { state: GameState }): ReactElement | null {
  const c = state.factions.cats;
  if (!c) return null;
  return (
    <div className="faction-board">
      <div className="stat-chips">
        <span>Воины в запасе: <b>{c.warriorSupply}</b></span>
        <span className="row-inline-tight">
          <PieceMini src={getTokenSpriteSrc('wood')} alt="Дерево" size={18} />
          <span>Дерево: <b>{c.woodSupply}</b></span>
        </span>
        <span>Действий в Дневную фазу: <b>{c.actionsLeft}</b></span>
      </div>
      <div className="tracks-list">
        {(['sawmill', 'workshop', 'recruiter'] as const).map((k) => {
          const title = k === 'sawmill' ? 'Лесопилки' : k === 'workshop' ? 'Мастерские' : 'Казармы';
          const placed = c.buildingsPlaced[k];
          const nextCost = placed < 6 ? `${CATS_BUILDING_COSTS[placed]} дер.` : 'все на поле';
          return (
            <div key={k} className="track-row">
              <span className="track-label row-inline-tight">
                <PieceMini src={getBuildingSpriteSrc(k)} alt={title} size={22} />
                <span>{title} <small>({nextCost})</small></span>
              </span>
              <div className="track-cells">
                {CATS_BUILDING_VP[k].map((vp, idx) => (
                  <span
                    key={idx}
                    className={idx < placed ? 't-cell placed' : idx === placed ? 't-cell next' : 't-cell'}
                  >
                    {idx < placed ? 'На поле' : `+${vp}`}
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

function EyrieAndAllianceBoard({
  state,
  faction,
}: {
  state: GameState;
  faction: 'eyrie' | 'alliance';
}): ReactElement | null {
  if (faction === 'eyrie' && state.factions.eyrie) {
    const e = state.factions.eyrie;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Лидер: <b>{e.leader ? EYRIE_LEADERS[e.leader].nameRu : 'Выбор после Смуты'}</b></span>
          <span>Воины в запасе: <b>{e.warriorSupply}</b></span>
          <span className="row-inline-tight">
            <PieceMini src={getBuildingSpriteSrc('roost')} alt="Гнёзда" size={18} />
            <span>Гнёзд: <b>{e.roostsPlaced}/7</b> (+{EYRIE_ROOST_VP[e.roostsPlaced]} ПО вечером)</span>
          </span>
        </div>
        <div className="decree-grid">
          {(['recruit', 'move', 'battle', 'build'] as const).map((col, idx) => {
            const colTitle =
              col === 'recruit' ? 'Вербовка' : col === 'move' ? 'Движение' : col === 'battle' ? 'Сражение' : 'Стройка';
            return (
              <div
                key={col}
                className={e.decreeColumnIndex === idx && state.phase === 'daylight' ? 'decree-col active' : 'decree-col'}
              >
                <strong>{colTitle}</strong>
                <div className="decree-cards">
                  {e.decree[col].map((card) => (
                    <span
                      key={card.id}
                      className={e.usedDecreeCardIds.includes(card.id) ? 'mini-card done' : 'mini-card'}
                    >
                      <SuitIcon suit={card.suit} size={13} />
                      <span>{card.effectId === 'loyal_vizier' ? 'Визирь' : SUIT_NAMES_RU[card.suit]}</span>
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

  const a = state.factions.alliance;
  if (!a) return null;
  return (
    <div className="faction-board">
      <div className="stat-chips">
        <span>Сторонники: <b>{a.supporters.length}</b></span>
        <span>Офицеры: <b>{a.officers}</b></span>
        <span>Воины: <b>{a.warriorSupply}</b></span>
        <span className="row-inline-tight">
          <PieceMini src={getTokenSpriteSrc('sympathy')} alt="Поддержка" size={18} />
          <span>Поддержка: <b>{a.sympathyPlaced}/10</b> (след. +{ALLIANCE_SYMPATHY_VP[a.sympathyPlaced] ?? 4} ПО)</span>
        </span>
      </div>
      <div className="stat-chips">
        {(['fox', 'rabbit', 'mouse'] as const).map((s) => (
          <span key={s} className={a.basesBuilt[s] ? 'badge-on row-inline-tight' : 'badge-off row-inline-tight'}>
            <PieceMini src={getBuildingSpriteSrc(`base_${s}`)} alt={SUIT_NAMES_RU[s]} size={18} />
            <span>База ({SUIT_NAMES_RU[s]}): {a.basesBuilt[s] ? 'на поле' : 'на планшете'}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function VagabondBoard({
  state,
  faction,
}: {
  state: GameState;
  faction: 'vagabond' | 'vagabond2';
}): ReactElement | null {
  const v = state.factions[faction];
  if (!v) return null;
  const role = VAGABOND_ROLES[v.role];
  return (
    <div className="faction-board vagabond-board-layout">
      <div className="vagabond-portrait-frame">
        <img
          src={getVagabondPortraitSrc(v.role)}
          alt={role.nameRu}
          width={132}
          height={94}
          className="vagabond-role-card-img"
        />
      </div>
      <div className="vagabond-details-col">
        <div className="stat-chips">
          <span>Персонаж: <b>{role.nameRu}</b> ({role.specialNameRu})</span>
          <span>
            Место:{' '}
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
            >
              <ItemSprite item={it.type} size={24} exhausted={it.exhausted} damaged={it.damaged} />
              <span>{ITEM_NAMES_RU[it.type]}</span>
              {it.damaged ? <small className="item-state-tag">сломан</small> : it.exhausted ? <small className="item-state-tag">повёрнут</small> : null}
            </span>
          ))}
        </div>
        <div className="stat-chips">
          {Object.entries(v.relations).map(([fId, rel]) => (
            <span key={fId} className={rel === 'hostile' ? 'rel-hostile' : rel === 'allied' ? 'rel-allied' : ''}>
              {FACTIONS[fId as FactionId].shortRu}:{' '}
              <b>{rel === 'hostile' ? 'Вражда' : rel === 'allied' ? 'Союз' : rel === 'cordial' ? 'Дружба' : 'Нейтр.'}</b>
            </span>
          ))}
        </div>
        <div className="quests-strip">
          {state.activeQuests.map((q) => (
            <span key={q.id} className="quest-pill">
              <SuitIcon suit={q.suit} size={14} />
              <span>{q.nameRu}</span>
              <ItemSprite item={q.items[0]} size={18} />
              <ItemSprite item={q.items[1]} size={18} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function ExpansionFactionBoard({
  state,
  faction,
}: {
  state: GameState;
  faction: Exclude<FactionId, 'cats' | 'eyrie' | 'alliance' | 'vagabond' | 'vagabond2'>;
}): ReactElement | null {
  if (faction === 'riverfolk' && state.factions.riverfolk) {
    const r = state.factions.riverfolk;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span>Тарифы услуг: Карта <b>{r.prices.handCard}</b> · Лодки <b>{r.prices.riverboats}</b> · Наёмники <b>{r.prices.mercenaries}</b></span>
          <span>Воины в запасе: <b>{r.warriorSupply}</b></span>
        </div>
        <div className="stat-chips">
          <span>Оплата: <b>{r.payments.length}</b></span>
          <span>
            Свободные средства: <b>{r.funds.length}</b>{' '}
            {r.funds.map((f, i) => (
              <i key={i} className="fund-dot" style={{ background: FACTIONS[f].color }} />
            ))}
          </span>
          <span>Потрачено: <b>{r.committed.length}</b></span>
        </div>
      </div>
    );
  }

  if (faction === 'lizards' && state.factions.lizards) {
    const l = state.factions.lizards;
    return (
      <div className="faction-board">
        <div className="stat-chips">
          <span className="row-inline-tight">
            <span>Изгнанники:</span>
            <SuitIcon suit={l.outcastSuit} size={15} />
            <b>{SUIT_NAMES_RU[l.outcastSuit]}</b>
            {l.hatedOutcast && <em className="hated-tag">Ненависть (−1)</em>}
          </span>
          <span>Послушники: <b>{l.acolyteCount}</b></span>
          <span>Потерянные души: <b>{l.lostSouls.length}</b></span>
          <span>Запас воинов: <b>{l.warriorSupply}</b></span>
        </div>
        <div className="stat-chips">
          {(['fox', 'rabbit', 'mouse'] as const).map((s) => (
            <span key={s} className="row-inline-tight">
              <PieceMini src={getBuildingSpriteSrc(`garden_${s}`)} alt={SUIT_NAMES_RU[s]} size={18} />
              <span>Сады ({SUIT_NAMES_RU[s]}): <b>{l.gardensPlaced[s]}/5</b> (+{LIZARDS_GARDEN_VP[l.gardensPlaced[s]]} ПО)</span>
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
          <span className="row-inline-tight">
            <PieceMini src={getBuildingSpriteSrc('citadel')} alt="Цитадель" size={18} />
            <b>{d.buildingsPlaced.citadel}/3</b>
            <PieceMini src={getBuildingSpriteSrc('market')} alt="Рынок" size={18} />
            <b>{d.buildingsPlaced.market}/3</b>
            <PieceMini src={getTokenSpriteSrc('tunnel')} alt="Туннель" size={18} />
            <b>{d.tunnelsPlaced}/3</b>
          </span>
        </div>
        <div className="stat-chips">
          <span>
            Министры ({d.ministersSwayed.length}):{' '}
            <b>
              {d.ministersSwayed.length > 0
                ? d.ministersSwayed.map((m) => DUCHY_MINISTERS[m].nameRu).join(', ')
                : 'не назначены'}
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
            <span key={pt} className="row-inline-tight">
              <PieceMini src={getPlotSpriteSrc(pt, true)} alt={CORVID_PLOT_NAMES_RU[pt]} size={20} />
              <span>{CORVID_PLOT_NAMES_RU[pt]}: <b>{cv.plotReserve[pt]}</b></span>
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
          <span className="row-inline-tight">
            <span>Сокровищница:</span>
            {h.hoardItems.length > 0
              ? h.hoardItems.map((it, idx) => <ItemSprite key={`${it}_${idx}`} item={it} size={22} />)
              : <b>пуста</b>}
          </span>
          <span className="row-inline-tight">
            <PieceMini src={getBuildingSpriteSrc('stronghold')} alt="Крепости" size={18} />
            <span>Крепости: <b>{h.strongholdsPlaced}/6</b></span>
            <PieceMini src={getTokenSpriteSrc('mob')} alt="Толпы" size={18} />
            <span>Толпы: <b>{h.mobsPlaced}/5</b></span>
          </span>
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
                      <SuitIcon suit={c.suit} size={13} />
                      <span>{SUIT_NAMES_RU[c.suit]}</span>
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="stat-chips">
          {(['figure', 'tablet', 'jewelry'] as const).map((rt) => (
            <span key={rt} className="row-inline-tight">
              <PieceMini src={getRelicSpriteSrc(rt, true)} alt={RELIC_NAMES_RU[rt]} size={20} />
              <span>
                {RELIC_NAMES_RU[rt]}: <b>{kp.recoveredBoard[rt].map((r) => (r ? r.value : '·')).join(' ')}</b>
              </span>
            </span>
          ))}
        </div>
      </div>
    );
  }

  return null;
}

export function FactionDashboard({
  state,
  faction,
}: {
  state: GameState;
  faction: FactionId;
}): ReactElement | null {
  if (faction === 'cats') return <CatsBoard state={state} />;
  if (faction === 'eyrie' || faction === 'alliance') {
    return <EyrieAndAllianceBoard state={state} faction={faction} />;
  }
  if (faction === 'vagabond' || faction === 'vagabond2') {
    return <VagabondBoard state={state} faction={faction} />;
  }
  return <ExpansionFactionBoard state={state} faction={faction} />;
}
