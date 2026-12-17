import { useEffect, useMemo, useState } from 'react';
import { formatDateShort, minutesSinceMidnight, toDateKey } from '../../domain/time';
import type { DateKey, Exam, Homework, ID, Task } from '../../domain/types';
import { useDaySchedule, useEnergy, useGoalProgress, useNow } from '../../store/hooks';
import type { BlockOwner } from '../../store/types';
import { useAppStore } from '../../store/useAppStore';
import { alpha } from '../../ui/cn';
import { DynamicIcon } from '../../ui/icons';
import { AutoPlanSheet } from '../planning/AutoPlanSheet';
import { BlockEditSheet } from '../school/BlockEditSheet';
import { ExamForm } from '../school/ExamForm';
import { HomeworkCaptureSheet } from '../school/HomeworkCaptureSheet';
import { HomeworkForm } from '../school/HomeworkForm';
import { SchoolTodayCard } from '../school/SchoolTodayCard';
import { TaskForm } from '../tasks/TaskForm';
import { TodayTodosCard } from '../todos/TodayTodosCard';
import { TrainingTodayCard } from '../training/TrainingTodayCard';
import { VocabTodayCard } from '../vocab/VocabTodayCard';
import { insertWidget, normalizeLayout } from '../../services/widgets/layout';
import { useCloud } from '../../store/cloud';
import { Briefing } from './Briefing';
import { CaptureBar } from './CaptureBar';
import { DayHeader, DayStats } from './DayHeader';
import { DayStrip } from './DayStrip';
import { DayStateSheet } from './DayStateSheet';
import { EnergySheet } from './EnergySheet';
import { FreeTimeCard } from './FreeTimeCard';
import { GoalRings } from './GoalRings';
import { NowCard } from './NowCard';
import { Timeline } from './Timeline';
import { TodayTasks } from './TodayTasks';
import { WhatNowSheet } from './WhatNowSheet';
import { WidgetGrid } from './widgets/WidgetGrid';

