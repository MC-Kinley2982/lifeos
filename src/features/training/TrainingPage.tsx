import { useEffect, useMemo, useState } from 'react';
import { CalendarRange, CalendarSync, ClipboardCheck, History, Info, Pencil, TrendingUp } from 'lucide-react';
import { PATHS, replacePath } from '../../app/router';
import { addDays, formatDateLong, formatDateShort, getWeekday, toDateKey, WEEKDAY_SHORT } from '../../domain/time';
import type { DateKey, SyncedTraining, TrainingCheckin } from '../../domain/types';
import { daysUntil, evaluate, formatSleep, HRV_STATUS_LABELS, INTENSITY_LABELS, LIGHT_META, plannedFor, type HrvRange } from '../../services/training/rules';
import { useNow } from '../../store/hooks';
import { useAppStore } from '../../store/useAppStore';
import { Button } from '../../ui/Button';
import { Card, CardHeader, PageHeader } from '../../ui/Card';
import { cn } from '../../ui/cn';
import { Segmented } from '../../ui/controls';
import { CheckinSheet } from './CheckinSheet';
import { PlanSheet } from './PlanSheet';
import { TrendChart } from './TrendChart';
import { useTrainingSync } from './useTrainingSync';

/** So viele Tage zeigt „Letzte Tage“, ohne aufzuklappen. */
const LIST_SHOWN = 4;
const LEGS_LABEL = { good: 'gut', ok: 'geht so', heavy: 'schwer' } as const;

