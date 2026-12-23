import { Sparkles } from 'lucide-react';
import { formatDuration, toHHMM } from '../../domain/time';
import type { DaySchedule } from '../../domain/types';
import { nowInfo } from '../../services/planner/nowInfo';
import { Card } from '../../ui/Card';

/** Ring mit Restzeit in der Mitte (Minuten-Ring der „Jetzt“-Karte). */
function MinuteRing({ fraction, minutes, color }: { fraction: number; minutes: number; color: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <div className="now-ring relative h-28 w-28 shrink-0 sm:h-36 sm:w-36">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgb(94 200 255 / 0.12)" strokeWidth="9" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} style={{ transition: 'stroke-dasharray 0.6s ease' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {minutes >= 100 ? (
          <>
            <span className="text-3xl font-semibold tracking-tight tabular sm:text-4xl">{`${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`}</span>
            <span className="text-[11px] text-ink-muted">Std. übrig</span>
          </>
        ) : (
          <>
            <span className="text-4xl font-semibold tracking-tight tabular sm:text-[42px]">{minutes}</span>
            <span className="text-[11px] text-ink-muted">Minuten übrig</span>
          </>
        )}
      </div>
    </div>
  );
}

/** „Jetzt“: was läuft gerade (oder: wie lange noch frei), was kommt danach – plus Hilfe-Knopf. */
export function NowCard({ schedule, nowMin, onWhatNow, className }: { schedule: DaySchedule; nowMin: number; onWhatNow: () => void; className?: string }) {
  const info = nowInfo(schedule, nowMin);
  const { current, next } = info;
  const running = !!current;
  const minutes = running ? info.remainingMin : info.freeUntilMin;
  const fraction = running ? info.remainingMin / Math.max(1, info.totalMin) : Math.min(1, info.freeUntilMin / 180);
  const color = running ? 'var(--color-teal)' : 'var(--color-accent-soft)';

  return (
    <Card className={`relative overflow-hidden bg-gradient-to-br from-surface-2/90 via-surface/80 to-surface/70 ${className ?? ''}`}>
      <div className="flex items-center gap-4 sm:gap-6">
        <MinuteRing fraction={fraction} minutes={minutes} color={color} />
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Jetzt</p>
          <h2 className="mt-1 line-clamp-2 text-2xl leading-tight font-bold tracking-tight break-words sm:text-4xl">{current ? current.title : 'Gerade frei'}</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {current
              ? `bis ${toHHMM(current.end)}${next ? ` · danach ${next.title}` : ''}`
              : next
                ? `${formatDuration(info.freeUntilMin)} bis ${next.title} (${toHHMM(next.start)})`
                : 'Für heute ist nichts mehr geplant'}
            {info.freeLeftMin > 0 && <span className="text-ink-faint"> · frei heute {formatDuration(info.freeLeftMin)}</span>}
          </p>
          <button
            type="button"
            onClick={onWhatNow}
            className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl border border-line-strong bg-white/[0.04] px-3.5 text-sm font-medium text-ink transition-colors hover:bg-white/[0.09] active:scale-[0.98]"
          >
            <Sparkles size={15} className="text-accent-soft" /> Was soll ich jetzt machen?
          </button>
        </div>
      </div>
    </Card>
  );
}
