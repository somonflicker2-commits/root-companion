import { type ReactElement, useState } from 'react';
import { FACTIONS } from '../../shared/constants';
import {
  type HostBoardCorrectionPayload,
  buildPhysicalSetupGuide,
  buildPhysicalTableVerification,
} from '../../shared/physical-sync';
import type { ActionChoice, FactionId, GameCommand, GameState } from '../../shared/types';
import { playWoodenTap } from '../audio';
import { UiIcon } from '../icons';
import { ModalDialog } from './ModalDialog';
import { WoodlandMap } from './WoodlandMap';

export function PhysicalSyncModal({
  open,
  onClose,
  state,
  isHost,
  pendingFinishAction,
  onExecuteCommand,
  onHostCorrection,
}: {
  open: boolean;
  onClose: () => void;
  state: GameState;
  isHost: boolean;
  pendingFinishAction: ActionChoice | null;
  onExecuteCommand: (cmd: GameCommand, labelRu?: string) => void;
  onHostCorrection: (corr: HostBoardCorrectionPayload) => void;
}): ReactElement {
  const [tab, setTab] = useState<'delta' | 'verify' | 'setup' | 'fix'>('delta');
  const [fixClearing, setFixClearing] = useState<number>(1);
  const [fixFaction, setFixFaction] = useState<FactionId>(
    state.players[0]?.faction ?? 'cats',
  );

  const setupSteps = buildPhysicalSetupGuide(state);
  const verifyRows = buildPhysicalTableVerification(state);
  const ops = state.physicalOpsThisTurn;
  const uncheckedCount = ops.filter((o) => !o.checked).length;

  return (
    <ModalDialog
      open={open}
      title="Реальная карта на столе — сводка изменений"
      onClose={onClose}
      wide
    >
      <div className="segmented-tabs">
        <button
          type="button"
          className={tab === 'delta' ? 'seg-btn active' : 'seg-btn'}
          onClick={() => setTab('delta')}
        >
          Текущий ход ({uncheckedCount}/{ops.length})
        </button>
        <button
          type="button"
          className={tab === 'verify' ? 'seg-btn active' : 'seg-btn'}
          onClick={() => setTab('verify')}
        >
          Сверка 12 полян
        </button>
        <button
          type="button"
          className={tab === 'setup' ? 'seg-btn active' : 'seg-btn'}
          onClick={() => setTab('setup')}
        >
          Стартовая раскладка
        </button>
        {isHost && (
          <button
            type="button"
            className={tab === 'fix' ? 'seg-btn active' : 'seg-btn'}
            onClick={() => setTab('fix')}
          >
            Коррекция
          </button>
        )}
      </div>

      {tab === 'delta' && (
        <div className="phys-pane">
          <div className="phys-map-preview">
            <WoodlandMap
              state={state}
              actions={[]}
              selectedClearingId={null}
              onSelectClearing={() => {}}
              showPhysicalArrows
            />
          </div>
          <p className="hint-line">
            Алые стрелки на карте показывают, какие деревянные фигурки и жетоны нужно переставить на физическом поле:
          </p>

          {ops.length === 0 ? (
            <div className="empty-box">
              В этом ходу изменений на физическом поле ещё не было.
            </div>
          ) : (
            <div className="phys-checklist">
              {ops.map((op) => (
                <label
                  key={op.id}
                  className={op.checked ? 'phys-item checked' : 'phys-item'}
                >
                  <input
                    type="checkbox"
                    checked={op.checked}
                    onChange={() => {
                      playWoodenTap();
                      onExecuteCommand({ type: 'TOGGLE_PHYSICAL_OP_CHECK', pieceId: op.id });
                    }}
                  />
                  <div>
                    <strong>{op.titleRu}</strong>
                    <small>{op.detailRu}</small>
                  </div>
                </label>
              ))}
            </div>
          )}

          {pendingFinishAction && (
            <button
              type="button"
              className="primary-cta"
              onClick={() => {
                onExecuteCommand(pendingFinishAction.command, pendingFinishAction.label);
                onClose();
              }}
            >
              <UiIcon name="check" size={16} />
              <span>На столе всё перенесли — {pendingFinishAction.label}</span>
            </button>
          )}
        </div>
      )}

      {tab === 'verify' && (
        <div className="phys-verify-grid">
          {verifyRows.map((row) => (
            <div key={row.clearingId} className="verify-card">
              <div className="rule-card-head">
                <strong>
                  №{row.clearingId} · {row.nameRu} ({row.suitRu})
                </strong>
                <span className="law-pill">Правит: {row.rulerRu}</span>
              </div>
              <p>
                {row.expectedPiecesRu.length > 0
                  ? row.expectedPiecesRu.join(' · ')
                  : 'Пустая поляна'}
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === 'setup' && (
        <ol className="setup-guide-list">
          {setupSteps.map((st, idx) => (
            <li key={idx}>{st}</li>
          ))}
        </ol>
      )}

      {tab === 'fix' && isHost && (
        <div className="fix-panel">
          <p className="hint-line">
            Если фигурки на реальном поле случайно сдвинули, скорректируйте поляну или победные очки:
          </p>
          <div className="fix-controls">
            <label className="field-label">
              <span>Поляна</span>
              <select
                value={fixClearing}
                onChange={(e) => setFixClearing(Number(e.target.value))}
              >
                {Object.values(state.board.clearings).map((c) => (
                  <option key={c.id} value={c.id}>
                    №{c.id} — {c.nameRu}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              <span>Фракция</span>
              <select
                value={fixFaction}
                onChange={(e) => setFixFaction(e.target.value as FactionId)}
              >
                {state.players
                  .map((p) => p.faction)
                  .filter((f): f is FactionId => Boolean(f))
                  .map((f) => (
                    <option key={f} value={f}>
                      {FACTIONS[f].nameRu}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className="fix-btn-row">
            <button
              type="button"
              className="secondary-btn"
              onClick={() =>
                onHostCorrection({ clearingId: fixClearing, faction: fixFaction, warriorDelta: -1 })
              }
            >
              −1 воин на №{fixClearing}
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() =>
                onHostCorrection({ clearingId: fixClearing, faction: fixFaction, warriorDelta: 1 })
              }
            >
              +1 воин на №{fixClearing}
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() =>
                onHostCorrection({ clearingId: fixClearing, faction: fixFaction, scoreDelta: -1 })
              }
            >
              −1 ПО
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() =>
                onHostCorrection({ clearingId: fixClearing, faction: fixFaction, scoreDelta: 1 })
              }
            >
              +1 ПО
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
