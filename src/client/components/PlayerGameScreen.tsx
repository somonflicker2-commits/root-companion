import { type CSSProperties, type ReactElement, useEffect, useState } from 'react';
import { FACTIONS, MAP_META, PHASE_NAMES_RU, SUIT_NAMES_RU } from '../../shared/constants';
import type { HostBoardCorrectionPayload } from '../../shared/physical-sync';
import type { ClientMessage, UndoStatus } from '../../shared/protocol';
import type { ActionChoice, FactionId, GameCommand, GameState, VagabondRoleId } from '../../shared/types';
import { isSoundEnabled, setSoundEnabled } from '../audio';
import { FactionCrest, MeepleIcon, SuitIcon, UiIcon } from '../icons';
import { ActionCenter } from './ActionCenter';
import { FactionDashboard } from './FactionDashboard';
import { HandFan } from './HandFan';
import { PhysicalSyncModal } from './PhysicalSyncModal';
import { WoodlandMap } from './WoodlandMap';

function getRoleForFaction(state: GameState, faction: FactionId | null): VagabondRoleId | undefined {
  if (faction === 'vagabond' || faction === 'vagabond2') {
    return state.factions[faction]?.role;
  }
  return undefined;
}

export function PlayerGameScreen({
  state,
  yourPlayerId,
  actions,
  undo,
  errorRu,
  onSend,
  onOpenRules,
  onOpenReplays,
  onLeave,
}: {
  state: GameState;
  yourPlayerId: string;
  actions: ActionChoice[];
  undo: UndoStatus | null;
  errorRu: string | null;
  onSend: (msg: ClientMessage) => void;
  onOpenRules: (faction?: FactionId | null) => void;
  onOpenReplays: () => void;
  onLeave: () => void;
}): ReactElement {
  const mySeat = state.players.find((p) => p.playerId === yourPlayerId);
  const myFaction = mySeat?.faction ?? null;
  const isHost = Boolean(mySeat?.isHost);

  const [selectedClearingId, setSelectedClearingId] = useState<number | null>(null);
  const [viewedFaction, setViewedFaction] = useState<FactionId | null>(myFaction);
  const [physicalModalOpen, setPhysicalModalOpen] = useState(false);
  const [pendingFinishAction, setPendingFinishAction] = useState<ActionChoice | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(isSoundEnabled);

  useEffect(() => {
    if (myFaction && !viewedFaction) {
      setViewedFaction(myFaction);
    }
  }, [myFaction, viewedFaction]);

  useEffect(() => {
    if (
      state.options.tableMode === 'physical_board' &&
      state.turn === 1 &&
      !state.physicalSetupGuideDismissed &&
      isHost
    ) {
      setPhysicalModalOpen(true);
      onSend({ type: 'GAME_COMMAND', command: { type: 'DISMISS_PHYSICAL_SETUP_GUIDE' } });
    }
  }, [state.options.tableMode, state.turn, state.physicalSetupGuideDismissed, isHost, onSend]);

  const sendCommand = (command: GameCommand, labelRu?: string) => {
    onSend({ type: 'GAME_COMMAND', command, labelRu });
  };

  const uncheckedOpsCount = state.physicalOpsThisTurn.filter((o) => !o.checked).length;
  const isPhysicalMode = state.options.tableMode === 'physical_board';

  const handleInterceptEndTurn = (act: ActionChoice): boolean => {
    if (isPhysicalMode && uncheckedOpsCount > 0) {
      setPendingFinishAction(act);
      setPhysicalModalOpen(true);
      return true;
    }
    return false;
  };

  const activeBoardFaction = viewedFaction ?? state.activeFaction ?? myFaction;

  return (
    <div className="game-shell">
      {/* Single-Row 56px Sticky Topbar */}
      <header className="game-topbar">
        <div className="row-inline">
          <button type="button" className="icon-btn" onClick={onLeave} title="Выйти в лобби">
            ‹
          </button>
          <img
            src="/assets/ui/logo.svg"
            alt="Root"
            width={74}
            height={30}
            className="topbar-logo"
            draggable={false}
          />
          <div className="turn-headline">
            <strong>
              {state.status === 'setup'
                ? 'Подготовка ADSET'
                : `Раунд ${state.round} · Ход ${state.turn}`}
            </strong>
            <small>
              {MAP_META[state.board.mapId].nameRu} · Стол {state.roomCode}
            </small>
          </div>
        </div>

        <div className="row-inline">
          {isPhysicalMode && (
            <button
              type="button"
              className={uncheckedOpsCount > 0 ? 'phys-pill has-pending' : 'phys-pill'}
              onClick={() => {
                setPendingFinishAction(null);
                setPhysicalModalOpen(true);
              }}
            >
              <UiIcon name="board" size={16} />
              <span>Стол {uncheckedOpsCount > 0 ? `(${uncheckedOpsCount})` : ''}</span>
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            title={soundOn ? 'Выключить звук дерева и кубиков' : 'Включить звук'}
            aria-label={soundOn ? 'Выключить звук' : 'Включить звук'}
            onClick={() => {
              const next = !soundOn;
              setSoundEnabled(next);
              setSoundOn(next);
            }}
          >
            <UiIcon name={soundOn ? 'sound_on' : 'sound_off'} size={17} />
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => onOpenRules(myFaction)}
          >
            <UiIcon name="book" size={16} />
            <span>Законы</span>
          </button>
        </div>
      </header>

      {/* Faction Standings & Board Switcher Strip */}
      <aside className="standings-strip" aria-label="Счёт фракций">
        {state.players.map((p) => {
          const f = p.faction;
          const role = getRoleForFaction(state, f);
          const isTurn = f !== null && state.activeFaction === f;
          const isInspected = f !== null && activeBoardFaction === f;
          return (
            <button
              key={p.playerId}
              type="button"
              className={`standing-chip ${isTurn ? 'is-turn' : ''} ${isInspected ? 'is-inspected' : ''}`}
              style={
                f ? ({ '--f-color': FACTIONS[f].color } as CSSProperties) : undefined
              }
              onClick={() => {
                if (f) setViewedFaction(f);
              }}
            >
              {f ? (
                <FactionCrest faction={f} role={role} size={32} />
              ) : (
                <span className="seat-avatar">{p.name[0]}</span>
              )}
              <div className="standing-meta">
                <strong>
                  {p.dominanceSuit ? (
                    <span className="row-inline-tight">
                      <SuitIcon suit={p.dominanceSuit} size={14} />
                      <span>{SUIT_NAMES_RU[p.dominanceSuit]}</span>
                    </span>
                  ) : p.coalitionWith ? (
                    `Коалиция: ${FACTIONS[p.coalitionWith].shortRu}`
                  ) : (
                    `${p.score} / 30 ПО`
                  )}
                </strong>
                <small className="row-inline-tight">
                  <span>{f ? FACTIONS[f].shortRu : p.name}</span>
                  <span>·</span>
                  <UiIcon name="cards" size={13} />
                  <span>{p.hand.length}</span>
                  {!p.connected && <span className="offline-mini-tag">офлайн</span>}
                </small>
              </div>
            </button>
          );
        })}
      </aside>

      {/* Authentic Faction Board Phase Ribbon (Birdsong / Daylight / Evening) */}
      <div className={`phase-banner phase-${state.phase}`}>
        <div className="phase-title-group">
          <span className="phase-tag">{PHASE_NAMES_RU[state.phase]}</span>
          {state.activeFaction && (
            <MeepleIcon
              faction={state.activeFaction}
              role={getRoleForFaction(state, state.activeFaction)}
              size={22}
            />
          )}
          <strong>
            {state.activeFaction
              ? `${FACTIONS[state.activeFaction].nameRu}${state.activeFaction === myFaction ? ' — ваш ход' : ''}`
              : 'Подготовка партии'}
          </strong>
        </div>

        <div className="row-inline">
          {undo?.canSelfUndo && (
            <button
              type="button"
              className="undo-btn"
              onClick={() => onSend({ type: 'UNDO_ACTION' })}
            >
              <UiIcon name="undo" size={14} />
              <span>Отменить шаг</span>
            </button>
          )}
          {!undo?.canSelfUndo && undo?.canRequestHostUndo && (
            <button
              type="button"
              className="undo-btn"
              onClick={() => onSend({ type: 'UNDO_ACTION' })}
            >
              <UiIcon name="undo" size={14} />
              <span>Запросить откат</span>
            </button>
          )}
        </div>
      </div>

      {/* Host Undo Approval Bar */}
      {isHost && undo?.pendingRequestFromName && (
        <div className="host-undo-toast">
          <span>
            <b>{undo.pendingRequestFromName}</b> просит откатить действие после раскрытия случайности:
          </span>
          <div className="row-inline">
            <button
              type="button"
              className="primary-cta compact"
              onClick={() => onSend({ type: 'RESPOND_UNDO_REQUEST', approve: true })}
            >
              Разрешить
            </button>
            <button
              type="button"
              className="secondary-btn compact"
              onClick={() => onSend({ type: 'RESPOND_UNDO_REQUEST', approve: false })}
            >
              Отклонить
            </button>
          </div>
        </div>
      )}

      {errorRu && <div className="error-alert">{errorRu}</div>}

      {state.status === 'finished' && (
        <section className="rulebook-box victory-banner">
          <div className="rule-card-head">
            <div className="row-inline">
              <UiIcon name="crown" size={24} />
              <h2>Победа в Лесной войне</h2>
            </div>
            <button type="button" className="primary-cta compact" onClick={onOpenReplays}>
              <UiIcon name="film" size={15} />
              <span>Смотреть реплей партии</span>
            </button>
          </div>
          <p>{state.victoryReasonRu}</p>
        </section>
      )}

      {/* Main Tabletop Grid: 1:1 2D Board + Faction Board on Left, Actions + Hand Cards on Right */}
      <div className="play-grid">
        <div className="map-column">
          <WoodlandMap
            state={state}
            actions={actions}
            selectedClearingId={selectedClearingId}
            onSelectClearing={setSelectedClearingId}
            showPhysicalArrows={isPhysicalMode}
          />

          {activeBoardFaction && (
            <section
              className="rulebook-box inspected-faction-panel"
              style={{ '--f-color': FACTIONS[activeBoardFaction].color } as CSSProperties}
            >
              <div className="rule-card-head">
                <div className="row-inline">
                  <FactionCrest
                    faction={activeBoardFaction}
                    role={getRoleForFaction(state, activeBoardFaction)}
                    size={30}
                  />
                  <div>
                    <strong>
                      {FACTIONS[activeBoardFaction].nameRu}
                      {activeBoardFaction === myFaction ? ' (ваш планшет)' : ''}
                    </strong>
                  </div>
                </div>
                {myFaction && activeBoardFaction !== myFaction && (
                  <button
                    type="button"
                    className="ghost-toggle"
                    onClick={() => setViewedFaction(myFaction)}
                  >
                    К своему планшету
                  </button>
                )}
              </div>
              <FactionDashboard state={state} faction={activeBoardFaction} />
            </section>
          )}
        </div>

        <div className="controls-column">
          <ActionCenter
            state={state}
            actions={actions}
            selectedClearingId={selectedClearingId}
            onClearClearingFilter={() => setSelectedClearingId(null)}
            onExecute={sendCommand}
            onInterceptEndTurnForPhysical={handleInterceptEndTurn}
          />

          <HandFan
            state={state}
            mySeat={mySeat}
            actions={actions}
            onExecute={sendCommand}
          />

          <details className="rulebook-box log-drawer">
            <summary>Хроника партии ({state.log.length})</summary>
            <div className="log-entries">
              {state.log.slice(0, 35).map((entry) => (
                <p key={entry.id}>
                  <small>Х{entry.turn}</small> {entry.textRu}
                  {entry.lawRef ? <em> (§ {entry.lawRef})</em> : null}
                </p>
              ))}
            </div>
          </details>
        </div>
      </div>

      <PhysicalSyncModal
        open={physicalModalOpen}
        onClose={() => {
          setPhysicalModalOpen(false);
          setPendingFinishAction(null);
        }}
        state={state}
        isHost={isHost}
        pendingFinishAction={pendingFinishAction}
        onExecuteCommand={sendCommand}
        onHostCorrection={(correction: HostBoardCorrectionPayload) =>
          onSend({ type: 'HOST_CORRECTION', correction })
        }
      />
    </div>
  );
}