/** Kurz für die Liste: "Heute", "Gestern", sonst "Mo 14.12." */
function dayLabel(date: DateKey, today: DateKey): string {
  if (date === today) return 'Heute';
  if (date === addDays(today, -1)) return 'Gestern';
  return `${WEEKDAY_SHORT[getWeekday(date)]} ${formatDateShort(date)}`;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Woher das heutige Training kommt (Tagesplan oder Wochenplan) + Knopf "Synchronisieren". */
function SyncInfo({ synced, onSync }: { synced?: SyncedTraining; onSync: () => void }) {
  return (
    <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line bg-white/[0.03] px-3 py-2">
      <div className="min-w-0 text-xs text-ink-muted">
        {synced ? (
          <>
            <p>
              <span className="text-ink">Aus dem Tagesplan</span> · geprüft um {clock(synced.syncedAt)}
            </p>
            {synced.items.length > 0 && <p className="truncate text-ink-faint">{synced.items.join(' · ')}</p>}
          </>
        ) : (
          <p>Aus dem Wochenplan – Sync gleicht die ganze Woche mit Tagesplan und Routinen ab.</p>
        )}
      </div>
      <Button size="sm" variant="secondary" icon={CalendarSync} onClick={onSync} className="shrink-0">
        Sync
      </Button>
    </div>
  );
}

/** Ergebnis eines Check-ins: Ampel, Tipp zum geplanten Training, Warum, Hinweise. */
function VerdictCard({ checkin, history, range, onEdit, synced, onSync }: {
  range: HrvRange;
  checkin: TrainingCheckin;
  history: TrainingCheckin[];
  onEdit: () => void;
  synced?: SyncedTraining;
  onSync: () => void;
}) {
  const v = evaluate(checkin, history, range);
  const meta = LIGHT_META[v.light];
  return (
    <Card className="overflow-hidden" style={{ borderColor: `${meta.color}55`, background: `linear-gradient(135deg, ${meta.color}1f, transparent 60%), rgb(10 26 60 / 0.75)` }}>
      <div className="flex items-start gap-4">
        <span className="mt-1 h-12 w-12 shrink-0 rounded-full" style={{ background: meta.color, boxShadow: `0 0 28px ${meta.color}99` }} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Heute · {meta.label}</p>
          <p className="mt-1 text-xl font-semibold tracking-tight" style={{ color: meta.color }}>
            {meta.short}
          </p>
          <p className="mt-2 text-[15px] leading-snug">{v.advice}</p>
        </div>
      </div>
      {v.warnings.length > 0 && (
        <div className="mt-4 space-y-1.5 rounded-2xl border border-red-400/30 bg-red-500/10 p-3 text-sm font-medium text-red-100">
          {v.warnings.map((w) => (
            <p key={w}>⚠️ {w}</p>
          ))}
        </div>
      )}
      <div className="mt-4 rounded-2xl bg-black/15 p-3 text-sm">
        <p className="text-xs font-medium text-ink-muted">Geplant: {checkin.plannedTitle} · {INTENSITY_LABELS[checkin.plannedIntensity]}</p>
        <ul className="mt-2 space-y-1 text-ink-muted">
          {v.reasons.map((r) => (
            <li key={r} className="flex gap-2">
              <span style={{ color: meta.color }}>•</span>
              {r}
            </li>
          ))}
          {v.notes.map((n) => (
            <li key={n} className="flex gap-2">
              <span className="text-ink-faint">•</span>
              {n}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-ink-faint tabular">
          {[
            `Bereitschaft ${checkin.readiness}`,
            checkin.hrv && `HRV ${checkin.hrv} ms${v.hrvBaseline ? ` (Ø ${v.hrvBaseline})` : ''}`,
            checkin.hrvStatus && `Status ${HRV_STATUS_LABELS[checkin.hrvStatus].toLowerCase()}`,
            checkin.bodyBattery !== undefined && `Body Battery ${checkin.bodyBattery}`,
            checkin.sleepMin !== undefined && `Schlaf ${formatSleep(checkin.sleepMin)} h`,
            checkin.sleepScore !== undefined && `Sleep Score ${checkin.sleepScore}`,
            `Beine ${LEGS_LABEL[checkin.legs]}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <Button size="sm" variant="ghost" icon={Pencil} onClick={onEdit}>
          Bearbeiten
        </Button>
      </div>
      <SyncInfo synced={synced} onSync={onSync} />
    </Card>
  );
}

export function TrainingPage({ autoCheckin = false }: { autoCheckin?: boolean }) {
  const now = useNow();
  const today = toDateKey(now);
  const training = useAppStore((s) => s.settings.training);
  const checkins = useAppStore((s) => s.trainingCheckins);
  const [checkinDate, setCheckinDate] = useState<DateKey | null>(autoCheckin ? today : null);
  const [planOpen, setPlanOpen] = useState(false);
  const [weeks, setWeeks] = useState(8);
  const [showAll, setShowAll] = useState(false);

  // #/training?checkin=1 (von der Heute-Kachel) öffnet den Check-in direkt – danach die Adresse aufräumen.
  useEffect(() => {
    if (autoCheckin) replacePath(PATHS.training());
  }, [autoCheckin]);

  const todayCheckin = checkins.find((c) => c.date === today);
  const synced = useAppStore((s) => s.dailyStates[today]?.training);
  const sync = useTrainingSync(today);
  const dailyStates = useAppStore((s) => s.dailyStates);
  const planned = plannedFor(training, today, synced);
  const left = daysUntil(training.raceDate, today);
  const recent = useMemo(() => [...checkins].sort((a, b) => (a.date < b.date ? 1 : -1)), [checkins]);
  const shown = showAll ? recent : recent.slice(0, LIST_SHOWN);
  const counts = useMemo(() => {
    const c = { green: 0, yellow: 0, red: 0 };
    for (const x of recent.slice(0, 14)) c[evaluate(x, checkins, training).light]++;
    return c;
  }, [recent, checkins, training]);

  return (
    <div className="animate-fade-in space-y-4">
      <PageHeader
        title="Training"
        subtitle={
          training.raceDate && left !== undefined
            ? left > 0
              ? `${training.raceName || 'Wettkampf'} am ${formatDateLong(training.raceDate)} · noch ${left} ${left === 1 ? 'Tag' : 'Tage'}`
              : left === 0
                ? `${training.raceName || 'Wettkampf'} ist heute – viel Erfolg! 🏁`
                : `${training.raceName || 'Wettkampf'} war am ${formatDateShort(training.raceDate)}`
            : 'Garmin-Werte eintragen, Ampel bekommen'
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2 lg:items-start">
        <div className="space-y-4">
          {todayCheckin ? (
            <VerdictCard checkin={todayCheckin} history={checkins} range={training} onEdit={() => setCheckinDate(today)} synced={synced} onSync={() => sync()} />
          ) : (
            <Card>
              <p className="eyebrow">Heute · {WEEKDAY_SHORT[getWeekday(today)]}</p>
              <p className="mt-1 text-lg font-semibold tracking-tight">{planned.title}</p>
              <p className="text-sm text-ink-muted">Intensität: {INTENSITY_LABELS[planned.intensity]}</p>
              <SyncInfo synced={synced} onSync={() => sync()} />
              <Button variant="primary" size="lg" icon={ClipboardCheck} block className="mt-4" onClick={() => setCheckinDate(today)}>
                Check-in machen
              </Button>
              <p className="mt-2 text-center text-xs text-ink-faint">Werte von der Uhr abtippen – dauert ca. 20 Sekunden.</p>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Wochenplan"
              icon={CalendarRange}
              action={
                <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setPlanOpen(true)}>
                  Bearbeiten
                </Button>
              }
            />
            <ul className="space-y-0.5">
              {training.plan.map((p) => {
                // Der nächste Tag mit diesem Wochentag – dort kann "Sync" z. B. Ferien eingetragen haben.
                const date = addDays(today, (p.weekday - getWeekday(today) + 7) % 7);
                const d = plannedFor(training, date, dailyStates[date]?.training);
                return (
                  <li key={p.weekday} className={cn('flex items-center gap-3 rounded-xl px-2 py-1 text-sm', date === today && 'bg-white/[0.05]')}>
                    <span className="w-6 shrink-0 font-semibold text-ink-muted">{WEEKDAY_SHORT[p.weekday]}</span>
                    <span className={cn('min-w-0 flex-1 truncate', d.intensity === 'rest' && 'text-ink-faint')}>{d.intensity === 'rest' ? 'Ruhetag' : d.title}</span>
                    <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', INTENSITY_STYLE[d.intensity])}>{INTENSITY_LABELS[d.intensity]}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Verlauf"
              icon={TrendingUp}
              action={
                <Segmented
                  value={weeks}
                  onChange={setWeeks}
                  size="sm"
                  options={[
                    { value: 4, label: '4 W' },
                    { value: 8, label: '8 W' },
                    { value: 16, label: '16 W' },
                  ]}
                />
              }
            />
            <TrendChart checkins={checkins} today={today} weeks={weeks} range={training} />
          </Card>

          <Card>
            <CardHeader
              title="Letzte Tage"
              icon={History}
              subtitle={recent.length > 0 ? `Letzte 14 Check-ins: ${counts.green}× grün · ${counts.yellow}× gelb · ${counts.red}× rot` : undefined}
            />
            {recent.length === 0 ? (
              <p className="py-4 text-center text-sm text-ink-muted">Noch keine Check-ins. Der erste kommt heute!</p>
            ) : (
              <ul className="-mx-2">
                {shown.map((c) => {
                  const v = evaluate(c, checkins, training);
                  const meta = LIGHT_META[v.light];
                  return (
                    <li key={c.date}>
                      <button type="button" onClick={() => setCheckinDate(c.date)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-white/[0.03]">
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: meta.color, boxShadow: `0 0 8px ${meta.color}88` }} aria-label={meta.label} />
                        <span className="w-[4.75rem] shrink-0 text-sm font-medium whitespace-nowrap tabular">{dayLabel(c.date, today)}</span>
                        <span className="min-w-0 flex-1 truncate text-sm text-ink-muted">{c.plannedTitle}</span>
                        <span className="shrink-0 text-right text-xs text-ink-muted tabular">
                          <span className="text-ink">{c.readiness}</span>
                          {c.hrv ? ` · ${c.hrv} ms` : ''}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {recent.length > LIST_SHOWN && (
              <Button size="sm" variant="ghost" className="mt-2" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Weniger zeigen' : `Alle ${recent.length} zeigen`}
              </Button>
            )}
          </Card>

          <p className="flex gap-2 px-1 text-xs leading-relaxed text-ink-faint">
            <Info size={14} className="mt-0.5 shrink-0" />
            <span>
              Kein Arzt-Ersatz. Die Ampel kommt aus festen Regeln (keine KI): Rot bei Bereitschaft unter 25, Krankheit oder Schmerzen · Gelb bei 25–49, HRV-Status nicht ausgeglichen, HRV unter
              deinem Normalbereich (ohne Bereich: mehr als 10 % unter dem 7-Tage-Ø) oder schweren Beinen · sonst Grün. Im Zweifel lieber einen Tag mehr Pause.
            </span>
          </p>
        </div>
      </div>

      {checkinDate && <CheckinSheet key={checkinDate} date={checkinDate} onClose={() => setCheckinDate(null)} />}
      {planOpen && <PlanSheet onClose={() => setPlanOpen(false)} />}
    </div>
  );
}

const INTENSITY_STYLE = {
  hard: 'bg-red-500/15 text-red-200',
  medium: 'bg-amber-500/15 text-amber-200',
  easy: 'bg-emerald-500/15 text-emerald-200',
  long: 'bg-sky-500/15 text-sky-200',
  rest: 'bg-white/6 text-ink-muted',
} as const;
