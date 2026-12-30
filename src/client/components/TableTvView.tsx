import { type CSSProperties, type ReactElement, useEffect, useState } from 'react';
import { FACTIONS, ITEM_NAMES_RU, MAP_META, PHASE_NAMES_RU, SUIT_NAMES_RU } from '../../shared/constants';
import { BattleDieFace, FactionCrest, ItemSprite, MeepleIcon, UiIcon } from '../icons';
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
      <main className="home-entry">
        <div className="rulebook-box entry-sheet wide">
          <div className="brand-lockup">
            <img
              src="/assets/ui/logo.png"
              alt="Root — Лесная война"
              width={230}
              height={95}
              className="root-logo-img"
              draggable={false}
            />
            <h1>Общий экран игрового стола</h1>
          </div>

          {serverInfo && serverInfo.activeRooms.length > 0 && (
            <div className="active-rooms-list">
              <strong>Открытые комнаты в сети Wi-Fi:</strong>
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
                    Открыть стол {code}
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
              placeholder="Код стола (4 знака)"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
              aria-label="Код стола"
            />
            <button type="submit" className="secondary-btn">
              Подключить
            </button>
          </form>

          {serverInfo && (
            <div className="qr-invite-card">
              <div className="qr-box" dangerouslySetInnerHTML={{ __html: serverInfo.qrSvg }} />
              <div className="qr-invite-info">
                <strong>Адрес для телефонов игроков:</strong>
                <code className="lan-url-pill">{serverInfo.urls[0]}</code>
                <a className="ghost-btn" href="/">
                  ‹ Перейти в экран игрока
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
      <header className="game-topbar tv-topbar">
        <div className="row-inline">
          <img
            src="/assets/ui/logo.png"
            alt="Root"
            width={92}
            height={38}
            className="topbar-logo"
            draggable={false}
          />
          <span className="room-code-pill">
            {MAP_META[state.board.mapId].nameRu} · Стол <strong>{state.roomCode}</strong>
          </span>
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
                  f ? ({ '--f-color': FACTIONS[f].color } as CSSProperties) : undefined
                }
              >
                {f && <FactionCrest faction={f} size={30} />}
                <div>
                  <strong>
                    {p.name} ·{' '}
                    {p.dominanceSuit
                      ? `Превосходство (${SUIT_NAMES_RU[p.dominanceSuit]})`
                      : p.coalitionWith
                        ? `Коалиция (${FACTIONS[p.coalitionWith].shortRu})`
                        : `${p.score} / 30 ПО`}
                  </strong>
                  <small className="row-inline-tight">
                    <span>{f ? FACTIONS[f].nameRu : 'Лобби'}</span>
                    <span>·</span>
                    <UiIcon name="cards" size={13} />
                    <span>{p.hand.length}</span>
                    {p.craftedItems.map((it, idx) => (
                      <ItemSprite key={`${it}_${idx}`} item={it} size={16} />
                    ))}
                  </small>
                </div>
              </div>
            );
          })}
        </div>

        <button type="button" className="ghost-btn" onClick={conn.leaveRoomLocal}>
          Сменить стол
        </button>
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
            <div className="rulebook-box victory-banner">
              <div className="row-inline">
                <UiIcon name="crown" size={24} />
                <h2>Победа в партии</h2>
              </div>
              <p>{state.victoryReasonRu}</p>
            </div>
          ) : (
            <div className={`phase-banner phase-${state.phase}`}>
              <div className="phase-title-group">
                <span className="phase-tag">{PHASE_NAMES_RU[state.phase]}</span>
                {state.activeFaction && <MeepleIcon faction={state.activeFaction} size={22} />}
                <strong>
                  {state.status === 'lobby'
                    ? 'Сбор игроков в лобби'
                    : state.activeFaction
                      ? `Ход ${state.turn} · ${FACTIONS[state.activeFaction].nameRu}`
                      : 'Продвинутая подготовка (ADSET)'}
                </strong>
              </div>
            </div>
          )}

          {state.battle && (
            <div className="rulebook-box battle-banner">
              <div className="row-inline">
                <UiIcon name="swords" size={18} />
                <strong>
                  Поляна №{state.battle.clearingId}:{' '}
                  {FACTIONS[state.battle.attacker].shortRu} против {FACTIONS[state.battle.defender].shortRu}
                </strong>
              </div>
              {state.battle.rolledDice ? (
                <div className="dice-showcase">
                  <BattleDieFace value={state.battle.rolledDice[0] as 0 | 1 | 2 | 3} />
                  <BattleDieFace value={state.battle.rolledDice[1] as 0 | 1 | 2 | 3} />
                </div>
              ) : (
                <small>Окно ответа защитника перед броском кубиков...</small>
              )}
            </div>
          )}

          {state.activeFaction && (
            <div
              className="rulebook-box inspected-faction-panel"
              style={{ '--f-color': FACTIONS[state.activeFaction].color } as CSSProperties}
            >
              <div className="rule-card-head">
                <strong>Планшет: {FACTIONS[state.activeFaction].nameRu}</strong>
              </div>
              <FactionDashboard state={state} faction={state.activeFaction} />
            </div>
          )}

          <div className="rulebook-box">
            <div className="rule-card-head">
              <strong>Запас ремесла на поле</strong>
            </div>
            <div className="stat-chips">
              {(Object.keys(state.itemSupply) as Array<keyof typeof state.itemSupply>).map((it) => (
                <span key={it} className="row-inline-tight">
                  <ItemSprite item={it} size={20} />
                  <span>{ITEM_NAMES_RU[it]}: <b>{state.itemSupply[it]}</b></span>
                </span>
              ))}
            </div>
          </div>

          <div className="rulebook-box tv-log">
            <div className="rule-card-head">
              <strong>Хроника леса</strong>
            </div>
            <div className="log-entries">
              {state.log.slice(0, 10).map((entry) => (
                <p key={entry.id}>
                  <small>Х{entry.turn}</small> {entry.textRu}
                </p>
              ))}
            </div>
          </div>

          {conn.lanInfo?.qrSvgByRoom && (
            <div className="rulebook-box tv-qr-footer">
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
