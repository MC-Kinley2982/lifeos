import { useMemo, useState, type ReactNode } from 'react';
import { CalendarSync, Pencil, Thermometer, Zap } from 'lucide-react';
import { formatDateLong, getWeekday, WEEKDAY_SHORT } from '../../domain/time';
import type { DateKey, HrvStatus, LegsFeeling, TrainingIntensity, TrainingKind } from '../../domain/types';
import { evaluate, formatSleep, HRV_STATUS_LABELS, hrvBaseline, INTENSITY_LABELS, LIGHT_META, parseSleep, plannedFor, type CheckinValues } from '../../services/training/rules';
import { useAppStore } from '../../store/useAppStore';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { Segmented } from '../../ui/controls';
import { Field, TextInput } from '../../ui/fields';
import { Sheet } from '../../ui/Sheet';
import { toast } from '../../ui/toast';
import { useTrainingSync } from './useTrainingSync';

const INPUT =
  'h-11 w-full rounded-xl border border-line bg-surface px-3 text-base text-ink tabular placeholder:text-ink-faint transition-colors focus:border-violet-400/60 focus:outline-none focus:ring-2 focus:ring-violet-500/20';

/** Zahlenfeld, das leer bleiben darf (leer = nicht angegeben). */
function NumField({ label, value, onChange, placeholder, suffix, max, autoFocus }: {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  suffix?: string;
  max?: number;
  autoFocus?: boolean;
}) {
  return (
    <Field label={label}>
      <div className="relative">
        <input
          type="text"
          inputMode="numeric"
          enterKeyHint="next"
          autoFocus={autoFocus}
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 3);
            onChange(max !== undefined && Number(v) > max ? String(max) : v);
          }}
          className={cn(INPUT, suffix && 'pr-10')}
        />
        {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-ink-faint">{suffix}</span>}
      </div>
    </Field>
  );
}

