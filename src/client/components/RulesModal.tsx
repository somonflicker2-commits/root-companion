import { type ReactElement, useState } from 'react';
import { FACTIONS } from '../../shared/constants';
import type { FactionId } from '../../shared/types';
import { CORE_RULE_CHAPTERS, FACTION_GUIDES } from '../guide-data';
import { FactionCrest } from '../icons';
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

  const q = query.trim().toLowerCase();
  const filteredCore = CORE_RULE_CHAPTERS.filter(
    (ch) =>
      !q ||
      ch.titleRu.toLowerCase().includes(q) ||
      ch.keywords.includes(q) ||
      ch.pointsRu.some((p) => p.toLowerCase().includes(q)),
  );

  const activeGuide = FACTION_GUIDES.find((g) => g.faction === selectedFaction) ?? FACTION_GUIDES[0]!;

  return (
    <ModalDialog open={open} title="Законы леса — Офлайн-справочник" onClose={onClose} wide>
      <div className="segmented-tabs">
        <button
          type="button"
          className={tab === 'core' ? 'seg-btn active' : 'seg-btn'}
          onClick={() => setTab('core')}
        >
          Базовые правила
        </button>
        <button
          type="button"
          className={tab === 'factions' ? 'seg-btn active' : 'seg-btn'}
          onClick={() => setTab('factions')}
        >
          Все фракции (10+1)
        </button>
      </div>

      {tab === 'core' ? (
        <div className="rules-pane">
          <input
            type="search"
            className="search-input"
            placeholder="Поиск по правилам (например: засада, ничья, ремесло, 30)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="rules-list">
            {filteredCore.map((ch) => (
              <article key={ch.id} className="rule-card">
                <div className="rule-card-head">
                  <strong>{ch.titleRu}</strong>
                  <span className="law-pill">Законы леса · {ch.section}</span>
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
                  onClick={() => setSelectedFaction(fg.faction)}
                >
                  <FactionCrest faction={fg.faction} size={22} />
                  <span>{meta.shortRu}</span>
                </button>
              );
            })}
          </div>

          <article className="rule-card">
            <div className="rule-card-head">
              <div className="row-inline">
                <FactionCrest faction={activeGuide.faction} size={32} />
                <div>
                  <strong>{FACTIONS[activeGuide.faction].nameRu}</strong>
                  <small className="block-sub">{FACTIONS[activeGuide.faction].summaryRu}</small>
                </div>
              </div>
              <span className="law-pill">{activeGuide.lawSection}</span>
            </div>

            <div className="phase-guide-block morning">
              <b>🌅 Утро:</b> {activeGuide.birdsongRu}
            </div>
            <div className="phase-guide-block daylight">
              <b>☀ День:</b> {activeGuide.daylightRu}
            </div>
            <div className="phase-guide-block evening">
              <b>🌙 Вечер:</b> {activeGuide.eveningRu}
            </div>

            <p className="guide-scoring">
              <b>🏆 Набор очков:</b> {activeGuide.scoringRu}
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
