import { useMemo } from 'react';
import { diffDays, formatDuration } from '../../domain/time';
import type { DateKey } from '../../domain/types';
import { upcomingExams } from '../../services/school/exams';
import { subjectById, subjectLabel } from '../../services/school/timetable';
import { usePlannerData } from '../../store/hooks';
import { useAppStore } from '../../store/useAppStore';
import { Card } from '../../ui/Card';

function greeting(hour: number): string {
  if (hour < 5) return 'Gute Nacht';
  if (hour < 11) return 'Guten Morgen';
  if (hour < 17) return 'Hallo';
  if (hour < 22) return 'Guten Abend';
  return 'Gute Nacht';
}

/** Briefing-Zeile: Begrüßung + das Wichtigste (nächster Test, freie Zeit) + „Einplanen“. */
export function Briefing({ today, now, freeMin, onPlan, className }: { today: DateKey; now: Date; freeMin: number; onPlan: () => void; className?: string }) {
  const name = useAppStore((s) => s.settings.profile.name);
  const data = usePlannerData();
  const exam = useMemo(() => upcomingExams(data, today, 14)[0], [data, today]);
  const parts: string[] = [];
  if (exam) {
    const days = diffDays(today, exam.date);
    const subject = subjectLabel(subjectById(data, exam.subjectId)).name;
    parts.push(`${subject}-${exam.title} ${days === 0 ? 'heute' : days === 1 ? 'morgen' : `in ${days} Tagen`}`);
  }
  parts.push(freeMin > 0 ? `noch ${formatDuration(freeMin)} frei heute` : 'heute ist alles verplant');
  const text = parts.join(' – ');

  return (
    <Card className={`!py-3 sm:!py-3.5 ${className ?? ''}`}>
      <div className="flex items-center gap-3">
        <span className="h-2 w-2 shrink-0 rounded-full bg-accent-soft shadow-[0_0_10px_var(--color-accent-soft)]" />
        <p className="min-w-0 flex-1 text-sm text-ink-muted">
          <span className="font-semibold text-ink">{greeting(now.getHours())}{name ? `, ${name}` : ''}. </span>
          {text}
        </p>
        {freeMin >= 30 && (
          <button type="button" onClick={onPlan} className="h-9 shrink-0 rounded-xl bg-accent-soft px-3.5 text-sm font-semibold text-slate-950 transition active:scale-95 hover:brightness-110">
            Einplanen
          </button>
        )}
      </div>
    </Card>
  );
}
