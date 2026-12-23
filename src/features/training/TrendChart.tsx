import { useEffect, useRef, useState } from 'react';
import { addDays, diffDays, formatDateShort, getWeekday } from '../../domain/time';
import type { DateKey, TrainingCheckin } from '../../domain/types';
import { evaluate, LIGHT_META, READINESS_GREEN, READINESS_RED, type HrvRange } from '../../services/training/rules';

const READY_COLOR = '#22d3ee';
const HRV_COLOR = '#c084fc';

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * Verlauf über die Wochen: Trainingsbereitschaft (linke Achse, 0–100, Punkte in Ampelfarbe)
 * und HRV (rechte Achse, eigene Skala). Einfaches SVG – keine Chart-Bibliothek nötig.
 */
export function TrendChart({ checkins, today, weeks, range }: { checkins: TrainingCheckin[]; today: DateKey; weeks: number; range: HrvRange }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const from = addDays(today, -(weeks * 7 - 1));
  const days = diffDays(from, today);
  const data = checkins.filter((c) => c.date >= from && c.date <= today);

  const H = 200;
  const pad = { l: 30, r: 34, t: 10, b: 24 };
  const w = Math.max(0, width - pad.l - pad.r);
  const h = H - pad.t - pad.b;
  const x = (d: DateKey) => pad.l + (days === 0 ? w : (diffDays(from, d) / days) * w);
  const yReady = (v: number) => pad.t + h - (v / 100) * h;

  const hrvValues = data.map((c) => c.hrv).filter((v): v is number => !!v);
  const hrvMin = hrvValues.length ? Math.floor((Math.min(...hrvValues) - 5) / 5) * 5 : 0;
  const hrvMax = hrvValues.length ? Math.ceil((Math.max(...hrvValues) + 5) / 5) * 5 : 100;
  const yHrv = (v: number) => pad.t + h - ((v - hrvMin) / Math.max(1, hrvMax - hrvMin)) * h;

  const path = (pts: Array<[number, number]>) => pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  const readyPts = data.map((c) => [x(c.date), yReady(c.readiness)] as [number, number]);
  const hrvPts = data.filter((c) => c.hrv).map((c) => [x(c.date), yHrv(c.hrv!)] as [number, number]);

  // Wochenlinien jeweils montags
  const mondays: DateKey[] = [];
  for (let d = from; d <= today; d = addDays(d, 1)) if (getWeekday(d) === 0) mondays.push(d);
  const labelEvery = Math.ceil(mondays.length / Math.max(1, Math.floor(w / 56)));

  return (
    <div>
      <div className="mb-2 flex items-center gap-4 text-xs text-ink-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded" style={{ background: READY_COLOR }} /> Bereitschaft
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded" style={{ background: HRV_COLOR }} /> HRV (ms)
        </span>
      </div>
      <div ref={ref} className="w-full">
        {width > 0 && (
          <svg width={width} height={H} role="img" aria-label={`Bereitschaft und HRV der letzten ${weeks} Wochen`} className="block overflow-visible">
            {/* Ampel-Bereiche der Bereitschaft */}
            <rect x={pad.l} y={yReady(READINESS_RED)} width={w} height={yReady(0) - yReady(READINESS_RED)} fill={LIGHT_META.red.color} opacity={0.07} />
            <rect x={pad.l} y={yReady(READINESS_GREEN)} width={w} height={yReady(READINESS_RED) - yReady(READINESS_GREEN)} fill={LIGHT_META.yellow.color} opacity={0.06} />

            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={pad.l + w} y1={yReady(v)} y2={yReady(v)} stroke="rgb(94 200 255 / 0.10)" />
                <text x={pad.l - 6} y={yReady(v) + 3.5} textAnchor="end" fontSize={10} fill={READY_COLOR} opacity={0.8}>
                  {v}
                </text>
              </g>
            ))}
            {hrvValues.length > 0 &&
              [hrvMin, Math.round((hrvMin + hrvMax) / 2), hrvMax].map((v) => (
                <text key={v} x={pad.l + w + 6} y={yHrv(v) + 3.5} fontSize={10} fill={HRV_COLOR} opacity={0.85}>
                  {v}
                </text>
              ))}

            {mondays.map((d, i) => (
              <g key={d}>
                <line x1={x(d)} x2={x(d)} y1={pad.t} y2={pad.t + h} stroke="rgb(94 200 255 / 0.07)" />
                {i % labelEvery === 0 && (
                  <text x={x(d)} y={H - 6} textAnchor="middle" fontSize={10} fill="#6783ad">
                    {formatDateShort(d)}
                  </text>
                )}
              </g>
            ))}

            {hrvPts.length > 1 && <path d={path(hrvPts)} fill="none" stroke={HRV_COLOR} strokeWidth={1.75} strokeDasharray="4 3" strokeLinejoin="round" />}
            {hrvPts.map(([px, py], i) => (
              <circle key={`h${i}`} cx={px} cy={py} r={2.25} fill={HRV_COLOR} />
            ))}
            {readyPts.length > 1 && <path d={path(readyPts)} fill="none" stroke={READY_COLOR} strokeWidth={2} strokeLinejoin="round" />}
            {data.map((c) => {
              const light = evaluate(c, checkins, range).light;
              return (
                <circle key={c.date} cx={x(c.date)} cy={yReady(c.readiness)} r={4} fill={LIGHT_META[light].color} stroke="#0a1a3c" strokeWidth={1.5}>
                  <title>{`${formatDateShort(c.date)}: Bereitschaft ${c.readiness}${c.hrv ? ` · HRV ${c.hrv} ms` : ''}`}</title>
                </circle>
              );
            })}
          </svg>
        )}
      </div>
      {data.length === 0 && <p className="mt-2 text-center text-xs text-ink-faint">Noch keine Check-ins in diesem Zeitraum.</p>}
    </div>
  );
}
