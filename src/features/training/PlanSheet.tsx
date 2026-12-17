import { RotateCcw } from 'lucide-react';
import { defaultTrainingPlan } from '../../domain/defaults';
import { WEEKDAY_LONG } from '../../domain/time';
import type { TrainingIntensity, TrainingKind } from '../../domain/types';
import { useAppStore } from '../../store/useAppStore';
import { Button } from '../../ui/Button';
import { Segmented } from '../../ui/controls';
import { DateInput, Field, TextInput } from '../../ui/fields';
import { Sheet } from '../../ui/Sheet';

const INTENSITY_OPTIONS: Array<{ value: TrainingIntensity; label: string }> = [
  { value: 'hard', label: 'hart' },
  { value: 'medium', label: 'mittel' },
  { value: 'easy', label: 'locker' },
  { value: 'long', label: 'lang' },
  { value: 'rest', label: 'Ruhe' },
];

/** Wochenplan und Wettkampf bearbeiten – Änderungen werden sofort gespeichert. */
export function PlanSheet({ onClose }: { onClose: () => void }) {
  const training = useAppStore((s) => s.settings.training);
  const updateDay = useAppStore((s) => s.updateTrainingPlanDay);
  const updateSettings = useAppStore((s) => s.updateTrainingSettings);

  return (
    <Sheet
      open
      onClose={onClose}
      title="Wochenplan"
      subtitle="Wird beim Check-in vorausgefüllt"
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => updateSettings({ plan: defaultTrainingPlan() })}>
            Standard
          </Button>
          <Button variant="primary" onClick={onClose}>
            Fertig
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Wettkampf">
            <TextInput value={training.raceName} onChange={(e) => updateSettings({ raceName: e.target.value })} placeholder="Halbmarathon" />
          </Field>
          <Field label="Datum">
            <DateInput value={training.raceDate ?? ''} onChange={(v) => updateSettings({ raceDate: v || undefined })} />
          </Field>
        </div>
        {training.plan.map((d) => (
          <div key={d.weekday} className="rounded-2xl border border-line bg-surface/60 p-3">
            <p className="mb-2 text-xs font-semibold text-ink-muted">{WEEKDAY_LONG[d.weekday]}</p>
            <TextInput value={d.title} onChange={(e) => updateDay(d.weekday, { title: e.target.value })} placeholder="z. B. Lauf, Fußball, Ruhetag" />
            <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
              <Segmented value={d.intensity} onChange={(intensity) => updateDay(d.weekday, { intensity })} options={INTENSITY_OPTIONS} size="sm" />
              <Segmented<TrainingKind>
                value={d.kind}
                onChange={(kind) => updateDay(d.weekday, { kind })}
                options={[
                  { value: 'run', label: 'Laufen' },
                  { value: 'sport', label: 'Sport' },
                ]}
                size="sm"
              />
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