function Chip({ active, onClick, children, tone }: { active: boolean; onClick: () => void; children: ReactNode; tone: 'red' | 'amber' }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors',
        active
          ? tone === 'red'
            ? 'border-red-400/50 bg-red-500/20 text-red-200'
            : 'border-amber-400/50 bg-amber-500/15 text-amber-200'
          : 'border-line bg-surface text-ink-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
const str = (n: number | undefined) => (n === undefined ? '' : String(n));

const INTENSITY_OPTIONS: Array<{ value: TrainingIntensity; label: string }> = [
  { value: 'hard', label: 'hart' },
  { value: 'medium', label: 'mittel' },
  { value: 'easy', label: 'locker' },
  { value: 'long', label: 'lang' },
  { value: 'rest', label: 'Ruhe' },
];

/** Check-in in ~20 Sekunden: Werte von der Garmin-Uhr abtippen, Ampel erscheint live unten. */
export function CheckinSheet({ date, onClose }: { date: DateKey; onClose: () => void }) {
  const settings = useAppStore((s) => s.settings.training);
  const history = useAppStore((s) => s.trainingCheckins);
  const save = useAppStore((s) => s.saveTrainingCheckin);
  const synced = useAppStore((s) => s.dailyStates[date]?.training);
  const sync = useTrainingSync(date);
  const existing = history.find((c) => c.date === date);
  const planned = plannedFor(settings, date, synced);

  const [readiness, setReadiness] = useState(str(existing?.readiness));
  const [hrv, setHrv] = useState(str(existing?.hrv));
  const [hrvAvg, setHrvAvg] = useState(str(existing?.hrvAvg));
  const [hrvStatus, setHrvStatus] = useState<HrvStatus | undefined>(existing?.hrvStatus);
  const [bodyBattery, setBodyBattery] = useState(str(existing?.bodyBattery));
  const [sleep, setSleep] = useState(formatSleep(existing?.sleepMin));
  const [sleepScore, setSleepScore] = useState(str(existing?.sleepScore));
  const [legs, setLegs] = useState<LegsFeeling>(existing?.legs ?? 'good');
  const [sick, setSick] = useState(existing?.sick ?? false);
  const [pain, setPain] = useState(existing?.pain ?? false);
  const [title, setTitle] = useState(existing?.plannedTitle ?? planned.title);
  const [intensity, setIntensity] = useState<TrainingIntensity>(existing?.plannedIntensity ?? planned.intensity);
  const [kind, setKind] = useState<TrainingKind>(existing?.plannedKind ?? planned.kind);
  const [note, setNote] = useState(existing?.note ?? '');
  const [editPlan, setEditPlan] = useState(false);

  const sleepMin = parseSleep(sleep);
  const sleepInvalid = sleep.trim() !== '' && sleepMin === undefined;
  const others = useMemo(() => history.filter((c) => c.date !== date), [history, date]);
  const autoAvg = hrvBaseline({ date, hrvAvg: undefined }, others);

  const values: CheckinValues | null =
    readiness === ''
      ? null
      : {
          date,
          readiness: Math.min(100, Number(readiness)),
          hrv: num(hrv),
          hrvAvg: num(hrvAvg),
          hrvStatus,
          bodyBattery: num(bodyBattery),
          sleepMin,
          sleepScore: num(sleepScore),
          legs,
          sick,
          pain,
          plannedTitle: title.trim() || planned.title,
          plannedIntensity: intensity,
          plannedKind: kind,
          note: note.trim() || undefined,
        };
  const verdict = values ? evaluate(values, others, settings) : null;
  const meta = verdict ? LIGHT_META[verdict.light] : null;

  const submit = () => {
    if (!values) return;
    save(values);
    toast(`Check-in gespeichert ${meta?.emoji ?? ''}`, 'success');
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      dismissOnBackdrop={false}
      title={existing ? 'Check-in bearbeiten' : 'Garmin-Check-in'}
      subtitle={formatDateLong(date)}
      footer={
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span
              className="h-4 w-4 shrink-0 rounded-full transition-colors"
              style={{ background: meta?.color ?? 'rgb(255 255 255 / 0.12)', boxShadow: meta ? `0 0 12px ${meta.color}` : undefined }}
            />
            <span className="truncate text-sm text-ink-muted">{meta ? <><b className="text-ink">{meta.label}</b> · {meta.short}</> : 'Bereitschaft eintragen'}</span>
          </div>
          <Button variant="primary" onClick={submit} disabled={!values || sleepInvalid}>
            Speichern
          </Button>
        </div>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <NumField label="Trainingsbereitschaft" value={readiness} onChange={setReadiness} placeholder="0–100" max={100} autoFocus={!existing} />
          <NumField label="Body Battery" value={bodyBattery} onChange={setBodyBattery} placeholder="0–100" max={100} />
          <NumField label="HRV letzte Nacht" value={hrv} onChange={setHrv} suffix="ms" />
          <NumField label="HRV 7-Tage-Ø" value={hrvAvg} onChange={setHrvAvg} suffix="ms" placeholder={autoAvg ? `auto ${autoAvg}` : 'optional'} />
          <Field label="Schlaf (h:mm)" hint={sleepInvalid ? 'z. B. 7:45' : undefined}>
            <input
              type="text"
              inputMode="decimal"
              enterKeyHint="next"
              value={sleep}
              placeholder="7:45"
              onChange={(e) => setSleep(e.target.value.slice(0, 6))}
              className={cn(INPUT, sleepInvalid && 'border-red-400/60')}
            />
          </Field>
          <NumField label="Sleep Score" value={sleepScore} onChange={setSleepScore} placeholder="0–100" max={100} />
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-muted">HRV-Status laut Uhr (optional)</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(HRV_STATUS_LABELS) as HrvStatus[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={hrvStatus === s}
                onClick={() => setHrvStatus((v) => (v === s ? undefined : s))}
                className={cn(
                  'h-9 rounded-xl border text-sm transition-colors',
                  hrvStatus === s ? 'border-violet-400/60 bg-violet-500/20 font-medium text-ink' : 'border-line bg-surface text-ink-muted hover:text-ink',
                )}
              >
                {HRV_STATUS_LABELS[s]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-muted">Beine</span>
          <Segmented
            value={legs}
            onChange={setLegs}
            options={[
              { value: 'good', label: 'Gut' },
              { value: 'ok', label: 'Geht so' },
              { value: 'heavy', label: 'Schwer' },
            ]}
            className="[&>button]:h-9"
          />
        </div>

        <div className="flex gap-2">
          <Chip active={sick} onClick={() => setSick((v) => !v)} tone="red">
            <Thermometer size={16} /> Krank
          </Chip>
          <Chip active={pain} onClick={() => setPain((v) => !v)} tone="red">
            <Zap size={16} /> Schmerzen
          </Chip>
        </div>

        <div className="rounded-2xl border border-line bg-surface/60 p-3">
          <p className="text-xs font-medium text-ink-muted">Training heute ({WEEKDAY_SHORT[getWeekday(date)]})</p>
          {!editPlan && (
            <p className="mt-0.5 text-sm">
              {title} <span className="text-ink-faint">· {INTENSITY_LABELS[intensity]}</span>
            </p>
          )}
          <div className="-ml-2 mt-1 flex flex-wrap items-center">
            <Button
              size="sm"
              variant="ghost"
              icon={CalendarSync}
              title="Mit Tagesplan synchronisieren"
              onClick={() => {
                const found = sync({ updateCheckin: false });
                setTitle(found.title);
                setIntensity(found.intensity);
                setKind(found.kind);
              }}
            >
              Aus Tagesplan holen
            </Button>
            {!editPlan && (
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditPlan(true)}>
                Ändern
              </Button>
            )}
          </div>
          {editPlan && (
            <div className="mt-2 space-y-2.5">
              <TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Was steht heute an?" />
              <Segmented value={intensity} onChange={setIntensity} options={INTENSITY_OPTIONS} size="sm" />
              <Segmented
                value={kind}
                onChange={setKind}
                options={[
                  { value: 'run', label: 'Laufen' },
                  { value: 'sport', label: 'Anderer Sport' },
                ]}
                size="sm"
              />
            </div>
          )}
        </div>

        <Field label="Notiz (optional)">
          <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="z. B. Wade etwas fest" />
        </Field>

        {verdict && (
          <div className="rounded-2xl border p-3 text-sm" style={{ borderColor: `${meta!.color}55`, background: `${meta!.color}14` }}>
            <p className="font-medium" style={{ color: meta!.color }}>
              {meta!.emoji} {verdict.advice}
            </p>
            {verdict.warnings.map((w) => (
              <p key={w} className="mt-1.5 font-medium text-ink">
                ⚠️ {w}
              </p>
            ))}
          </div>
        )}
        {/* Enter auf der Handy-Tastatur speichert */}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

