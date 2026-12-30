import { type CSSProperties, type ReactElement, useCallback, useEffect, useMemo, useState } from 'react';
import { FACTIONS, MAP_META, PHASE_NAMES_RU } from '../../shared/constants';
import {
  type MatchReplay,
  type ReplayHighlightKind,
  type ReplaySummary,
  analyzeReplayTransition,
} from '../../shared/replay';
import { playDiceClatter, playWoodenTap } from '../audio';
import { BattleDieFace, FactionCrest, ItemSprite, MeepleIcon, SuitIcon, UiIcon } from '../icons';
import { FactionDashboard } from './FactionDashboard';
import { WoodlandMap } from './WoodlandMap';

function getHighlightLabelRu(kind: ReplayHighlightKind): string {
  switch (kind) {
    case 'battle':
      return 'Бой';
    case 'move':
      return 'Манёвр';
    case 'build':
      return 'Постройка';
    case 'craft':
      return 'Ремесло';
    case 'score':
      return 'Очки';
    case 'plot':
      return 'Заговор';
    case 'victory':
      return 'Победа';
    case 'start':
      return 'Старт';
    case 'phase':
      return 'Фаза';
  }
}

function ReplayArchivePicker({
  replays,
  loading,
  onSelectReplay,
  onExitToHome,
}: {
  replays: ReplaySummary[];
  loading: boolean;
  onSelectReplay: (replayId: string) => void;
  onExitToHome: () => void;
}): ReactElement {
  return (
    <main className="lobby-shell">
      <header className="game-topbar">
        <div className="row-inline">
          <button type="button" className="ghost-btn" onClick={onExitToHome}>
            ‹ На главную
          </button>
          <img
            src="/assets/ui/logo.svg"
            alt="Root"
            width={82}
            height={34}
            className="topbar-logo"
            draggable={false}
          />
          <div className="turn-headline">
            <strong>Архив партий и тактические реплеи</strong>
            <small>Покадровый разбор манёвров, сражений и бросков</small>
          </div>
        </div>
      </header>

      <section className="rulebook-box">
        <div className="rule-card-head">
          <h2>Записанные партии ({replays.length})</h2>
          <span className="law-pill">Автозапись каждого матча</span>
        </div>

        {loading ? (
          <div className="waiting-box">Загрузка архива партий...</div>
        ) : replays.length === 0 ? (
          <div className="waiting-box">Пока нет записанных партий.</div>
        ) : (
          <div className="replays-archive-grid">
            {replays.map((rep) => (
              <article key={rep.replayId} className="replay-archive-card">
                <img
                  src={`/assets/maps/thumb_${rep.mapId}.webp`}
                  alt={MAP_META[rep.mapId].nameRu}
                  width={280}
                  height={256}
                  className="replay-map-thumb"
                />
                <div className="replay-card-body">
                  <div className="rule-card-head">
                    <div>
                      <strong>{rep.titleRu}</strong>
                      <small className="block-sub">
                        {MAP_META[rep.mapId].nameRu} · Раундов: {rep.totalRounds} · Ходов: {rep.totalFrames - 1} · Сражений: {rep.totalBattles}
                      </small>
                    </div>
                    <span className={rep.status === 'finished' ? 'law-pill ok' : 'law-pill'}>
                      {rep.isShowcase ? 'Демо-запись' : rep.status === 'finished' ? 'Завершена' : 'Идёт партия'}
                    </span>
                  </div>

                  <div className="replay-roster-row">
                    {rep.players.map((pl, idx) => (
                      <span
                        key={idx}
                        className={pl.isWinner ? 'replay-player-tag winner' : 'replay-player-tag'}
                        style={
                          pl.faction
                            ? ({ '--f-color': FACTIONS[pl.faction].color } as CSSProperties)
                            : undefined
                        }
                      >
                        {pl.faction && <FactionCrest faction={pl.faction} role={pl.role} size={22} />}
                        <span>{pl.name}</span>
                        <b>{pl.finalScore} ПО</b>
                        {pl.isWinner && <UiIcon name="crown" size={14} />}
                      </span>
                    ))}
                  </div>

                  {rep.victoryReasonRu && (
                    <small className="block-sub">{rep.victoryReasonRu}</small>
                  )}

                  <button
                    type="button"
                    className="primary-cta"
                    onClick={() => {
                      playWoodenTap();
                      onSelectReplay(rep.replayId);
                    }}
                  >
                    <UiIcon name="play" size={15} />
                    <span>Смотреть тактический реплей</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export function ReplayTheaterView({
  onExitToHome,
}: {
  onExitToHome: () => void;
}): ReactElement {
  const [replays, setReplays] = useState<ReplaySummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeReplay, setActiveReplay] = useState<MatchReplay | null>(null);
  const [canXRayHands, setCanXRayHands] = useState(false);
  const [xRayOpen, setXRayOpen] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2 | 4>(1);
  const [inspectedClearing, setInspectedClearing] = useState<number | null>(null);

  useEffect(() => {
    const fetchList = async () => {
      try {
        const res = await fetch('/api/replays');
        if (res.ok) {
          const data = (await res.json()) as { replays: ReplaySummary[] };
          setReplays(data.replays);
        }
      } catch (err) {
        console.warn('Failed to fetch replays:', err);
      } finally {
        setLoadingList(false);
      }
    };
    void fetchList();
  }, []);

  const loadReplay = useCallback(async (replayId: string) => {
    try {
      const res = await fetch(`/api/replays/${encodeURIComponent(replayId)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { replay: MatchReplay; canXRayHands: boolean };
      setActiveReplay(data.replay);
      setCanXRayHands(data.canXRayHands);
      setXRayOpen(data.canXRayHands);
      setFrameIdx(0);
      setPlaying(false);
    } catch (err) {
      console.warn('Failed to load replay:', err);
    }
  }, []);

  const totalFrames = activeReplay?.frames.length ?? 0;

  const goToFrame = useCallback(
    (target: number) => {
      if (!activeReplay) return;
      const clamped = Math.max(0, Math.min(activeReplay.frames.length - 1, target));
      const frame = activeReplay.frames[clamped];
      if (frame?.highlight === 'battle') {
        playDiceClatter();
      } else {
        playWoodenTap();
      }
      setFrameIdx(clamped);
    },
    [activeReplay],
  );

  useEffect(() => {
    if (!playing || !activeReplay) return;
    if (frameIdx >= activeReplay.frames.length - 1) {
      setPlaying(false);
      return;
    }
    const delayMs = Math.round(1250 / speed);
    const timer = setTimeout(() => {
      goToFrame(frameIdx + 1);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [playing, activeReplay, frameIdx, speed, goToFrame]);

  useEffect(() => {
    if (!activeReplay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        goToFrame(frameIdx + 1);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        goToFrame(frameIdx - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeReplay, frameIdx, goToFrame]);

  const currentFrame = activeReplay?.frames[frameIdx] ?? null;
  const prevFrame = activeReplay && frameIdx > 0 ? activeReplay.frames[frameIdx - 1]! : null;

  const analysis = useMemo(() => {
    if (!currentFrame) return null;
    return analyzeReplayTransition(
      prevFrame?.state ?? null,
      currentFrame.state,
      currentFrame.command,
    );
  }, [currentFrame, prevFrame]);

  if (!activeReplay || !currentFrame) {
    return (
      <ReplayArchivePicker
        replays={replays}
        loading={loadingList}
        onSelectReplay={(id) => void loadReplay(id)}
        onExitToHome={onExitToHome}
      />
    );
  }

  const nextBattleFrame = activeReplay.frames.find(
    (f) => f.index > frameIdx && f.highlight === 'battle',
  );

  const roundStartIndices: Array<{ round: number; index: number }> = [];
  let seenRound = -1;
  for (const fr of activeReplay.frames) {
    if (fr.round !== seenRound) {
      seenRound = fr.round;
      roundStartIndices.push({ round: fr.round, index: fr.index });
    }
  }

  const activeBoardFaction =
    currentFrame.actorFaction ??
    currentFrame.state.activeFaction ??
    currentFrame.state.players[0]?.faction ??
    null;

  return (
    <div className="game-shell replay-shell">
      <header className="game-topbar">
        <div className="row-inline">
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setPlaying(false);
              setActiveReplay(null);
            }}
          >
            ‹ Архив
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
            <strong>{activeReplay.summary.titleRu}</strong>
            <small>
              Кадр {frameIdx} / {totalFrames - 1} · Раунд {currentFrame.round} · Ход {currentFrame.turn}
            </small>
          </div>
        </div>

        <div className="row-inline">
          <button
            type="button"
            disabled={!canXRayHands}
            className={xRayOpen && canXRayHands ? 'phys-pill has-pending' : 'phys-pill'}
            title={
              canXRayHands
                ? 'Показать открытые карты всех игроков (X-Ray)'
                : 'Скрытые карты откроются после завершения партии'
            }
            onClick={() => setXRayOpen((v) => !v)}
          >
            <UiIcon name="eye" size={15} />
            <span>X-Ray {xRayOpen && canXRayHands ? 'ВКЛ' : 'ВЫКЛ'}</span>
          </button>
          <button type="button" className="ghost-btn" onClick={onExitToHome}>
            Выйти
          </button>
        </div>
      </header>

      <div className="play-grid replay-grid">
        {/* Left: Zoomable Ultra-HD 2D Map + Tactical CS/Valorant Timeline Dock */}
        <div className="map-column">
          <WoodlandMap
            state={currentFrame.state}
            actions={[]}
            selectedClearingId={inspectedClearing}
            onSelectClearing={setInspectedClearing}
            replayAnalysis={analysis}
            replayAnimKey={frameIdx}
            autoFocusClearingId={analysis?.focusClearingId ?? null}
          />

          {/* CS2 / Valorant Tactical Scrubber & Playback Bar */}
          <section className="rulebook-box tactical-timeline-dock" aria-label="Таймлайн реплея">
            <div className="timeline-track-wrap">
              <div
                className="timeline-rail"
                role="slider"
                tabIndex={0}
                aria-valuemin={0}
                aria-valuemax={totalFrames - 1}
                aria-valuenow={frameIdx}
                aria-label="Шкала кадров партии"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setPlaying(false);
                  goToFrame(Math.round(pct * (totalFrames - 1)));
                }}
              >
                <div
                  className="timeline-progress-fill"
                  style={{
                    width: `${totalFrames > 1 ? (frameIdx / (totalFrames - 1)) * 100 : 100}%`,
                  }}
                />

                {roundStartIndices.map((rs) => {
                  const leftPct = totalFrames > 1 ? (rs.index / (totalFrames - 1)) * 100 : 0;
                  return (
                    <span
                      key={`rnd_${rs.round}_${rs.index}`}
                      className="timeline-round-tick"
                      style={{ left: `${leftPct}%` }}
                    >
                      Р{rs.round}
                    </span>
                  );
                })}

                {activeReplay.frames.map((fr) => {
                  if (fr.highlight === 'phase' || fr.highlight === 'start') return null;
                  const leftPct = totalFrames > 1 ? (fr.index / (totalFrames - 1)) * 100 : 0;
                  return (
                    <button
                      key={fr.index}
                      type="button"
                      className={`timeline-event-pip pip-${fr.highlight} ${fr.index === frameIdx ? 'is-current' : ''}`}
                      style={{ left: `${leftPct}%` }}
                      title={`Кадр ${fr.index} (${getHighlightLabelRu(fr.highlight)}): ${fr.labelRu}`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setPlaying(false);
                        goToFrame(fr.index);
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="timeline-controls-row">
              <div className="row-inline-tight">
                <button
                  type="button"
                  className="icon-btn"
                  title="В начало"
                  disabled={frameIdx === 0}
                  onClick={() => {
                    setPlaying(false);
                    goToFrame(0);
                  }}
                >
                  |‹
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Предыдущий шаг (←)"
                  disabled={frameIdx === 0}
                  onClick={() => {
                    setPlaying(false);
                    goToFrame(frameIdx - 1);
                  }}
                >
                  <UiIcon name="step_back" size={16} />
                </button>
                <button
                  type="button"
                  className="primary-cta compact replay-play-btn"
                  onClick={() => {
                    if (!playing && frameIdx >= totalFrames - 1) {
                      setFrameIdx(0);
                    }
                    setPlaying((p) => !p);
                  }}
                >
                  <UiIcon name={playing ? 'pause' : 'play'} size={15} />
                  <span>{playing ? 'Пауза' : 'Пуск'}</span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Следующий шаг (→)"
                  disabled={frameIdx >= totalFrames - 1}
                  onClick={() => {
                    setPlaying(false);
                    goToFrame(frameIdx + 1);
                  }}
                >
                  <UiIcon name="step_fwd" size={16} />
                </button>
              </div>

              <div className="segmented-tabs speed-tabs" aria-label="Скорость воспроизведения">
                {([0.5, 1, 2, 4] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={speed === sp ? 'seg-btn active' : 'seg-btn'}
                    onClick={() => setSpeed(sp)}
                  >
                    {sp}×
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="secondary-btn compact"
                disabled={!nextBattleFrame}
                onClick={() => {
                  if (!nextBattleFrame) return;
                  setPlaying(false);
                  goToFrame(nextBattleFrame.index);
                }}
              >
                <UiIcon name="swords" size={15} />
                <span>След. бой</span>
              </button>
            </div>
          </section>
        </div>

        {/* Right: Tactical Killfeed / Active Frame Card + Scoreboard (X-Ray) + Move List */}
        <aside className="controls-column">
          <section className="rulebook-box tactical-event-card">
            <div className={`phase-banner replay-phase-strip phase-${currentFrame.phase}`}>
              <div className="phase-title-group">
                <span className="phase-tag">{PHASE_NAMES_RU[currentFrame.phase]}</span>
                {currentFrame.actorFaction && (
                  <MeepleIcon faction={currentFrame.actorFaction} size={20} />
                )}
                <strong>
                  {currentFrame.actorFaction
                    ? `${FACTIONS[currentFrame.actorFaction].nameRu} (${currentFrame.actorName})`
                    : currentFrame.actorName}
                </strong>
              </div>
              <span className="law-pill">{getHighlightLabelRu(currentFrame.highlight)}</span>
            </div>

            <p className="tactical-step-headline">{currentFrame.labelRu}</p>

            {analysis?.combat && (
              <div className="battle-banner">
                <div className="row-inline">
                  <UiIcon name="swords" size={17} />
                  <FactionCrest faction={analysis.combat.attacker} size={24} />
                  <strong>
                    Поляна №{analysis.combat.clearingId}:{' '}
                    {FACTIONS[analysis.combat.attacker].shortRu} →{' '}
                    {FACTIONS[analysis.combat.defender].shortRu}
                  </strong>
                  <FactionCrest faction={analysis.combat.defender} size={24} />
                </div>
                {analysis.combat.rolledDice && (
                  <div className="dice-showcase">
                    <BattleDieFace value={analysis.combat.rolledDice[0] as 0 | 1 | 2 | 3} />
                    <BattleDieFace value={analysis.combat.rolledDice[1] as 0 | 1 | 2 | 3} />
                  </div>
                )}
                {analysis.combat.casualties.length > 0 && (
                  <div className="stat-chips">
                    {analysis.combat.casualties.map((c) => (
                      <span key={c.faction} className="rel-hostile">
                        {FACTIONS[c.faction].shortRu}:{' '}
                        {c.warriorsLost > 0 ? `−${c.warriorsLost} воин. ` : ''}
                        {c.structuresLost > 0 ? `−${c.structuresLost} постр.` : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {analysis && analysis.scoreChanges.length > 0 && (
              <div className="stat-chips">
                {analysis.scoreChanges.map((sc) => (
                  <span key={sc.faction}>
                    {FACTIONS[sc.faction].shortRu}:{' '}
                    <b>
                      {sc.delta > 0 ? `+${sc.delta}` : sc.delta} ПО (теперь {sc.newScore} ПО)
                    </b>
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Scoreboard & Optional X-Ray Open Hands */}
          <section className="rulebook-box">
            <div className="rule-card-head">
              <strong>Табло фракций</strong>
              <span className="law-pill">Кадр {frameIdx}</span>
            </div>
            <div className="replay-scoreboard-list">
              {currentFrame.state.players.map((p) => {
                const f = p.faction;
                const role =
                  f === 'vagabond' || f === 'vagabond2'
                    ? currentFrame.state.factions[f]?.role
                    : undefined;
                return (
                  <div
                    key={p.playerId}
                    className="replay-score-row"
                    style={f ? ({ '--f-color': FACTIONS[f].color } as CSSProperties) : undefined}
                  >
                    <div className="replay-score-head">
                      <div className="row-inline-tight">
                        {f && <FactionCrest faction={f} role={role} size={26} />}
                        <strong>{p.name}</strong>
                        <small className="block-sub">({f ? FACTIONS[f].shortRu : '—'})</small>
                      </div>
                      <div className="row-inline-tight">
                        {p.craftedItems.map((it, idx) => (
                          <ItemSprite key={`${it}_${idx}`} item={it} size={18} />
                        ))}
                        <b>{p.score} / 30 ПО</b>
                      </div>
                    </div>

                    {xRayOpen && canXRayHands && p.hand.length > 0 && (
                      <div className="xray-hand-pills">
                        {p.hand.map((card) => (
                          <span key={card.id} className="mini-card">
                            <SuitIcon suit={card.suit} size={12} />
                            <span>{card.hidden ? 'Скрытая карта' : card.nameRu}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {activeBoardFaction && (
            <details className="rulebook-box log-drawer">
              <summary>Планшет активной фракции ({FACTIONS[activeBoardFaction].shortRu})</summary>
              <div style={{ marginTop: 10 }}>
                <FactionDashboard state={currentFrame.state} faction={activeBoardFaction} />
              </div>
            </details>
          )}

          {/* Clickable Step-by-Step Feed */}
          <section className="rulebook-box">
            <div className="rule-card-head">
              <strong>Лента ходов ({totalFrames})</strong>
            </div>
            <div className="replay-feed-list">
              {activeReplay.frames.map((fr) => (
                <button
                  key={fr.index}
                  type="button"
                  className={fr.index === frameIdx ? 'replay-feed-row active' : 'replay-feed-row'}
                  onClick={() => {
                    setPlaying(false);
                    goToFrame(fr.index);
                  }}
                >
                  <span className="feed-idx">#{fr.index}</span>
                  {fr.actorFaction && <FactionCrest faction={fr.actorFaction} size={18} />}
                  <span className="feed-label">{fr.labelRu}</span>
                  <span className={`feed-tag tag-${fr.highlight}`}>
                    {getHighlightLabelRu(fr.highlight)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
