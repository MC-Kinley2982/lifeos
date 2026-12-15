import { useMemo } from 'react';
import { toHHMM } from '../../domain/time';
import type { DaySchedule } from '../../domain/types';
import { stripItems } from '../../services/planner/nowInfo';
import { Card } from '../../ui/Card';
import { alpha } from '../../ui/cn';

const LANE_H = 30;

/** „Dein Tag“: der ganze Tag als waagerechte Leiste aus Pillen, mit Marke für jetzt. */
export function DayStrip({ schedule, nowMin, isToday, className }: { schedule: DaySchedule; nowMin: number; isToday: boolean; className?: string }) {
  const { items, lanes } = useMemo(() => stripItems(schedule), [schedule]);
  const from = Math.floor(Math.min(schedule.awake.start, ...items.map((i) => i.block.start)) / 60) * 60;
  const to = Math.ceil(Math.max(schedule.awake.end, ...items.map((i) => i.block.end)) / 60) * 60;
  const span = Math.max(60, to - from);
  const pct = (m: number) => ((m - from) / span) * 100;
  const step = span > 12 * 60 ? 3 : 2;
  const ticks: number[] = [];
  for (let m = Math.ceil(from / 60 / step) * step * 60; m <= to; m += step * 60) ticks.push(m);
  const nowInRange = isToday && nowMin >= from && nowMin <= to;

  return (
    <Card className={className}>
      <p className="eyebrow mb-3">Dein Tag</p>
      {items.length === 0 ? (
        <p className="text-sm text-ink-muted">Für diesen Tag ist noch nichts eingetragen.</p>
      ) : (
        <>
          <div className="relative" style={{ height: lanes * LANE_H }}>
            {ticks.map((m) => (
              <span key={m} className="absolute inset-y-0 w-px bg-line" style={{ left: `${pct(m)}%` }} />
            ))}
            {items.map(({ block, lane }) => {
              const left = pct(block.start);
              const width = Math.max(1.6, pct(block.end) - left);
              return (
                <div
                  key={block.id}
                  title={`${block.title} · ${toHHMM(block.start)}–${toHHMM(block.end)}`}
                  className="absolute flex items-center overflow-hidden rounded-full border px-2 text-[11px] font-semibold"
                  style={{ left: `${left}%`, width: `${Math.min(width, 100 - left)}%`, top: lane * LANE_H, height: LANE_H - 4, background: alpha(block.color, block.done ? 0.1 : 0.22), borderColor: alpha(block.color, 0.6), opacity: isToday && block.end <= nowMin ? 0.55 : 1 }}
                >
                  <span className="truncate">{block.title}</span>
                </div>
              );
            })}
            {nowInRange && <span className="pointer-events-none absolute -inset-y-1 w-0.5 rounded bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]" style={{ left: `${pct(nowMin)}%` }} />}
          </div>
          <div className="relative mt-1.5 h-4 text-[10px] text-ink-faint tabular">
            {ticks.map((m, i) => (
              <span key={m} className="absolute" style={{ left: `${pct(m)}%`, transform: i === 0 ? 'none' : i === ticks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>
                {String(m / 60).padStart(2, '0')}:00
              </span>
            ))}
            {nowInRange && (
              <span className="absolute font-medium text-ink" style={{ left: `${pct(nowMin)}%`, top: 0, transform: `translateX(${pct(nowMin) > 85 ? '-100%' : '-50%'})`, display: ticks.some((m) => Math.abs(m - nowMin) < 90) ? 'none' : 'block' }}>
                jetzt {toHHMM(nowMin)}
              </span>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
