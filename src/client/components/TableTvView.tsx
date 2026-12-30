import { type ReactElement, useEffect, useState } from 'react';
import { FACTIONS, ITEM_NAMES_RU, MAP_META, PHASE_NAMES_RU, SUIT_NAMES_RU } from '../../shared/constants';
import { FactionCrest, ItemGlyph } from '../icons';
import { useRoomConnection } from '../useRoomConnection';
import { FactionDashboard } from './FactionDashboard';
import { WoodlandMap } from './WoodlandMap';

interface LanInfoApi {
  port: number;
  urls: string[];
  qrSvg: string;
  activeRooms: string[];
}

export function TableTvView(): ReactElement {
  const conn = useRoomConnection(true);
  const [serverInfo, setServerInfo] = useState<LanInfoApi | null>(null);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/lan-info');
        if (res.ok) {
          const data = (await res.json()) as LanInfoApi;
          setServerInfo(data);
        }
      } catch (err) {
        console.warn('Could not load LAN info:', err);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
  }, []);

  if (!conn.gameState) {
    return (
      <main className="tv-Picker">
        <div className="hero-card wide">
          <div className="hero-badge">БОЛЬШОЙ ЭКРАН СТОЛА · ПК / ТЕЛЕВИЗОР</div>
          <h1>Root — Экран игрового стола</h1>
          <p>
            Выведи этот экран на монитор или телевизор в комнате: здесь отображаются большая карта леса, кубики сражений, трек очков 0–30 ПО и QR-код входа без засветки чужих карт в руке.
          </p>

          {serverInfo && serverInfo.activeRooms.length > 0 && (
            <div className="active-rooms-list">
              <strong>Активные комнаты в локальной сети:</strong>
              <div className="row-inline">
                {serverInfo.activeRooms.map((code) => (
                  <button
                    key={code}
                    type="button"
                    className="primary-cta"
                    onClick={() =>
                      conn.send({
                        type: 'JOIN_ROOM',
                        roomCode: code,
                        playerName: 'Экран стола',
                        playerToken: conn.playerToken,
                        asTableTv: true,
                      })
                    }
                  >
                    Подключить экран к комнате {code}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            className="join-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualCode.trim()) return;
              conn.send({
                type: 'JOIN_ROOM',
                roomCode: manualCode.trim().toUpperCase(),
                playerName: 'Экран стола',
                playerToken: conn.playerToken,
                asTableTv: true,
              });
            }}
          >
            <input
              type="text"
              maxLength={6}
              placeholder="Код комнаты (4 знака)"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
            />
            <button type="submit" className="secondary-btn">
              Открыть стол
            </button>
          </form>

          {serverInfo && (
            <div className="qr-invite-card">
              <div className="qr-box" dangerouslySetInnerHTML={{ __html: serverInfo.qrSvg }} />
              <div className="qr-invite-info">
                <strong>Адрес входа для телефонов по Wi-Fi:</strong>
                <code className="lan-url-pill">{serverInfo.urls[0]}</code>
                <a className="ghost-btn" href="/">
                  ← Перейти в режим игрока
                </a>
              </div>
            </div>
          )}
        </div>
      </main>
    );
  }

  const state = conn.gameState;

  return (
    <div className="tv-shell">
      {/* Top 0..30 VP Race Track */}
      <header className="tv-header">
        <div className="tv-header-top">
          <div className="tv-brand">
            <strong>ROOT · {MAP_META[state.board.mapId].nameRu.toUpperCase()}</strong>
            <span className="room-code-pill">КОМНАТА {state.roomCode}</span>
          </div>

          <div className="tv-race-track">
            {state.players.map((p) => {
              const f = p.faction;
              const active = f !== null && state.activeFaction === f;
              return (
                <div
                  key={p.playerId}
                  className={active ? 'tv-player-pill active' : 'tv-player-pill'}
                  style={
                    f ? ({ '--f-color': FACTIONS[f].color } as React.CSSProperties) : undefined
                  }
                >
                  {f && <FactionCrest faction={f} size={32} />}
                  <div>
                    <strong>
                      {p.name} ·{' '}
                      {p.dominanceSuit
                        ? `Превосходство (${SUIT_NAMES_RU[p.dominanceSuit]})`
                        : p.coalitionWith
                          ? `Коалиция (${FACTIONS[p.coalitionWith].shortRu})`
                          : `${p.score} / 30 ПО`}
                    </strong>
                    <small>
                      {f ? FACTIONS[f].nameRu : 'Выбор фракции'} · 🃏{p.hand.length}{' '}
                      {p.craftedItems.map((it) => ItemGlyph({ item: it })).join('')}
                    </small>
                  </div>
                </div>
              );
            })}
          </div>

          <button type="button" className="ghost-btn" onClick={conn.leaveRoomLocal}>
            Сменить комнату
          </button>
        </div>

        <div className="tv-vp-ruler" aria-label="Шкала победных очков от 0 до 30">
          <div className="tv-vp-ticks">
            {[0, 5, 10, 15, 20, 25, 30].map((tick) => (
              <span key={tick} className={tick === 30 ? 'tv-tick win' : 'tv-tick'}>
                {tick === 30 ? '🏆 30' : tick}
              </span>
            ))}
          </div>
          <div className="tv-vp-rail">
            {state.players.map((p, idx) => {
              const f = p.faction;
              if (!f || p.dominanceSuit || p.coalitionWith) return null;
              const pct = Math.min(100, Math.max(0, (p.score / 30) * 100));
              return (
                <span
                  key={p.playerId}
                  className="tv-vp-marker"
                  style={{
                    insetInlineStart: `${pct}%`,
                    backgroundColor: FACTIONS[f].color,
                    zIndex: 5 + idx,
                  }}
                  title={`${FACTIONS[f].nameRu}: ${p.score} ПО`}
                >
                  {FACTIONS[f].shortRu[0]} · {p.score}
                </span>
              );
            })}
          </div>
        </div>
      </header>

      <div className="tv-grid">
        <div className="tv-map-stage">
          <WoodlandMap
            state={state}
            actions={[]}
            selectedClearingId={null}
            onSelectClearing={() => {}}
            showPhysicalArrows={state.options.tableMode === 'physical_board'}
          />
        </div>

        <aside className="tv-sidebar">
          {state.status === 'finished' ? (
            <div className="victory-banner">
              <h2>🏆 ПОБЕДА!</h2>
              <p>{state.victoryReasonRu}</p>
            </div>
          ) : (
            <div className={`phase-banner phase-${state.phase}`}>
              <div>
                <span className="phase-tag">{PHASE_NAMES_RU[state.phase]}</span>
                <strong>
                  {state.status === 'lobby'
                    ? 'Сбор игроков в лобби...'
                    : state.activeFaction
                      ? `Ход ${state.turn} · ${FACTIONS[state.activeFaction].nameRu}`
                      : 'Продвинутая подготовка (ADSET)'}
                </strong>
              </div>
            </div>
          )}

          {state.battle && (
            <div className="battle-banner">
              <strong>
                ⚔ Сражение на поляне №{state.battle.clearingId}:{' '}
                {FACTIONS[state.battle.attacker].shortRu} против {FACTIONS[state.battle.defender].shortRu}
              </strong>
              {state.battle.rolledDice ? (
                <div className="dice-showcase">
                  <span className="wood-die">{state.battle.rolledDice[0]}</span>
                  <span className="wood-die">{state.battle.rolledDice[1]}</span>
                </div>
              ) : (
                <small>Ожидание ответа защитника перед броском кубов...</small>
              )}
            </div>
          )}

          {state.activeFaction && (
            <div className="lobby-card">
              <h3>Активный планшет: {FACTIONS[state.activeFaction].nameRu}</h3>
              <FactionDashboard state={state} faction={state.activeFaction} />
            </div>
          )}

          {/* Shared Item Supply */}
          <div className="lobby-card">
            <h3>Запас предметов для ремесла</h3>
            <div className="stat-chips">
              {(Object.keys(state.itemSupply) as Array<keyof typeof state.itemSupply>).map((it) => (
                <span key={it}>
                  {ItemGlyph({ item: it })} {ITEM_NAMES_RU[it]}: <b>{state.itemSupply[it]}</b>
                </span>
              ))}
            </div>
          </div>

          {/* Live Chronicle */}
          <div className="lobby-card tv-log">
            <h3>Хроника леса</h3>
            <div className="log-entries">
              {state.log.slice(0, 10).map((entry) => (
                <p key={entry.id}>
                  <small>Х{entry.turn}</small> {entry.textRu}
                </p>
              ))}
            </div>
          </div>

          {/* QR Join Widget */}
          {conn.lanInfo?.qrSvgByRoom && (
            <div className="tv-qr-footer">
              <div className="qr-mini" dangerouslySetInnerHTML={{ __html: conn.lanInfo.qrSvgByRoom }} />
              <div>
                <strong>Вход с телефона (Wi-Fi)</strong>
                <small className="block-sub">{conn.lanInfo.lanUrls[0]}</small>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
