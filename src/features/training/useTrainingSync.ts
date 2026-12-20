import { useCallback } from 'react';
import type { DateKey } from '../../domain/types';
import { trainingFromSchedule, type ScheduleTraining } from '../../services/training/fromSchedule';
import { INTENSITY_LABELS } from '../../services/training/rules';
import { useDaySchedule } from '../../store/hooks';
import { useAppStore } from '../../store/useAppStore';
import { toast } from '../../ui/toast';

/**
 * "Mit Tagesplan synchronisieren": schaut in den Tagesplan des Datums, welcher Sport ansteht,
 * merkt sich das für den Tag und passt einen schon gemachten Check-in an (Ampel-Tipp passt dann wieder).
 */
export function useTrainingSync(date: DateKey) {
  const schedule = useDaySchedule(date);
  const settings = useAppStore((s) => s.settings.training);
  const setSynced = useAppStore((s) => s.setSyncedTraining);

  return useCallback(({ updateCheckin = true }: { updateCheckin?: boolean } = {}): ScheduleTraining => {
    const found = trainingFromSchedule(schedule, settings);
    setSynced(date, found);
    const { trainingCheckins, saveTrainingCheckin } = useAppStore.getState();
    const checkin = trainingCheckins.find((c) => c.date === date);
    if (checkin && updateCheckin) {
      const { id: _id, createdAt: _c, updatedAt: _u, ...values } = checkin;
      saveTrainingCheckin({ ...values, plannedTitle: found.title, plannedIntensity: found.intensity, plannedKind: found.kind });
    }
    toast(found.items.length ? `Laut Tagesplan: ${found.title} (${INTENSITY_LABELS[found.intensity]})` : 'Heute kein Sport im Tagesplan – Ruhetag', 'info');
    return found;
  }, [schedule, settings, setSynced, date]);
}
