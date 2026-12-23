import { useMemo, useState } from 'react';
import { Check, LayoutGrid, RotateCcw } from 'lucide-react';
import { formatDateShort, minutesSinceMidnight, toDateKey } from '../../domain/time';
import type { DateKey, Exam, Homework, ID, Task } from '../../domain/types';
import { useDaySchedule, useEnergy, useGoalProgress, useNow } from '../../store/hooks';
import type { BlockOwner } from '../../store/types';
import { useAppStore } from '../../store/useAppStore';
import { Button, IconButton } from '../../ui/Button';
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
import { defaultZones, normalizeZones } from '../../services/widgets/layout';
import { Briefing } from './Briefing';
import { CaptureBar } from './CaptureBar';
import { DayHeader, DayStats } from './DayHeader';
import { DayList } from './DayList';
import { DayStrip } from './DayStrip';
import { DayStateSheet } from './DayStateSheet';
import { EnergySheet } from './EnergySheet';
import { FreeTimeCard } from './FreeTimeCard';
import { GoalRings } from './GoalRings';
import { NowCard } from './NowCard';
import { Timeline } from './Timeline';
import { TodayTasks } from './TodayTasks';
import { WhatNowSheet } from './WhatNowSheet';
import { ZoneLayout } from './widgets/ZoneLayout';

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
  const storedZones = useAppStore((s) => s.settings.ui.todayZones);
  const zones = useMemo(() => normalizeZones(storedZones), [storedZones]);
  const updateUi = useAppStore((s) => s.updateUi);
  const vacation = useAppStore((s) => s.vacations.find((v) => v.startDate <= date && date <= v.endDate));
  const [edit, setEdit] = useState(false);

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
    <div className="animate-fade-in lg:-mt-3 lg:-mb-12 lg:flex lg:min-h-[calc(var(--fit-height,0px)-36px)] lg:flex-col">
      <DayHeader
        date={date}
        today={today}
        note={
          showBanner && (
            <span className="flex min-w-0 flex-wrap items-center gap-x-2">
              <DynamicIcon name={state.definition.icon} size={15} color={state.definition.color} />
              <span className="font-semibold" style={{ color: state.definition.color }}>
                {state.definition.name}
                {state.label ? ` · ${state.label}` : ''}
              </span>
              <span className="text-ink-muted">
                {state.origin === 'vacation' && vacation ? `bis ${formatDateShort(vacation.endDate)}` : ''}
                {schedule.inactive.length > 0 ? ` · Pausiert: ${[...new Set(schedule.inactive.map((i) => i.title))].join(', ')}` : ''}
              </span>
            </span>
          )
        }
        actions={
          <>
            {edit && <IconButton icon={RotateCcw} label="Standard-Anordnung" variant="secondary" size="sm" onClick={() => updateUi({ todayZones: defaultZones() })} />}
            <Button size="sm" variant={edit ? 'primary' : 'ghost'} icon={edit ? Check : LayoutGrid} onClick={() => setEdit((v) => !v)} className="mr-1">
              {edit ? 'Fertig' : 'Anpassen'}
            </Button>
          </>
        }
      />

      <ZoneLayout
        zones={zones}
        edit={edit}
        onChange={(todayZones) => updateUi({ todayZones })}
        sideFooter={date >= today && <CaptureBar date={date} today={today} inline />}
        render={(id) => {
          switch (id) {
            case 'day':
              return <DayList schedule={schedule} nowMin={nowMin} isToday={isToday} />;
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

      {date >= today && <div className="h-16 lg:hidden" aria-hidden="true" />}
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
