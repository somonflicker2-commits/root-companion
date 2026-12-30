import { type CSSProperties, type ReactElement, useEffect, useState } from 'react';
import { FACTIONS } from '../../shared/constants';
import type { FactionId } from '../../shared/types';
import { CORE_RULE_CHAPTERS, FACTION_GUIDES } from '../guide-data';
import { FactionCrest, MeepleIcon } from '../icons';
import { ModalDialog } from './ModalDialog';

export function RulesModal({
  open,
  initialFaction,
  onClose,
}: {
  open: boolean;
  initialFaction?: FactionId | null;
  onClose: () => void;
}): ReactElement {
  const [tab, setTab] = useState<'core' | 'factions'>(initialFaction ? 'factions' : 'core');
  const [query, setQuery] = useState('');
  const [selectedFaction, setSelectedFaction] = useState<FactionId>(initialFaction ?? 'cats');

  useEffect(() => {
    if (initialFaction) {
      setSelectedFaction(initialFaction);
      setTab('factions');
    }
  }, [initialFaction]);

  const q = query.trim().toLowerCase();
  const filteredCore = CORE_RULE_CHAPTERS.filter(
    (ch) =>
      !q ||
      ch.titleRu.toLowerCase().includes(q) ||
      ch.keywords.includes(q) ||
      ch.pointsRu.some((p) => p.toLowerCase().includes(q)),
  );

  const activeGuide =
    FACTION_GUIDES.find((g) => g.faction === selectedFaction) ?? FACTION_GUIDES[0]!;

  return (
    <ModalDialog open={open} title="Законы леса (The Law of Root)" onClose={onClose} wide>
      <div className="segmented-tabs">
        <button
          type="button"
          className={tab === 'core' ? 'seg-btn active' : 'seg-btn'}
          onClick={() => setTab('core')}
        >
          Общие законы (§ 1–4)
        </button>
        <button
          type="button"
          className={tab === 'factions' ? 'seg-btn active' : 'seg-btn'}
          onClick={() => setTab('factions')}
        >
          Фракции леса (§ 6–15)
        </button>
      </div>

      {tab === 'core' ? (
        <div className="rules-pane">
          <input
            type="search"
            className="search-input"
            placeholder="Найти правило: правление, засада, ремесло, превосходство..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="rules-list">
            {filteredCore.map((ch) => (
              <article key={ch.id} className="rule-card">
                <div className="rule-card-head">
                  <strong>{ch.titleRu}</strong>
                  <span className="law-pill">{ch.section}</span>
                </div>
                <ul>
                  {ch.pointsRu.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <div className="rules-pane">
          <div className="faction-pills-scroller">
            {FACTION_GUIDES.map((fg) => {
              const meta = FACTIONS[fg.faction];
              return (
                <button
                  key={fg.faction}
                  type="button"
                  className={selectedFaction === fg.faction ? 'faction-chip active' : 'faction-chip'}
                  style={{ '--f-color': meta.color } as CSSProperties}
                  onClick={() => setSelectedFaction(fg.faction)}
                >
                  <FactionCrest faction={fg.faction} size={22} />
                  <span>{meta.shortRu}</span>
                </button>
              );
            })}
          </div>

          <article
            className="rule-card faction-law-folio"
            style={{ '--f-color': FACTIONS[activeGuide.faction].color } as CSSProperties}
          >
            <div className="rule-card-head">
              <div className="row-inline">
                <FactionCrest faction={activeGuide.faction} size={38} />
                <div>
                  <strong>{FACTIONS[activeGuide.faction].nameRu}</strong>
                  <small className="block-sub">{FACTIONS[activeGuide.faction].summaryRu}</small>
                </div>
              </div>
              <div className="row-inline">
                <MeepleIcon faction={activeGuide.faction} size={24} />
                <span className="law-pill">{activeGuide.lawSection}</span>
              </div>
            </div>

            <div className="phase-guide-block morning">
              <span className="phase-guide-label">Утро</span>
              <p>{activeGuide.birdsongRu}</p>
            </div>
            <div className="phase-guide-block daylight">
              <span className="phase-guide-label">День</span>
              <p>{activeGuide.daylightRu}</p>
            </div>
            <div className="phase-guide-block evening">
              <span className="phase-guide-label">Вечер</span>
              <p>{activeGuide.eveningRu}</p>
            </div>

            <p className="guide-scoring">
              <b>Источник победных очков:</b> {activeGuide.scoringRu}
            </p>
            <ul>
              {activeGuide.nuancesRu.map((n, idx) => (
                <li key={idx}>{n}</li>
              ))}
            </ul>
          </article>
        </div>
      )}
    </ModalDialog>
  );
}
