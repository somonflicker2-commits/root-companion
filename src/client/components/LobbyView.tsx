import { type CSSProperties, type ReactElement, useState } from 'react';
import {
  FACTIONS,
  FACTION_ORDER,
  MAP_META,
  RECOMMENDED_REACH_BY_PLAYERS,
} from '../../shared/constants';
import type { ClientMessage, LanServerInfo } from '../../shared/protocol';
import type { DeckType, GameState, MapId, SetupMode, TableMode } from '../../shared/types';
import { playWoodenTap } from '../audio';
import { FactionCrest, MeepleIcon, UiIcon } from '../icons';
import { getStoredNickname, saveStoredNickname } from '../useRoomConnection';

export function HomeEntryView({
  connected,
  initialRoomCode,
  playerToken,
  errorRu,
  onSend,
  onOpenRules,
  onOpenReplays,
}: {
  connected: boolean;
  initialRoomCode: string | null;
  playerToken: string;
  errorRu: string | null;
  onSend: (msg: ClientMessage) => void;
  onOpenRules: () => void;
  onOpenReplays: () => void;
}): ReactElement {
  const [name, setName] = useState<string>(getStoredNickname);
  const [joinCode, setJoinCode] = useState<string>(initialRoomCode ?? '');

  const handleNameChange = (val: string) => {
    setName(val);
    saveStoredNickname(val);
  };

  return (
    <main className="home-entry">
      <div className="rulebook-box entry-sheet">
        <div className="brand-lockup">
          <img
            src="/assets/ui/logo.svg"
            alt="Root — Лесная война"
            width={248}
            height={102}
            className="root-logo-img"
            draggable={false}
          />
          <h1 className="sr-heading">Лесная война — игровой стол по локальной сети</h1>
        </div>

        <label className="field-label">
          <span>Имя игрока за столом</span>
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
            Создать комнату по Wi-Fi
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
              placeholder="Код стола (4 знака)"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              aria-label="Код комнаты"
            />
            <button type="submit" className="secondary-btn" disabled={!connected || !joinCode.trim()}>
              Войти
            </button>
          </form>
        </div>

        <div className="home-footer-links">
          <button type="button" className="ghost-btn" onClick={onOpenRules}>
            <UiIcon name="book" size={16} />
            <span>Законы леса</span>
          </button>
          <button type="button" className="ghost-btn" onClick={onOpenReplays}>
            <UiIcon name="film" size={16} />
            <span>Реплеи партий</span>
          </button>
          <a className="ghost-btn" href="/table">
            <UiIcon name="tv" size={16} />
            <span>Экран ТВ</span>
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
  onOpenReplays,
}: {
  state: GameState;
  yourPlayerId: string;
  lanInfo: LanServerInfo | null;
  errorRu: string | null;
  onSend: (msg: ClientMessage) => void;
  onLeave: () => void;
  onOpenRules: () => void;
  onOpenReplays: () => void;
}): ReactElement {
  const me = state.players.find((p) => p.playerId === yourPlayerId);
  const isHost = Boolean(me?.isHost);

  const totalReach = state.players.reduce(
    (sum, p) => sum + (p.faction ? FACTIONS[p.faction].reach : 0),
    0,
  );
  const recommendedReach = RECOMMENDED_REACH_BY_PLAYERS[state.players.length] ?? 17;
  const primaryLanUrl = lanInfo?.lanUrls[0] ?? window.location.href;

  const setOption = (patch: Partial<{ tableMode: TableMode; mapId: MapId; setupMode: SetupMode; deckType: DeckType }>) => {
    if (!isHost) return;
    playWoodenTap();
    onSend({ type: 'UPDATE_LOBBY_OPTIONS', options: patch });
  };

  return (
    <main className="lobby-shell">
      <header className="game-topbar">
        <div className="row-inline">
          <button type="button" className="ghost-btn" onClick={onLeave}>
            ‹ Выйти
          </button>
          <img
            src="/assets/ui/logo.svg"
            alt="Root"
            width={82}
            height={34}
            className="topbar-logo"
            draggable={false}
          />
          <span className="room-code-pill">
            Стол <strong>{state.roomCode}</strong>
          </span>
        </div>

        <div className="row-inline">
          <button type="button" className="ghost-btn" onClick={onOpenReplays}>
            <UiIcon name="film" size={16} />
            <span>Реплеи</span>
          </button>
          <a
            className="ghost-btn"
            href={`/table?room=${state.roomCode}`}
            target="_blank"
            rel="noreferrer"
          >
            <UiIcon name="tv" size={16} />
            <span>Экран ТВ</span>
          </a>
          <button type="button" className="ghost-btn" onClick={onOpenRules}>
            <UiIcon name="book" size={16} />
            <span>Законы леса</span>
          </button>
        </div>
      </header>

      {errorRu && <div className="error-alert">{errorRu}</div>}

      {/* Top Row: Wi-Fi QR Invite + Connected Seats */}
      <div className="lobby-upper-grid">
        <section className="rulebook-box qr-invite-card">
          {lanInfo?.qrSvgByRoom && (
            <div
              className="qr-box"
              dangerouslySetInnerHTML={{ __html: lanInfo.qrSvgByRoom }}
            />
          )}
          <div className="qr-invite-info">
            <h2>Вход с телефонов по Wi-Fi</h2>
            <p>Наведите камеру телефона на QR-код или откройте адрес в браузере:</p>
            <code className="lan-url-pill">{primaryLanUrl}</code>
          </div>
        </section>

        <section className="rulebook-box">
          <div className="rule-card-head">
            <h2>Игроки за столом ({state.players.length}/6)</h2>
            {state.options.setupMode === 'standard' && (
              <span className={totalReach >= recommendedReach ? 'law-pill ok' : 'law-pill'}>
                Охват: {totalReach} / рек. {recommendedReach}+
              </span>
            )}
          </div>
          <div className="seats-grid">
            {state.players.map((seat) => (
              <div
                key={seat.playerId}
                className={seat.playerId === yourPlayerId ? 'seat-card mine' : 'seat-card'}
                style={
                  seat.faction
                    ? ({ '--f-color': FACTIONS[seat.faction].color } as CSSProperties)
                    : undefined
                }
              >
                <div className="row-inline">
                  {seat.faction ? (
                    <FactionCrest faction={seat.faction} size={34} />
                  ) : (
                    <span className="seat-avatar">{seat.name[0]?.toUpperCase() ?? '?'}</span>
                  )}
                  <div>
                    <div className="row-inline">
                      <strong>{seat.name}</strong>
                      {seat.isHost && <span className="role-mini-tag">Хост</span>}
                      {!seat.connected && <span className="offline-mini-tag">Офлайн</span>}
                    </div>
                    <small className="block-sub">
                      {state.options.setupMode === 'adset'
                        ? 'Драфт ADSET после старта'
                        : seat.faction
                          ? FACTIONS[seat.faction].nameRu
                          : 'Выбирает фракцию'}
                    </small>
                  </div>
                </div>
                {isHost && !seat.isHost && (
                  <button
                    type="button"
                    className="icon-btn"
                    title="Освободить место"
                    onClick={() => onSend({ type: 'KICK_PLAYER', seatIndex: seat.seatIndex })}
                  >
                    <UiIcon name="close" size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Match Configuration & 1:1 Board Selection */}
      <section className="rulebook-box">
        <div className="rule-card-head">
          <h2>Поле и регламент партии</h2>
          {!isHost && <span className="law-pill">Настраивает хост</span>}
        </div>

        <div className="map-picker-grid">
          {(Object.keys(MAP_META) as MapId[]).map((mId) => {
            const active = state.options.mapId === mId;
            return (
              <button
                key={mId}
                type="button"
                disabled={!isHost}
                className={active ? 'map-thumb-card selected' : 'map-thumb-card'}
                onClick={() => setOption({ mapId: mId })}
              >
                <img
                  src={`/assets/maps/thumb_${mId}.webp`}
                  alt={MAP_META[mId].nameRu}
                  width={260}
                  height={238}
                  className="map-thumb-img"
                />
                <div className="map-thumb-meta">
                  <strong>{MAP_META[mId].nameRu}</strong>
                  <small>{MAP_META[mId].descRu}</small>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lobby-toggles-grid">
          <div className="setting-group">
            <span className="setting-title">Формат игрового поля</span>
            <div className="segmented-tabs">
              <button
                type="button"
                disabled={!isHost}
                className={state.options.tableMode === 'digital' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setOption({ tableMode: 'digital' })}
              >
                Цифровое поле
              </button>
              <button
                type="button"
                disabled={!isHost}
                className={state.options.tableMode === 'physical_board' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setOption({ tableMode: 'physical_board' })}
              >
                Реальная карта на столе
              </button>
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-title">Подготовка (§ 5.1 / § 16.1)</span>
            <div className="segmented-tabs">
              <button
                type="button"
                disabled={!isHost}
                className={state.options.setupMode === 'standard' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setOption({ setupMode: 'standard' })}
              >
                Обычная
              </button>
              <button
                type="button"
                disabled={!isHost}
                className={state.options.setupMode === 'adset' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setOption({ setupMode: 'adset' })}
              >
                Продвинутая ADSET
              </button>
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-title">Колода карт (раздаётся в телефонах)</span>
            <div className="deck-choice-row">
              {(['exiles', 'standard'] as const).map((dt) => (
                <button
                  key={dt}
                  type="button"
                  disabled={!isHost}
                  className={state.options.deckType === dt ? 'deck-choice-card active' : 'deck-choice-card'}
                  onClick={() => setOption({ deckType: dt })}
                >
                  <img
                    src={
                      dt === 'exiles'
                        ? '/assets/ui/card-back-exiles.svg'
                        : '/assets/ui/card-back-standard.svg'
                    }
                    alt=""
                    width={36}
                    height={50}
                    className="deck-back-thumb"
                  />
                  <div>
                    <strong>
                      {dt === 'exiles' ? 'Изгнанники и партизаны' : 'Стандартная базовая'}
                    </strong>
                    <small className="block-sub">
                      {dt === 'exiles' ? '54 карты · турнирный баланс' : '54 карты · с Милостями'}
                    </small>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Official Law-of-Root Faction Picker */}
      {state.options.setupMode === 'standard' && (
        <section className="rulebook-box">
          <div className="rule-card-head">
            <h2>Фракции Лесной войны</h2>
            <span className="law-pill">Выберите планшет</span>
          </div>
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
                  style={{ '--f-color': meta.color } as CSSProperties}
                  onClick={() => {
                    playWoodenTap();
                    onSend({ type: 'SELECT_LOBBY_FACTION', faction: fId });
                  }}
                >
                  <div className="faction-pick-head">
                    <div className="row-inline">
                      <FactionCrest faction={fId} size={42} />
                      <div>
                        <strong>{meta.nameRu}</strong>
                        <small className="faction-meta-line">
                          {meta.isMilitant && (
                            <img
                              src="/assets/ui/militant.svg"
                              alt="Боевая"
                              width={12}
                              height={12}
                              className="militant-sword-svg"
                            />
                          )}
                          <span>{meta.isMilitant ? 'Боевая' : 'Повстанческая'}</span>
                          <span>· Охват {meta.reach}</span>
                        </small>
                      </div>
                    </div>
                    <MeepleIcon faction={fId} size={26} />
                  </div>
                  <p>{meta.summaryRu}</p>
                  {owner && (
                    <span className="faction-owner-tag">
                      {isMine ? `Ваш выбор (${owner.name})` : `Занято: ${owner.name}`}
                    </span>
                  )}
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
          <UiIcon name="swords" size={18} />
          <span>
            {state.players.length < 2
              ? 'Ожидание минимум второго игрока за столом'
              : 'Начать партию'}
          </span>
        </button>
      ) : (
        <div className="waiting-box">Ожидаем, пока хост начнёт партию...</div>
      )}
    </main>
  );
}
