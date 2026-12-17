import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { appStorage, STORAGE_KEY, STORAGE_VERSION } from '../services/storage/storage';
import { migrate, normalizeData, pickData } from './persistence';
import { createDailySlice } from './slices/dailySlice';
import { createDataSlice } from './slices/dataSlice';
import { createEventsSlice } from './slices/eventsSlice';
import { createGoalsSlice } from './slices/goalsSlice';
import { createRoutinesSlice } from './slices/routinesSlice';
import { createSchoolSlice } from './slices/schoolSlice';
import { createSettingsSlice } from './slices/settingsSlice';
import { createTasksSlice } from './slices/tasksSlice';
import { createTodosSlice } from './slices/todosSlice';
import { createTrainingSlice } from './slices/trainingSlice';
import { createVocabSlice } from './slices/vocabSlice';
import type { AppData, AppState } from './types';

/**
 * Zentraler App-Store.
 * Bereiche: settings · routines · events · tasks · todos · goals · dailyStates (+ vacations, specialDays)
 * · Schule (subjects, timetable, homework, exams, grades) · Vokabeln (vocabDecks, vocabCards)
 * · Training (trainingCheckins, Wochenplan in settings.training).
 * Persistiert in localStorage; nur Daten werden gespeichert, keine Funktionen.
 * Die Cloud-Synchronisierung (services/sync) liest und ersetzt Daten über diesen Store.
 */
export const useAppStore = create<AppState>()(
  persist(
    (...a) => ({
      ...createSettingsSlice(...a),
      ...createRoutinesSlice(...a),
      ...createEventsSlice(...a),
      ...createTasksSlice(...a),
      ...createTodosSlice(...a),
      ...createGoalsSlice(...a),
      ...createDailySlice(...a),
      ...createSchoolSlice(...a),
      ...createVocabSlice(...a),
      ...createTrainingSlice(...a),
      ...createDataSlice(...a),
    }),
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: appStorage,
      partialize: (state) => pickData(state),
      migrate: (persisted, version) => migrate(persisted, version) as AppState,
      merge: (persisted, current) => ({ ...current, ...normalizeData(persisted as Partial<AppData>) }),
    },
  ),
);