type SheetKind = 'now' | 'plan' | 'state' | 'energy' | null;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function TodayPage({ dateParam }: { dateParam?: string }) {
  const now = useNow();
  const today = toDateKey(now);
  const date: DateKey = dateParam && DATE_RE.test(dateParam) ? dateParam : today;
  const isToday = date === today;
  const nowMin = minutesSinceMidnight(now);

  const schedule = useDaySchedule(date);
  const energy = useEnergy(date, now);
  const allGoals = useAppStore((s) => s.goals);
  const goals = useMemo(() => allGoals.filter((g) => g.active), [allGoals]);
  const progress = useGoalProgress(date, now);
  const storedLayout = useAppStore((s) => s.settings.ui.todayWidgets);
  const layout = useMemo(() => normalizeLayout(storedLayout), [storedLayout]);
  const updateUi = useAppStore((s) => s.updateUi);
  const vacation = useAppStore((s) => s.vacations.find((v) => v.startDate <= date && date <= v.endDate));
  const trainingWidgetAdded = useAppStore((s) => !!s.settings.training.widgetAdded);
  const updateTrainingSettings = useAppStore((s) => s.updateTrainingSettings);
  const cloudReady = useCloud((s) => s.ready && !s.linkDecision);

  // Neue Training-Kachel einmalig auch in eine selbst angepasste Anordnung legen (danach entscheidest du selbst).
  // Erst nach dem Cloud-Abgleich, damit keine älteren Einstellungen die aus der Cloud überschreiben.
  useEffect(() => {
    if (!cloudReady || trainingWidgetAdded) return;
    if (storedLayout) updateUi({ todayWidgets: insertWidget(normalizeLayout(storedLayout), 'training', ['now', 'briefing']) });
    updateTrainingSettings({ widgetAdded: true });
  }, [cloudReady, trainingWidgetAdded, storedLayout, updateUi, updateTrainingSettings]);

  const [sheet, setSheet] = useState<SheetKind>(null);
  const [editing, setEditing] = useState<Task | null>(null);
  const [school, setSchool] = useState<
    | { kind: 'block'; owner: BlockOwner; blockId: ID }
    | { kind: 'capture' }
    | { kind: 'homework'; hw: Homework }
    | { kind: 'exam'; exam: Exam }
    | null
  >(null);

  const fromMinute = isToday ? nowMin : 0;
  const freeMin = schedule.freeSlots.reduce((sum, s) => sum + Math.max(0, s.end - Math.max(s.start, fromMinute)), 0);
  const state = schedule.dayState;
  const showBanner = state.origin !== 'default' && !state.definition.builtIn;

  const shownFree = date < today ? 0 : freeMin;

  return (
    <div className="animate-fade-in">
      <DayHeader date={date} today={today} />

      {/* Anpassbares Raster: Reihenfolge, Breite und Auswahl der Widgets stellst du selbst ein (siehe WidgetGrid). */}
      <WidgetGrid
        layout={layout}
        onChange={(todayWidgets) => updateUi({ todayWidgets })}
        leading={
          showBanner ? (
            <div
              className="flex animate-slide-up items-start gap-3 rounded-3xl border p-4 lg:col-span-6"
              style={{ background: alpha(state.definition.color, 0.1), borderColor: alpha(state.definition.color, 0.3) }}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: alpha(state.definition.color, 0.18) }}>
                <DynamicIcon name={state.definition.icon} size={20} color={state.definition.color} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold" style={{ color: state.definition.color }}>
                  {state.definition.name}
                  {state.label ? ` · ${state.label}` : ''}
                  {state.origin === 'vacation' && vacation ? ` (${formatDateShort(vacation.startDate)}–${formatDateShort(vacation.endDate)})` : ''}
                </p>
                <p className="mt-0.5 text-sm text-ink-muted">
                  {state.definition.message ?? 'Für diesen Tag gelten besondere Regeln.'}
                  {schedule.inactive.length > 0 && ` Pausiert: ${[...new Set(schedule.inactive.map((i) => i.title))].join(', ')}.`}
                </p>
              </div>
            </div>
          ) : null
        }
        render={(id) => {
          switch (id) {
            case 'briefing':
              return isToday ? <Briefing today={today} now={now} freeMin={freeMin} onPlan={() => setSheet('plan')} /> : null;
            case 'now':
              return isToday ? <NowCard schedule={schedule} nowMin={nowMin} onWhatNow={() => setSheet('now')} /> : null;
            case 'todos':
              return <TodayTodosCard date={date} today={today} />;
            case 'vocab':
              return isToday ? <VocabTodayCard today={today} /> : null;
            case 'training':
              return isToday ? <TrainingTodayCard today={today} /> : null;
            case 'goals':
              return <GoalRings goals={goals} progress={progress} freeMin={shownFree} freeLabel={isToday ? 'frei heute' : 'frei'} />;
            case 'tasks':
              return <TodayTasks date={date} today={today} onOpenTask={setEditing} />;
            case 'school':
              return (
                <SchoolTodayCard
                  date={date}
                  now={now}
                  schedule={schedule}
                  onCapture={() => setSchool({ kind: 'capture' })}
                  onOpenHomework={(hw) => setSchool({ kind: 'homework', hw })}
                  onOpenExam={(exam) => setSchool({ kind: 'exam', exam })}
                />
              );
            case 'strip':
              return <DayStrip schedule={schedule} nowMin={nowMin} isToday={isToday} />;
            case 'stats':
              return <DayStats date={date} today={today} schedule={schedule} energy={energy} freeMin={shownFree} onOpenState={() => setSheet('state')} onOpenEnergy={() => setSheet('energy')} />;
            case 'timeline':
              return (
                <Timeline
                  schedule={schedule}
                  date={date}
                  today={today}
                  nowMin={nowMin}
                  onPlan={() => setSheet('plan')}
                  onOpenTask={setEditing}
                  onOpenBlock={(owner, blockId) => setSchool({ kind: 'block', owner, blockId })}
                />
              );
            case 'free':
              return <FreeTimeCard schedule={schedule} fromMinute={fromMinute} editable={date >= today} onPlan={() => setSheet('plan')} />;
          }
        }}
      />

      {date >= today && <div className="h-16" aria-hidden="true" />}
      {date >= today && <CaptureBar date={date} today={today} />}

      {sheet === 'now' && <WhatNowSheet onClose={() => setSheet(null)} />}
      {sheet === 'plan' && <AutoPlanSheet dates={[date]} title="Tag automatisch planen" defaultIncludeGoals={false} onClose={() => setSheet(null)} />}
      {sheet === 'state' && <DayStateSheet date={date} onClose={() => setSheet(null)} />}
      {sheet === 'energy' && <EnergySheet date={date} energy={energy} onClose={() => setSheet(null)} />}
      {editing && <TaskForm task={editing} onClose={() => setEditing(null)} />}
      {school?.kind === 'block' && <BlockEditSheet owner={school.owner} blockId={school.blockId} onClose={() => setSchool(null)} />}
      {school?.kind === 'capture' && <HomeworkCaptureSheet mode="manual" date={date} onClose={() => setSchool(null)} />}
      {school?.kind === 'homework' && <HomeworkForm homework={school.hw} onClose={() => setSchool(null)} />}
      {school?.kind === 'exam' && <ExamForm exam={school.exam} onClose={() => setSchool(null)} />}
    </div>
  );
}
