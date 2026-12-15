import { useMemo, useState } from 'react';
import { formatDateShort, minutesSinceMidnight, toDateKey } from '../../domain/time';
import type { DateKey, Exam, Homework, ID, Task } from '../../domain/types';
import { useDaySchedule, useEnergy, useGoalProgress, useNow } from '../../store/hooks';
import type { BlockOwner } from '../../store/types';
import { useAppStore } from '../../store/useAppStore';
import { alpha, cn } from '../../ui/cn';
import { DynamicIcon } from '../../ui/icons';
import { AutoPlanSheet } from '../planning/AutoPlanSheet';
import { BlockEditSheet } from '../school/BlockEditSheet';
import { ExamForm } from '../school/ExamForm';
import { HomeworkCaptureSheet } from '../school/HomeworkCaptureSheet';
import { HomeworkForm } from '../school/HomeworkForm';
import { SchoolTodayCard } from '../school/SchoolTodayCard';
import { TaskForm } from '../tasks/TaskForm';
import { TodayTodosCard } from '../todos/TodayTodosCard';
import { VocabTodayCard } from '../vocab/VocabTodayCard';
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
  const vacation = useAppStore((s) => s.vacations.find((v) => v.startDate <= date && date <= v.endDate));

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

      {/* Rasterfeld mit sechs Spalten (Desktop). Am Handy gilt die `order-*`-Reihenfolge: zuerst „Jetzt“, dann die Schnellzugriff-Kacheln.
          minmax(0,1fr): lange Titel werden gekürzt, statt die Seite auf dem Handy breiter als den Bildschirm zu machen. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-6 lg:items-start">
        {showBanner && (
          <div
            className="order-0 flex animate-slide-up items-start gap-3 rounded-3xl border p-4 lg:order-none lg:col-span-6"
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
        )}

        <DayStats
          className="order-9 lg:order-none lg:col-span-6"
          date={date}
          today={today}
          schedule={schedule}
          energy={energy}
          freeMin={shownFree}
          onOpenState={() => setSheet('state')}
          onOpenEnergy={() => setSheet('energy')}
        />

        {isToday && <Briefing className="order-1 lg:order-none lg:col-span-6" today={today} now={now} freeMin={freeMin} onPlan={() => setSheet('plan')} />}
        {isToday && <NowCard className="order-2 lg:order-none lg:col-span-4" schedule={schedule} nowMin={nowMin} onWhatNow={() => setSheet('now')} />}

        <GoalRings
          className={cn('order-5 lg:order-none', isToday ? 'lg:col-span-2' : 'lg:col-span-6')}
          goals={goals}
          progress={progress}
          freeMin={shownFree}
          freeLabel={isToday ? 'frei heute' : 'frei'}
        />

        <DayStrip className="order-6 lg:order-none lg:col-span-6" schedule={schedule} nowMin={nowMin} isToday={isToday} />

        {/* Schnellzugriff: To-dos und Vokabeln */}
        <TodayTodosCard className="order-3 lg:order-none lg:col-span-2" date={date} today={today} />
        <div className="contents lg:flex lg:flex-col lg:gap-4 lg:col-span-2">
          {isToday && <VocabTodayCard className="order-4 lg:order-none" today={today} />}
          <div className="order-8 empty:hidden lg:order-none">
            <SchoolTodayCard
              date={date}
              now={now}
              schedule={schedule}
              onCapture={() => setSchool({ kind: 'capture' })}
              onOpenHomework={(hw) => setSchool({ kind: 'homework', hw })}
              onOpenExam={(exam) => setSchool({ kind: 'exam', exam })}
            />
          </div>
        </div>
        <div className="order-7 lg:order-none lg:col-span-2">
          <TodayTasks date={date} today={today} onOpenTask={setEditing} />
        </div>

        <div className="order-11 lg:order-none lg:col-span-4">
          <Timeline
            schedule={schedule}
            date={date}
            today={today}
            nowMin={nowMin}
            onPlan={() => setSheet('plan')}
            onOpenTask={setEditing}
            onOpenBlock={(owner, blockId) => setSchool({ kind: 'block', owner, blockId })}
          />
        </div>
        <div className="order-10 lg:order-none lg:col-span-2">
          <FreeTimeCard schedule={schedule} fromMinute={fromMinute} editable={date >= today} onPlan={() => setSheet('plan')} />
        </div>
      </div>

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
