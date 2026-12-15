import { Target } from 'lucide-react';
import { hrefFor, PATHS } from '../../app/router';
import { formatHoursClock } from '../../domain/time';
import type { Goal, ID } from '../../domain/types';
import type { GoalProgress } from '../../services/planner';
import { Card } from '../../ui/Card';

const MAX_RINGS = 4;

/** Wochenziele als ineinanderliegende Ringe, in der Mitte die noch freie Zeit des Tages. */
export function GoalRings({ goals, progress, freeMin, freeLabel, className }: { goals: Goal[]; progress: Record<ID, GoalProgress>; freeMin: number; freeLabel: string; className?: string }) {
  const shown = goals.slice(0, MAX_RINGS);
  const size = 140;
  const stroke = 9;
  const gap = 4;

  return (
    <Card className={className}>
      <div className="mb-3 flex items-center justify-between">
        <p className="eyebrow">Wochenziele</p>
        <a href={hrefFor(PATHS.goals)} className="text-xs text-accent-soft hover:underline">Alle</a>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" aria-hidden="true">
            {shown.length === 0 && <circle cx={size / 2} cy={size / 2} r={size / 2 - stroke} fill="none" stroke="rgb(94 200 255 / 0.14)" strokeWidth={stroke} />}
            {shown.map((g, i) => {
              const r = size / 2 - stroke / 2 - i * (stroke + gap) - 2;
              const c = 2 * Math.PI * r;
              const p = progress[g.id];
              const done = g.target.minutes ? Math.min(1, (p?.doneMin ?? 0) / g.target.minutes) : 0;
              const planned = g.target.minutes ? Math.min(1 - done, (p?.plannedMin ?? 0) / g.target.minutes) : 0;
              return (
                <g key={g.id}>
                  <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={g.color} strokeOpacity="0.16" strokeWidth={stroke} />
                  {planned > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={g.color} strokeOpacity="0.4" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * (done + planned)} ${c}`} />}
                  {done > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={g.color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * done} ${c}`} />}
                </g>
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-2xl font-semibold tracking-tight tabular">{formatHoursClock(freeMin)}</span>
            <span className="text-[10px] text-ink-muted">{freeLabel}</span>
          </div>
        </div>
        <ul className="min-w-[9rem] flex-1 space-y-1.5 text-sm">
          {shown.map((g) => {
            const p = progress[g.id];
            return (
              <li key={g.id} className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: g.color }} />
                  <span className="truncate">{g.title}</span>
                </span>
                <span className="shrink-0 text-xs text-ink-muted tabular">
                  {formatHoursClock(p?.doneMin ?? 0)} / {formatHoursClock(g.target.minutes)} h
                </span>
              </li>
            );
          })}
          {goals.length > MAX_RINGS && <li className="text-xs text-ink-faint">+ {goals.length - MAX_RINGS} weitere in „Ziele“</li>}
          {shown.length === 0 && (
            <li className="flex items-start gap-2 text-xs text-ink-muted">
              <Target size={14} className="mt-0.5 shrink-0" />
              <span>Noch keine Ziele. <a href={hrefFor(PATHS.goals)} className="text-accent-soft hover:underline">Ziel anlegen</a>, z. B. „3 h Blender pro Woche“.</span>
            </li>
          )}
        </ul>
      </div>
    </Card>
  );
}
