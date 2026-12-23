import { useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { specialDayDraft, vacationDraft } from '../../../domain/factories';
import { mealSource, routineSource } from '../../../domain/sources';
import { diffDays, todayKey } from '../../../domain/time';
import type { SourceKey, Vacation } from '../../../domain/types';
import { isSourceActive } from '../../../services/planner/dayState';
import { useAppStore } from '../../../store/useAppStore';
import { Button } from '../../../ui/Button';
import { cn } from '../../../ui/cn';
import { Badge, DeleteButton, Toggle } from '../../../ui/controls';
import { DateInput, Field, TextInput } from '../../../ui/fields';
import { DayStateSelect } from '../../shared/selects';
import { ItemBox, SettingsGroup } from '../SettingsLayout';

/** „Was läuft in dieser Zeit?“ – Ausnahmen nur für diesen Zeitraum. */
function PeriodRules({ vacation }: { vacation: Vacation }) {
  const [open, setOpen] = useState(false);
  const routines = useAppStore((s) => s.routines);
  const meals = useAppStore((s) => s.settings.meals);
  const state = useAppStore((s) => s.settings.dayStates.find((d) => d.id === vacation.stateId));
  const update = useAppStore((s) => s.updateVacation);
  if (!state) return null;

  const rules = vacation.sourceRules ?? {};
  const sources = [
    ...routines.filter((r) => r.enabled).map((r) => ({ key: routineSource(r.id), label: r.name, color: r.color, categoryId: r.categoryId as string | undefined })),
    ...meals.filter((m) => m.enabled).map((m) => ({ key: mealSource(m.id), label: m.name, color: m.color, categoryId: undefined as string | undefined })),
  ];
  const active = (key: SourceKey, categoryId?: string) => (key in rules ? rules[key] : isSourceActive(state, key, categoryId));
  const paused = sources.filter((s) => !active(s.key, s.categoryId)).length;

  return (
    <div className="mt-3 rounded-xl border border-line">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm">
        <span>
          Was läuft in dieser Zeit?
          <span className="ml-2 text-xs text-ink-faint">{paused === 0 ? 'alles' : `${paused} pausiert`}</span>
        </span>
        <ChevronDown size={16} className={cn('shrink-0 text-ink-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="grid gap-x-6 gap-y-2 border-t border-line px-3 py-3 sm:grid-cols-2">
          {sources.map((s) => (
            <Toggle
              key={s.key}
              checked={active(s.key, s.categoryId)}
              onChange={(on) => update(vacation.id, { sourceRules: { ...rules, [s.key]: on } })}
              label={
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
                  {s.label}
                </span>
              }
            />
          ))}
          {sources.length === 0 && <p className="text-sm text-ink-muted">Noch keine Routinen.</p>}
        </div>
      )}
    </div>
  );
}

export function VacationSection() {
  const settings = useAppStore((s) => s.settings);
  const vacations = useAppStore((s) => s.vacations);
  const specialDays = useAppStore((s) => s.specialDays);
  const { addVacation, updateVacation, removeVacation, addSpecialDay, updateSpecialDay, removeSpecialDay } = useAppStore.getState();
  const today = todayKey();
  // Laufende und kommende zuerst nach Datum, Vergangenes ans Ende.
  const ordered = [...vacations].sort((a, b) => Number(a.endDate < today) - Number(b.endDate < today) || a.startDate.localeCompare(b.startDate));

  return (
    <div className="space-y-4">
      <SettingsGroup
        title="Urlaub & Ferien"
        description="Für einen Zeitraum gilt automatisch der gewählte Zustand. Ferien aus dem Google Kalender erscheinen hier von selbst. Je Zeitraum kannst du einstellen, was trotzdem läuft oder pausiert."
        action={<Button size="sm" icon={Plus} onClick={() => addVacation(vacationDraft(settings, today))}>Zeitraum</Button>}
      >
        <div className="space-y-3">
          {vacations.length === 0 && <p className="text-sm text-ink-muted">Kein Urlaub eingetragen.</p>}
          {ordered.map((v) => {
            const active = v.startDate <= today && today <= v.endDate;
            const invalid = v.endDate < v.startDate;
            return (
              <ItemBox key={v.id}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Bezeichnung">
                    <TextInput value={v.name} onChange={(e) => updateVacation(v.id, { name: e.target.value })} />
                  </Field>
                  <Field label="Zustand in diesem Zeitraum">
                    <DayStateSelect value={v.stateId} onChange={(id) => updateVacation(v.id, { stateId: id })} />
                  </Field>
                  <Field label="Von">
                    <DateInput value={v.startDate} onChange={(d) => d && updateVacation(v.id, { startDate: d, endDate: v.endDate < d ? d : v.endDate })} />
                  </Field>
                  <Field label="Bis">
                    <DateInput value={v.endDate} onChange={(d) => d && updateVacation(v.id, { endDate: d })} />
                  </Field>
                </div>
                <PeriodRules vacation={v} />
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {v.source === 'google' && <Badge color="#22d3ee">Aus Google Kalender</Badge>}
                    {active && <Badge color="#2dd4bf">Läuft gerade</Badge>}
                    {invalid ? <Badge color="#f87171">Ende liegt vor Beginn</Badge> : <Badge>{diffDays(v.startDate, v.endDate) + 1} Tage</Badge>}
                  </div>
                  {/* Aus Google erkannte Ferien kämen beim nächsten Abgleich wieder – dort ändern. */}
                  {v.source !== 'google' && <DeleteButton onConfirm={() => removeVacation(v.id)} />}
                </div>
              </ItemBox>
            );
          })}
        </div>
      </SettingsGroup>

      <SettingsGroup
        title="Besondere Tage"
        description="Einzelne Tage mit eigenem Zustand – z. B. Ausflug, Klassenfahrt-Tag oder Geburtstag."
        action={<Button size="sm" icon={Plus} onClick={() => addSpecialDay(specialDayDraft(settings, today))}>Tag</Button>}
      >
        <div className="space-y-3">
          {specialDays.length === 0 && <p className="text-sm text-ink-muted">Keine besonderen Tage.</p>}
          {specialDays.map((d) => (
            <ItemBox key={d.id}>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Bezeichnung">
                  <TextInput value={d.name} onChange={(e) => updateSpecialDay(d.id, { name: e.target.value })} placeholder="z. B. Wandertag" />
                </Field>
                <Field label="Datum">
                  <DateInput value={d.date} onChange={(v) => v && updateSpecialDay(d.id, { date: v })} />
                </Field>
                <Field label="Zustand">
                  <DayStateSelect value={d.stateId} onChange={(id) => updateSpecialDay(d.id, { stateId: id })} />
                </Field>
              </div>
              <div className="mt-2 flex justify-end">
                <DeleteButton onConfirm={() => removeSpecialDay(d.id)} />
              </div>
            </ItemBox>
          ))}
        </div>
      </SettingsGroup>

      <p className="px-1 text-xs text-ink-faint">
        Vorrang: Ein auf der Heute-Seite manuell gewählter Zustand gilt vor besonderen Tagen, diese gelten vor Urlaubszeiträumen.
      </p>
    </div>
  );
}
