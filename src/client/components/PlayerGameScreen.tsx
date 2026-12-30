import { type ReactElement, useEffect, useState } from 'react';
import { FACTIONS, MAP_META, PHASE_NAMES_RU, SUIT_NAMES_RU } from '../../shared/constants';
import type { HostBoardCorrectionPayload } from '../../shared/physical-sync';
import type { ClientMessage, UndoStatus } from '../../shared/protocol';
import type { ActionChoice, FactionId, GameCommand, GameState } from '../../shared/types';
import { isSoundEnabled, setSoundEnabled } from '../audio';
import { FactionCrest } from '../icons';
import { ActionCenter } from './ActionCenter';
import { FactionDashboard } from './FactionDashboard';
import { HandFan } from './HandFan';
import { PhysicalSyncModal } from './PhysicalSyncModal';
import { WoodlandMap } from './WoodlandMap';

export function PlayerGameScreen({
  state,
  yourPlayerId,
  actions,
  undo,
  errorRu,
  onSend,
  onOpenRules,
  onLeave,
  theme,
  onToggleTheme,
}: {
  state: GameState;
  yourPlayerId: string;
  actions: ActionChoice[];
  undo: UndoStatus | null;
  errorRu: string | null;
  onSend: (msg: ClientMessage) => void;
  onOpenRules: (faction?: FactionId | null) => void;
  onLeave: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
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

  // Show Physical Setup instructions automatically on Turn 1 in physical_board mode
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
      {/* Top Bar */}
      <header className="game-topbar">
        <div className="row-inline">
          <button type="button" className="icon-btn" onClick={onLeave} title="В меню">
            ‹
          </button>
          <div className="turn-headline">
            <strong>
              {state.status === 'setup'
                ? 'Драфт ADSET'
                : `Раунд ${state.round} · Ход ${state.turn}`}
            </strong>
            <small>
              {MAP_META[state.board.mapId].nameRu} · Код {state.roomCode}
            </small>
          </div>
        </div>

        <div className="row-inline">
          {isPhysicalMode && (
            <button
              type="button"
              className={uncheckedOpsCount > 0 ? 'phys-pill pulse' : 'phys-pill'}
              onClick={() => {
                setPendingFinishAction(null);
                setPhysicalModalOpen(true);
              }}
            >
              🗺 Стол {uncheckedOpsCount > 0 ? `(${uncheckedOpsCount})` : '✓'}
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            title={soundOn ? 'Выключить звук' : 'Включить звук'}
            onClick={() => {
              const next = !soundOn;
              setSoundEnabled(next);
              setSoundOn(next);
            }}
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Сменить тему"
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? '☀' : '🌙'}
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => onOpenRules(myFaction)}
          >
            📖 Правила
          </button>
        </div>
      </header>

      {/* Victory Point Standings Strip */}
      <aside className="standings-strip" aria-label="Счёт фракций">
        {state.players.map((p) => {
          const f = p.faction;
          const isTurn = f !== null && state.activeFaction === f;
          const isInspected = f !== null && activeBoardFaction === f;
          return (
            <button
              key={p.playerId}
              type="button"
              className={`standing-chip ${isTurn ? 'is-turn' : ''} ${isInspected ? 'is-inspected' : ''}`}
              style={
                f ? ({ '--f-color': FACTIONS[f].color } as React.CSSProperties) : undefined
              }
              onClick={() => {
                if (f) setViewedFaction(f);
              }}
            >
              {f ? <FactionCrest faction={f} size={26} /> : <span className="seat-avatar">{p.name[0]}</span>}
              <div className="standing-meta">
                <strong>
                  {p.dominanceSuit
                    ? `★ ${SUIT_NAMES_RU[p.dominanceSuit]}`
                    : p.coalitionWith
                      ? `🤝 ${FACTIONS[p.coalitionWith].shortRu}`
                      : `${p.score} ПО`}
                </strong>
                <small>
                  <i className={p.connected ? 'dot online' : 'dot offline'} />
                  {f ? FACTIONS[f].shortRu : p.name} · 🃏{p.hand.length}
                </small>
              </div>
            </button>
          );
        })}
      </aside>

      {/* Phase Strip & Smart Undo Bar */}
      <div className={`phase-banner phase-${state.phase}`}>
        <div className="phase-title-group">
          <span className="phase-tag">{PHASE_NAMES_RU[state.phase]}</span>
          <strong>
            {state.activeFaction
              ? `${FACTIONS[state.activeFaction].nameRu}${state.activeFaction === myFaction ? ' (Твой ход!)' : ''}`
              : 'Подготовка'}
          </strong>
        </div>

        <div className="row-inline">
          {undo?.canSelfUndo && (
            <button
              type="button"
              className="undo-btn"
              onClick={() => onSend({ type: 'UNDO_ACTION' })}
            >
              ↶ Отменить
            </button>
          )}
          {!undo?.canSelfUndo && undo?.canRequestHostUndo && (
            <button
              type="button"
              className="undo-btn"
              onClick={() => onSend({ type: 'UNDO_ACTION' })}
            >
              ↶ Запросить откат
            </button>
          )}
        </div>
      </div>

      {/* Host Undo Request Toast */}
      {isHost && undo?.pendingRequestFromName && (
        <div className="host-undo-toast">
          <span>
            <b>{undo.pendingRequestFromName}</b> просит откатить последний шаг (после броска/добора):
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

      {/* Victory Banner */}
      {state.status === 'finished' && (
        <section className="victory-banner">
          <h2>🏆 Победа в Лесной войне!</h2>
          <p>{state.victoryReasonRu}</p>
        </section>
      )}

      {/* Adaptive Main Grid: Map on Left / Top, Controls & Faction Board on Right / Bottom */}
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
            <section className="inspected-faction-panel">
              <div className="rule-card-head">
                <div className="row-inline">
                  <FactionCrest faction={activeBoardFaction} size={24} />
                  <strong>
                    Планшет: {FACTIONS[activeBoardFaction].nameRu}
                    {activeBoardFaction === myFaction ? ' (Вы)' : ''}
                  </strong>
                </div>
                {myFaction && activeBoardFaction !== myFaction && (
                  <button
                    type="button"
                    className="ghost-toggle"
                    onClick={() => setViewedFaction(myFaction)}
                  >
                    Вернуться к своему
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

          <details className="log-drawer">
            <summary>Журнал партии ({state.log.length})</summary>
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
