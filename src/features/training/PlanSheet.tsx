import { useState } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import { defaultTrainingPlan } from '../../domain/defaults';
import { addDays, getWeekday, todayKey, WEEKDAY_LONG } from '../../domain/time';
import type { TrainingIntensity, TrainingKind, TrainingPlanDay, Weekday } from '../../domain/types';
import { REST_DAY } from '../../services/training/fromSchedule';
import { useAppStore } from '../../store/useAppStore';
import { Button } from '../../ui/Button';
import { Segmented } from '../../ui/controls';
import { DateInput, Field, TextInput } from '../../ui/fields';
import { Sheet } from '../../ui/Sheet';

/** Millisekunden, darf leer bleiben. */
function HrvInput({ value, onChange }: { value?: number; onChange: (v: number | undefined) => void }) {
  return <TextInput inputMode="numeric" value={value ?? ''} placeholder="–" onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 3)) || undefined)} />;
}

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
  const storeDay = useAppStore((s) => s.updateTrainingPlanDay);
  const setSynced = useAppStore((s) => s.setSyncedTraining);
  const [adding, setAdding] = useState<Weekday[]>([]);
  // Ein von Hand geänderter Tag gilt sofort: den gemerkten Stand aus dem Tagesplan verwerfen.
  const updateDay = (weekday: Weekday, patch: Partial<Omit<TrainingPlanDay, 'weekday'>>) => {
    storeDay(weekday, patch);
    const today = todayKey();
    for (let i = 0; i < 7; i++) {
      const date = addDays(today, i);
      if (getWeekday(date) === weekday) setSynced(date, null);
    }
  };
  const remove = (weekday: Weekday) => {
    updateDay(weekday, REST_DAY);
    setAdding((list) => list.filter((d) => d !== weekday));
  };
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
        <div className="grid grid-cols-2 gap-3">
          <Field label="HRV normal von (ms)">
            <HrvInput value={training.hrvLow} onChange={(hrvLow) => updateSettings({ hrvLow })} />
          </Field>
          <Field label="bis (ms)">
            <HrvInput value={training.hrvHigh} onChange={(hrvHigh) => updateSettings({ hrvHigh })} />
          </Field>
        </div>
        <p className="!mt-1.5 text-xs text-ink-faint">Dein Normalbereich laut Uhr. Liegt die HRV darunter, zeigt die Ampel mindestens Gelb.</p>
        {training.plan.map((d) =>
          d.intensity === 'rest' && !adding.includes(d.weekday) ? (
            <div key={d.weekday} className="!mt-2 flex items-center justify-between gap-2 rounded-2xl border border-line/60 px-3 py-1.5">
              <p className="text-xs text-ink-faint">
                <span className="font-semibold text-ink-muted">{WEEKDAY_LONG[d.weekday]}</span> · {d.title || 'Ruhetag'}
              </p>
              <Button
                variant="ghost"
                size="sm"
                icon={Plus}
                onClick={() => {
                  setAdding((list) => [...list, d.weekday]);
                  updateDay(d.weekday, { title: '', intensity: 'medium' });
                }}
              >
                Training
              </Button>
            </div>
          ) : (
            <div key={d.weekday} className="rounded-2xl border border-line bg-surface/60 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-ink-muted">{WEEKDAY_LONG[d.weekday]}</p>
                <button
                  type="button"
                  onClick={() => remove(d.weekday)}
                  title="Training löschen"
                  aria-label={`Training am ${WEEKDAY_LONG[d.weekday]} löschen`}
                  className="-m-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-red-500/15 hover:text-red-200"
                >
                  <X size={16} />
                </button>
              </div>
              <TextInput value={d.title} onChange={(e) => updateDay(d.weekday, { title: e.target.value })} placeholder="z. B. Lauf, Fußball" />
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
          ),
        )}
      </div>
    </Sheet>
  );
}
