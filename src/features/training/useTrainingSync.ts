import { useCallback } from 'react';
import { addDays, getWeekday } from '../../domain/time';
import type { DateKey } from '../../domain/types';
import { buildDaySchedule } from '../../services/planner/schedule';
import type { PlannerData } from '../../services/planner/types';
import { trainingFromSchedule, weekPlanFromSchedules, type ScheduleTraining } from '../../services/training/fromSchedule';
import { plannerDataFrom } from '../../store/schoolAutomation';
import { useAppStore } from '../../store/useAppStore';
import { toast } from '../../ui/toast';

const WEEK = [0, 1, 2, 3, 4, 5, 6];

/** Die normale Woche: nur Routinen und Stundenplan – ohne Ferien, Tageszustände und Einzeltermine. */
const normalWeek = (data: PlannerData): PlannerData => ({ ...data, dailyStates: {}, vacations: [], specialDays: [], events: [] });

/**
 * "Synchronisieren": schaut für die nächsten 7 Tage in den Tagesplan (Ferien und Krank-Tage zählen mit),
 * bringt den Wochenplan auf den Stand der Routinen und passt einen schon gemachten Check-in an.
 */
export function useTrainingSync(date: DateKey) {
  const setSynced = useAppStore((s) => s.setSyncedTraining);
  const updateSettings = useAppStore((s) => s.updateTrainingSettings);

  return useCallback(
    ({ updateCheckin = true }: { updateCheckin?: boolean } = {}): ScheduleTraining => {
      const state = useAppStore.getState();
      const data = plannerDataFrom(state);
      const training = state.settings.training;
      const dates = WEEK.map((i) => addDays(date, i));

      const { plan, keptRuns } = weekPlanFromSchedules(
        dates.map((d) => buildDaySchedule(normalWeek(data), d)),
        training,
      );
      updateSettings({ plan });

      let today: ScheduleTraining | undefined;
      for (const d of dates) {
        const day = trainingFromSchedule(buildDaySchedule(data, d), { ...training, plan });
        const planned = plan.find((p) => p.weekday === getWeekday(d))!;
        // Läufe, die nur im Wochenplan stehen, nicht durch den Tagesplan verdecken.
        const fromPlan = keptRuns && planned.kind === 'run' && planned.intensity !== 'rest' && (day.kind !== 'run' || day.items.length === 0);
        setSynced(d, fromPlan ? null : day);
        if (d === date) today = fromPlan ? { title: planned.title, intensity: planned.intensity, kind: planned.kind, items: [] } : day;
      }
      const result = today!;

      const checkin = state.trainingCheckins.find((c) => c.date === date);
      if (checkin && updateCheckin) {
        const { id: _id, createdAt: _c, updatedAt: _u, ...values } = checkin;
        state.saveTrainingCheckin({ ...values, plannedTitle: result.title, plannedIntensity: result.intensity, plannedKind: result.kind });
      }
      toast(keptRuns ? 'Woche synchronisiert. Läufe stehen nicht in deinen Routinen – sie bleiben aus dem alten Plan.' : 'Ganze Woche synchronisiert', 'success');
      return result;
    },
    [setSynced, updateSettings, date],
  );
}
