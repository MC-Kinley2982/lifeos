import { toHHMM } from '../../domain/time';
import type { DaySchedule } from '../../domain/types';
import { stripItems } from '../../services/planner/nowInfo';
import { cn } from '../../ui/cn';

/** So viele Einträge passen ohne Scrollen; vom Vergangenen bleiben die letzten zwei stehen. */
const MAX_ROWS = 11;
const PAST_ROWS = 2;

function NowLine({ nowMin }: { nowMin: number }) {
  return (
    <li className="flex items-center gap-2 py-1" aria-label={`Jetzt ist es ${toHHMM(nowMin)}`}>
      <span className="w-11 shrink-0 text-xs font-semibold text-accent-soft tabular">{toHHMM(nowMin)}</span>
      <span className="h-2 w-2 shrink-0 rounded-full bg-accent-soft shadow-[0_0_10px_var(--color-accent-soft)]" />
      <span className="h-0.5 flex-1 rounded bg-accent-soft/80" />
    </li>
  );
}

/** „Dein Tag“ untereinander: Zeiten, Farbstriche und ein Strich, wo du gerade bist. */
export function DayList({ schedule, nowMin, isToday }: { schedule: DaySchedule; nowMin: number; isToday: boolean }) {
  const blocks = stripItems(schedule).items.map((i) => i.block);
  const past = isToday ? blocks.filter((b) => b.end <= nowMin) : [];
  const rest = blocks.slice(past.length ? blocks.indexOf(past[past.length - 1]) + 1 : 0);
  const shown = [...past.slice(-PAST_ROWS), ...rest].slice(0, MAX_ROWS);
  const nowAt = isToday ? shown.findIndex((b) => b.start > nowMin) : -1;

  return (
    <div>
      <p className="eyebrow mb-3">Dein Tag</p>
      {shown.length === 0 && <p className="text-sm text-ink-muted">Für diesen Tag ist nichts eingetragen.</p>}
      <ul>
        {shown.map((b, i) => {
          const running = isToday && b.start <= nowMin && b.end > nowMin;
          return [
            i === nowAt && <NowLine key="now" nowMin={nowMin} />,
            <li key={b.id} className={cn('flex gap-3 py-1.5 text-sm', isToday && b.end <= nowMin && 'opacity-45')}>
              <span className={cn('w-11 shrink-0 tabular', running ? 'font-semibold text-accent-soft' : 'text-ink-muted')}>{toHHMM(b.start)}</span>
              <span className={cn('w-[3px] shrink-0 rounded-full', running && 'w-1.5')} style={{ background: b.color }} />
              <span className={cn('min-w-0 truncate', running && 'font-semibold')}>{b.title}</span>
            </li>,
          ];
        })}
        {isToday && shown.length > 0 && nowAt === -1 && <NowLine nowMin={nowMin} />}
      </ul>
    </div>
  );
}
