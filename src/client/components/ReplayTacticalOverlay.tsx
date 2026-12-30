import type { ReactElement } from 'react';
import { FACTIONS } from '../../shared/constants';
import type { ReplayStepAnalysis } from '../../shared/replay';
import { getFactionMeepleSrc } from '../icons';

export function ReplayTacticalOverlay({
  analysis,
  animKey,
}: {
  analysis: ReplayStepAnalysis;
  animKey: number;
}): ReactElement {
  return (
    <g className="replay-tactical-layer" key={`tactical_${animKey}`}>
      {/* 1. Tactical Movement Paths & Smoothly Gliding Wooden Meeples */}
      {analysis.movements.map((mv) => {
        const [sx, sy] = mv.fromPos;
        const [ex, ey] = mv.toPos;
        return (
          <g key={`mv_${animKey}_${mv.id}`}>
            <line
              x1={sx}
              y1={sy}
              x2={ex}
              y2={ey}
              stroke="#FAF5E8"
              strokeWidth={18}
              strokeLinecap="round"
              opacity="0.88"
            />
            <line
              x1={sx}
              y1={sy}
              x2={ex}
              y2={ey}
              stroke={FACTIONS[mv.faction].color}
              strokeWidth={10}
              strokeDasharray="24 14"
              strokeLinecap="round"
            />
            <circle
              cx={ex}
              cy={ey}
              r={54}
              fill="none"
              stroke={FACTIONS[mv.faction].color}
              strokeWidth={7}
            />
            <g filter="url(#meeple-wood)">
              <animateTransform
                attributeName="transform"
                type="translate"
                from={`${sx} ${sy}`}
                to={`${ex} ${ey}`}
                dur="0.58s"
                calcMode="spline"
                keyTimes="0;1"
                keySplines="0.22 1 0.36 1"
                fill="freeze"
              />
              <image
                href={getFactionMeepleSrc(mv.faction, mv.role)}
                x={-52}
                y={-54}
                width={104}
                height={104}
              />
              {mv.count > 1 && (
                <g transform="translate(40, 30)">
                  <circle r={24} fill="#1F1B18" stroke="#FAF5E8" strokeWidth={3} />
                  <text y={8} textAnchor="middle" fill="#FAF5E8" fontSize="25" fontWeight="700">
                    ×{mv.count}
                  </text>
                </g>
              )}
            </g>
          </g>
        );
      })}

      {/* 2. Placement & Build Tactical Rings */}
      {analysis.placements.map((pl, idx) => (
        <g key={pl.id} transform={`translate(${pl.pos[0]}, ${pl.pos[1]})`}>
          <circle
            r={168}
            fill="none"
            stroke={pl.faction === 'neutral' ? '#C88619' : FACTIONS[pl.faction].color}
            strokeWidth={8}
            strokeDasharray="20 10"
          />
          <g transform={`translate(0, ${-192 - idx * 54})`}>
            <animateTransform
              attributeName="transform"
              type="translate"
              from={`0 ${-162 - idx * 54}`}
              to={`0 ${-198 - idx * 54}`}
              dur="0.45s"
              fill="freeze"
            />
            <rect
              x={-135}
              y={-26}
              width={270}
              height={48}
              rx={8}
              fill="#1F1B18"
              stroke="#FAF5E8"
              strokeWidth={3.5}
            />
            <text
              y={6}
              textAnchor="middle"
              fill="#FAF5E8"
              fontFamily="Georgia, serif"
              fontSize="24"
              fontWeight="700"
            >
              {pl.textRu}
            </text>
          </g>
        </g>
      ))}

      {/* 3. Combat Crosshair, Rolled Octagonal Dice & Casualty Callouts */}
      {analysis.combat && (
        <g transform={`translate(${analysis.combat.pos[0]}, ${analysis.combat.pos[1]})`}>
          <circle r={192} fill="rgba(184, 63, 33, 0.16)" stroke="#B83F21" strokeWidth={11} />
          <circle r={150} fill="none" stroke="#FAF5E8" strokeWidth={4} strokeDasharray="16 12" />

          {analysis.combat.rolledDice && (
            <g transform="translate(0, -214)" filter="url(#cardboard-chit)">
              <rect
                x={-110}
                y={-46}
                width={220}
                height={88}
                rx={12}
                fill="#1F1B18"
                stroke="#FAF5E8"
                strokeWidth={3.5}
              />
              {([0, 1] as const).map((dIdx) => {
                const val = analysis.combat!.rolledDice![dIdx]!;
                const dx = dIdx === 0 ? -48 : 48;
                return (
                  <g key={dIdx} transform={`translate(${dx}, -2)`}>
                    <polygon
                      points="-18,-30 18,-30 30,-18 30,18 18,30 -18,30 -30,18 -30,-18"
                      fill="#FAF4E4"
                      stroke="#231F20"
                      strokeWidth="3"
                    />
                    <text
                      y={11}
                      textAnchor="middle"
                      fontFamily="Georgia, serif"
                      fontSize="34"
                      fontWeight="700"
                      fill="#1F1B18"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {analysis.combat.casualties.map((cas, cIdx) => {
            const parts: string[] = [];
            if (cas.warriorsLost > 0) parts.push(`−${cas.warriorsLost} воин.`);
            if (cas.structuresLost > 0) parts.push(`−${cas.structuresLost} постр.`);
            const txt = `${FACTIONS[cas.faction].shortRu}: ${parts.join(' ')}`;
            return (
              <g key={cas.faction} transform={`translate(0, ${188 + cIdx * 54})`}>
                <rect
                  x={-155}
                  y={-25}
                  width={310}
                  height={48}
                  rx={8}
                  fill="#B83F21"
                  stroke="#FAF5E8"
                  strokeWidth={3.5}
                />
                <text
                  y={7}
                  textAnchor="middle"
                  fill="#FFF9F0"
                  fontFamily="Georgia, serif"
                  fontSize="24"
                  fontWeight="700"
                >
                  {txt}
                </text>
              </g>
            );
          })}
        </g>
      )}
    </g>
  );
}
