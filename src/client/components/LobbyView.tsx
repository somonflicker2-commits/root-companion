import { type ReactElement, useState } from 'react';
import {
  FACTIONS,
  FACTION_ORDER,
  MAP_META,
  RECOMMENDED_REACH_BY_PLAYERS,
} from '../../shared/constants';
import type { ClientMessage, LanServerInfo } from '../../shared/protocol';
import type { DeckType, GameState, MapId, SetupMode, TableMode } from '../../shared/types';
import { playWoodenTap } from '../audio';
import { FactionCrest } from '../icons';
import { getStoredNickname, saveStoredNickname } from '../useRoomConnection';

export function HomeEntryView({
  connected,
  initialRoomCode,
  playerToken,
  errorRu,
  onSend,
  onOpenRules,
}: {
  connected: boolean;
  initialRoomCode: string | null;
  playerToken: string;
  errorRu: string | null;
  onSend: (msg: ClientMessage) => void;
  onOpenRules: () => void;
}): ReactElement {
  const [name, setName] = useState<string>(getStoredNickname);
  const [joinCode, setJoinCode] = useState<string>(initialRoomCode ?? '');

  const handleNameChange = (val: string) => {
    setName(val);
    saveStoredNickname(val);
  };

  return (
    <main className="home-entry">
      <div className="hero-card">
        <div className="hero-badge">ЛЕСНАЯ ВОЙНА · LAN WI-FI &amp; НАСТОЛЬНЫЙ СИНХРОН</div>
        <h1>Root Companion</h1>
        <p>
          Полноценная сетевая игра в одной комнате со всеми 10 фракциями, цифровыми картами и режимом живой синхронизации физической карты на столе.
        </p>

        <label className="field-label">
          Твоё имя за столом
          <input
            type="text"
            maxLength={24}
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Например, Саша"
          />
        </label>

        {errorRu && <div className="error-alert">{errorRu}</div>}

        <div className="entry-actions">
          <button
            type="button"
            className="primary-cta"
            disabled={!connected}
            onClick={() => {
              playWoodenTap();
              onSend({
                type: 'CREATE_ROOM',
                playerName: name.trim() || 'Хост',
                playerToken,
              });
            }}
          >
            + Создать комнату в локальной сети
          </button>

          <form
            className="join-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!joinCode.trim()) return;
              playWoodenTap();
              onSend({
                type: 'JOIN_ROOM',
                roomCode: joinCode.trim().toUpperCase(),
                playerName: name.trim() || 'Игрок',
                playerToken,
              });
            }}
          >
            <input
              type="text"
              maxLength={6}
              placeholder="КОД (4 знака)"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              aria-label="Код комнаты"
            />
            <button type="submit" className="secondary-btn" disabled={!connected || !joinCode.trim()}>
              Войти в комнату
            </button>
          </form>
        </div>

        <div className="home-footer-links">
          <button type="button" className="ghost-btn" onClick={onOpenRules}>
            📖 Законы леса и фракции
          </button>
          <a className="ghost-btn" href="/table">
            🖥 Экран стола (ПК / ТВ)
          </a>
        </div>
      </div>
    </main>
  );
}

