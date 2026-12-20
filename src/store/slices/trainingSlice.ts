import { nowIso } from '../../domain/ids';
import type { TrainingCheckin } from '../../domain/types';
import { emptyDailyState } from '../../services/planner/dayState';
import type { SliceCreator, TrainingActions } from '../types';

export interface TrainingSlice extends TrainingActions {
  trainingCheckins: TrainingCheckin[];
}

/** Training: tägliche Garmin-Check-ins (id = Datum) und der Wochenplan in `settings.training`. */
export const createTrainingSlice: SliceCreator<TrainingSlice> = (set) => ({
  trainingCheckins: [],

  saveTrainingCheckin: (input) =>
    set((s) => {
      const ts = nowIso();
      const existing = s.trainingCheckins.find((c) => c.date === input.date);
      const checkin: TrainingCheckin = { ...input, id: input.date, createdAt: existing?.createdAt ?? ts, updatedAt: ts };
      const rest = s.trainingCheckins.filter((c) => c.date !== input.date);
      return { trainingCheckins: [...rest, checkin].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) };
    }),
  removeTrainingCheckin: (date) => set((s) => ({ trainingCheckins: s.trainingCheckins.filter((c) => c.date !== date) })),

  updateTrainingSettings: (patch) => set((s) => ({ settings: { ...s.settings, training: { ...s.settings.training, ...patch } } })),
  updateTrainingPlanDay: (weekday, patch) =>
    set((s) => ({
      settings: {
        ...s.settings,
        training: { ...s.settings.training, plan: s.settings.training.plan.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d)) },
      },
    })),

  setSyncedTraining: (date, training) =>
    set((s) => {
      const current = s.dailyStates[date] ?? emptyDailyState(date);
      const { training: _old, ...rest } = current;
      return { dailyStates: { ...s.dailyStates, [date]: training ? { ...rest, training: { ...training, syncedAt: nowIso() } } : rest } };
    }),
});
