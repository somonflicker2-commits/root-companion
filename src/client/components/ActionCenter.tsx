import { type ReactElement, useEffect, useState } from 'react';
import { FACTIONS } from '../../shared/constants';
import type { ActionChoice, GameCommand, GameState } from '../../shared/types';
import { playDiceClatter, playWoodenTap } from '../audio';
import { ModalDialog } from './ModalDialog';

export function ActionCenter({
  state,
  actions,
  selectedClearingId,
  onClearClearingFilter,
  onExecute,
  onInterceptEndTurnForPhysical,
}: {
  state: GameState;
  actions: ActionChoice[];
  selectedClearingId: number | null;
  onClearClearingFilter: () => void;
  onExecute: (cmd: GameCommand, labelRu?: string) => void;
  onInterceptEndTurnForPhysical?: (action: ActionChoice) => boolean;
}): ReactElement {
  const [explainedAction, setExplainedAction] = useState<ActionChoice | null>(null);
  const [showBlocked, setShowBlocked] = useState(false);
  const [ambushCountdown, setAmbushCountdown] = useState<number>(0);

  useEffect(() => {
    if (state.battle?.stage !== 'defender_ambush_window') {
      setAmbushCountdown(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((state.battle!.ambushDeadlineMs - Date.now()) / 1000));
      setAmbushCountdown(rem);
    };
    tick();
    const timer = setInterval(tick, 300);
    return () => clearInterval(timer);
  }, [state.battle]);

  const filtered = actions.filter((a) => {
    if (selectedClearingId !== null && a.category === 'map') {
      return a.clearingId === selectedClearingId || a.toClearingId === selectedClearingId;
    }
    return true;
  });

  const legalActions = filtered.filter((a) => a.legal);
  const blockedActions = filtered.filter((a) => !a.legal);
  const visibleActions = showBlocked ? filtered : legalActions;

  const triggerAction = (act: ActionChoice) => {
    if (!act.legal) {
      setExplainedAction(act);
      return;
    }
    if (
      act.command.type.endsWith('_EVENING_FINISH') &&
      onInterceptEndTurnForPhysical &&
      onInterceptEndTurnForPhysical(act)
    ) {
      return;
    }
    if (act.command.type === 'BATTLE_ROLL') {
      playDiceClatter();
    } else {
      playWoodenTap();
    }
    onExecute(act.command, act.label);
  };

  return (
    <section className="action-center" aria-label="Доступные действия">
      {/* Active Battle Showcase */}
      {state.battle && (
        <div className="battle-banner">
          <div className="battle-vs-row">
            <strong>
              ⚔ Бой на поляне №{state.battle.clearingId}:{' '}
              {FACTIONS[state.battle.attacker].shortRu} → {FACTIONS[state.battle.defender].shortRu}
            </strong>
            {state.battle.stage === 'defender_ambush_window' && (
              <span className="bluff-timer">Окно ответа защитника · {ambushCountdown}с</span>
            )}
          </div>
          {state.battle.rolledDice && (
            <div className="dice-showcase">
              <span className="wood-die">{state.battle.rolledDice[0]}</span>
              <span className="wood-die">{state.battle.rolledDice[1]}</span>
              <small>
                {state.battle.defender === 'alliance'
                  ? 'Партизанская война: старший кубик у Союза!'
                  : 'Старший у атаки · младший у защиты'}
              </small>
            </div>
          )}
        </div>
      )}

      <div className="action-toolbar">
        <strong>
          {state.status === 'setup'
            ? 'Подготовка к партии (ADSET)'
            : actions.length > 0
              ? 'Твои действия'
              : `Ходит: ${state.activeFaction ? FACTIONS[state.activeFaction].nameRu : 'Ожидание'}`}
        </strong>

        <div className="row-inline">
          {selectedClearingId !== null && (
            <button
              type="button"
              className="filter-pill"
              onClick={onClearClearingFilter}
            >
              Поляна №{selectedClearingId} ✕
            </button>
          )}
          {blockedActions.length > 0 && (
            <button
              type="button"
              className="ghost-toggle"
              onClick={() => setShowBlocked((v) => !v)}
            >
              {showBlocked ? 'Скрыть недоступные' : `Почему нельзя? (${blockedActions.length})`}
            </button>
          )}
        </div>
      </div>

      {visibleActions.length === 0 ? (
        <div className="waiting-box">
          {state.battle ? (
            <p>
              Ждём решения игрока{' '}
              <b>
                {FACTIONS[
                  state.battle.stage === 'defender_ambush_window' ||
                  state.battle.stage === 'assign_hits_defender'
                    ? state.battle.defender
                    : state.battle.attacker
                ].nameRu}
              </b>
              ...
            </p>
          ) : state.interrupts.length > 0 ? (
            <p>Ожидание реакции соперника на сработавшее событие...</p>
          ) : selectedClearingId !== null ? (
            <p>
              На поляне №{selectedClearingId} сейчас нет доступных действий. Нажми «Почему нельзя?» или сбрось фильтр поляны.
            </p>
          ) : (
            <p>
              Сейчас ходит{' '}
              <b>{state.activeFaction ? FACTIONS[state.activeFaction].nameRu : 'другой игрок'}</b>.
              Ты можешь изучать карту, проверять правление полян и планировать свой ход.
            </p>
          )}
        </div>
      ) : (
        <div className="actions-list">
          {visibleActions.map((act) => (
            <div
              key={act.id}
              className={`action-row cat-${act.category} ${act.legal ? 'is-legal' : 'is-blocked'}`}
            >
              <button
                type="button"
                className="action-main-btn"
                onClick={() => triggerAction(act)}
              >
                <span className="act-title">{act.label}</span>
                {act.sublabel && <small className="act-sub">{act.sublabel}</small>}
                {!act.legal && (
                  <small className="act-blocked-reason">🔒 {act.explanation.summary}</small>
                )}
              </button>
              <button
                type="button"
                className="nuance-btn"
                onClick={() => setExplainedAction(act)}
                aria-label={`Нюансы правила: ${act.label}`}
                title="Почему так / нюансы правила"
              >
                ?
              </button>
            </div>
          ))}
        </div>
      )}

      <ModalDialog
        open={explainedAction !== null}
        title="Нюанс правил и проверка поля"
        onClose={() => setExplainedAction(null)}
      >
        {explainedAction && (
          <div className="nuance-modal-content">
            <div className="rule-card">
              <div className="rule-card-head">
                <strong>{explainedAction.label}</strong>
                <span className="law-pill">Законы леса · § {explainedAction.explanation.lawRef}</span>
              </div>
              <p className={explainedAction.legal ? 'status-ok' : 'status-blocked'}>
                {explainedAction.legal ? '✓ Доступно сейчас: ' : '✕ Почему нельзя: '}
                <b>{explainedAction.explanation.summary}</b>
              </p>
              <p>{explainedAction.explanation.details}</p>
            </div>
            {explainedAction.legal && (
              <button
                type="button"
                className="primary-cta"
                onClick={() => {
                  const chosen = explainedAction;
                  setExplainedAction(null);
                  triggerAction(chosen);
                }}
              >
                Выполнить это действие
              </button>
            )}
          </div>
        )}
      </ModalDialog>
    </section>
  );
}