export function RoomLobbyView({
  state,
  yourPlayerId,
  lanInfo,
  errorRu,
  onSend,
  onLeave,
  onOpenRules,
}: {
  state: GameState;
  yourPlayerId: string;
  lanInfo: LanServerInfo | null;
  errorRu: string | null;
  onSend: (msg: ClientMessage) => void;
  onLeave: () => void;
  onOpenRules: () => void;
}): ReactElement {
  const me = state.players.find((p) => p.playerId === yourPlayerId);
  const isHost = Boolean(me?.isHost);

  const totalReach = state.players.reduce(
    (sum, p) => sum + (p.faction ? FACTIONS[p.faction].reach : 0),
    0,
  );
  const recommendedReach = RECOMMENDED_REACH_BY_PLAYERS[state.players.length] ?? 17;
  const primaryLanUrl = lanInfo?.lanUrls[0] ?? window.location.href;

  return (
    <main className="lobby-shell">
      <div className="lobby-top-bar">
        <button type="button" className="ghost-btn" onClick={onLeave}>
          ‹ Выйти
        </button>
        <div className="room-code-pill">
          Комната: <strong>{state.roomCode}</strong>
        </div>
        <button type="button" className="ghost-btn" onClick={onOpenRules}>
          📖 Правила
        </button>
      </div>

      {errorRu && <div className="error-alert">{errorRu}</div>}

      {/* QR & LAN Invite Card */}
      <section className="qr-invite-card">
        {lanInfo?.qrSvgByRoom && (
          <div
            className="qr-box"
            dangerouslySetInnerHTML={{ __html: lanInfo.qrSvgByRoom }}
          />
        )}
        <div className="qr-invite-info">
          <h2>Подключение по домашнему Wi-Fi</h2>
          <p>
            Друзья с iPhone и Android сканируют QR-код камерой или открывают адрес:
          </p>
          <code className="lan-url-pill">{primaryLanUrl}</code>
          <div className="row-inline">
            <a
              className="ghost-btn"
              href={`/table?room=${state.roomCode}`}
              target="_blank"
              rel="noreferrer"
            >
              🖥 Открыть «Большой экран стола» на ПК/ТВ ↗
            </a>
          </div>
        </div>
      </section>

      {/* Connected Seats */}
      <section className="lobby-card">
        <div className="rule-card-head">
          <h2>Игроки за столом ({state.players.length}/6)</h2>
          {state.options.setupMode === 'standard' && (
            <span className={totalReach >= recommendedReach ? 'reach-pill ok' : 'reach-pill low'}>
              Охват баланса: {totalReach} / реком. {recommendedReach}+
            </span>
          )}
        </div>
        <div className="seats-grid">
          {state.players.map((seat) => (
            <div
              key={seat.playerId}
              className={seat.playerId === yourPlayerId ? 'seat-card mine' : 'seat-card'}
            >
              <div className="row-inline">
                {seat.faction ? (
                  <FactionCrest faction={seat.faction} size={30} />
                ) : (
                  <span className="seat-avatar">{seat.name[0]?.toUpperCase() ?? '?'}</span>
                )}
                <div>
                  <strong>
                    {seat.name} {seat.isHost ? '👑' : ''}
                  </strong>
                  <small className="block-sub">
                    <i className={seat.connected ? 'dot online' : 'dot offline'} />
                    {state.options.setupMode === 'adset'
                      ? 'Драфт ADSET на старте'
                      : seat.faction
                        ? FACTIONS[seat.faction].nameRu
                        : 'Выбирает фракцию...'}
                  </small>
                </div>
              </div>
              {isHost && !seat.isHost && (
                <button
                  type="button"
                  className="icon-btn"
                  title="Убрать место"
                  onClick={() => onSend({ type: 'KICK_PLAYER', seatIndex: seat.seatIndex })}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Match Settings */}
      <section className="lobby-card">
        <h2>Режим и параметры партии</h2>
        <div className="settings-grid">
          <label>
            Формат стола
            <select
              disabled={!isHost}
              value={state.options.tableMode}
              onChange={(e) =>
                onSend({
                  type: 'UPDATE_LOBBY_OPTIONS',
                  options: { tableMode: e.target.value as TableMode },
                })
              }
            >
              <option value="digital">📱 Полностью цифровая партия по Wi-Fi</option>
              <option value="physical_board">🗺 Реальная физическая карта на столе + синхронизация</option>
            </select>
          </label>

          <label>
            Карта леса
            <select
              disabled={!isHost}
              value={state.options.mapId}
              onChange={(e) =>
                onSend({
                  type: 'UPDATE_LOBBY_OPTIONS',
                  options: { mapId: e.target.value as MapId },
                })
              }
            >
              {(Object.keys(MAP_META) as MapId[]).map((mId) => (
                <option key={mId} value={mId}>
                  {MAP_META[mId].nameRu} — {MAP_META[mId].descRu.slice(0, 42)}...
                </option>
              ))}
            </select>
          </label>

          <label>
            Подготовка партии
            <select
              disabled={!isHost}
              value={state.options.setupMode}
              onChange={(e) =>
                onSend({
                  type: 'UPDATE_LOBBY_OPTIONS',
                  options: { setupMode: e.target.value as SetupMode },
                })
              }
            >
              <option value="standard">Обычная (выбор фракций сейчас, по 3 карты)</option>
              <option value="adset">Продвинутая ADSET (5 карт → драфт пула N+1)</option>
            </select>
          </label>

          <label>
            Колода карт (в телефонах)
            <select
              disabled={!isHost}
              value={state.options.deckType}
              onChange={(e) =>
                onSend({
                  type: 'UPDATE_LOBBY_OPTIONS',
                  options: { deckType: e.target.value as DeckType },
                })
              }
            >
              <option value="exiles">Изгнанники и партизаны (сбалансированная)</option>
              <option value="standard">Стандартная базовая колода (с Милостями)</option>
            </select>
          </label>
        </div>
      </section>

      {/* Faction Picker for Standard Setup */}
      {state.options.setupMode === 'standard' && (
        <section className="lobby-card">
          <h2>Выбор твоей фракции</h2>
          <div className="faction-picker-grid">
            {FACTION_ORDER.map((fId) => {
              const meta = FACTIONS[fId];
              const owner = state.players.find((p) => p.faction === fId);
              const isMine = owner?.playerId === yourPlayerId;
              const takenByOther = Boolean(owner && !isMine);

              return (
                <button
                  key={fId}
                  type="button"
                  disabled={takenByOther}
                  className={isMine ? 'faction-pick-card selected' : 'faction-pick-card'}
                  style={{ '--f-color': meta.color } as React.CSSProperties}
                  onClick={() => {
                    playWoodenTap();
                    onSend({ type: 'SELECT_LOBBY_FACTION', faction: fId });
                  }}
                >
                  <div className="row-inline">
                    <FactionCrest faction={fId} size={34} />
                    <div>
                      <strong>{meta.nameRu}</strong>
                      <small className="block-sub">
                        Охват {meta.reach} · {meta.isMilitant ? 'Боевая ⚔' : 'Повстанческая'}
                        {owner ? ` · ${owner.name}` : ''}
                      </small>
                    </div>
                  </div>
                  <p>{meta.summaryRu}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {isHost ? (
        <button
          type="button"
          className="primary-cta launch-btn"
          disabled={state.players.length < 2}
          onClick={() => {
            playWoodenTap();
            onSend({ type: 'START_MATCH' });
          }}
        >
          {state.players.length < 2
            ? 'Ждём подключения минимум 2-го игрока...'
            : '⚔ Начать лесную войну'}
        </button>
      ) : (
        <div className="waiting-box">
          Ждём, пока хост запустит партию...
        </div>
      )}
    </main>
  );
}
