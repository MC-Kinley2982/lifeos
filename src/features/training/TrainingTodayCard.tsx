import { ClipboardCheck } from 'lucide-react';
import { hrefFor, PATHS } from '../../app/router';
import type { DateKey } from '../../domain/types';
import { evaluate, INTENSITY_LABELS, LIGHT_META, plannedFor } from '../../services/training/rules';
import { useAppStore } from '../../store/useAppStore';
import { Card } from '../../ui/Card';
import { useWidgetLevel } from '../today/widgets/WidgetLevel';

/** Heute-Kachel „Training“: Ampel + Tipp, wenn der Check-in da ist – sonst geplantes Training und „Check-in machen“. */
export function TrainingTodayCard({ today }: { today: DateKey }) {
  const training = useAppStore((s) => s.settings.training);
  const checkins = useAppStore((s) => s.trainingCheckins);
  const level = useWidgetLevel();
  const checkin = checkins.find((c) => c.date === today);
  const planned = plannedFor(training, today);

  if (!checkin) {
    return (
      <Card>
        <a href={hrefFor(PATHS.training())} className="block min-w-0">
          <p className="eyebrow">Training</p>
          <p className="mt-2 truncate font-semibold tracking-tight">{planned.title}</p>
          <p className="text-xs text-ink-muted">Intensität: {INTENSITY_LABELS[planned.intensity]}</p>
        </a>
        <a
          href={hrefFor(PATHS.training(true))}
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-cyan-300 to-teal-300 px-4 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-900/30 transition active:scale-95 hover:brightness-110"
        >
          <ClipboardCheck size={16} /> Check-in machen
        </a>
      </Card>
    );
  }

  const v = evaluate(checkin, checkins);
  const meta = LIGHT_META[v.light];
  return (
    <Card style={{ borderColor: `${meta.color}55` }}>
      <a href={hrefFor(PATHS.training())} className="block">
        <p className="eyebrow">Training</p>
        <div className="mt-2 flex items-center gap-3">
          <span className="h-8 w-8 shrink-0 rounded-full" style={{ background: meta.color, boxShadow: `0 0 18px ${meta.color}99` }} aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold tracking-tight" style={{ color: meta.color }}>
              {meta.short}
            </p>
            <p className="truncate text-xs text-ink-muted">{checkin.plannedTitle}</p>
          </div>
        </div>
        {level > 1 && <p className="mt-3 text-sm leading-snug">{v.advice}</p>}
        {v.warnings.length > 0 && <p className="mt-2 text-sm font-medium text-red-200">⚠️ {v.warnings[0]}</p>}
        {level === 3 && (
          <p className="mt-2 text-xs text-ink-faint tabular">
            Bereitschaft {checkin.readiness}
            {checkin.hrv ? ` · HRV ${checkin.hrv} ms` : ''}
            {checkin.bodyBattery !== undefined ? ` · Body Battery ${checkin.bodyBattery}` : ''}
          </p>
        )}
      </a>
    </Card>
  );
}
