import { beforeEach, describe, expect, it } from 'vitest';
import type { DateKey, Homework } from '../../domain/types';
import { normalizeData } from '../../store/persistence';
import { useAppStore } from '../../store/useAppStore';
import { applyRecords, toRecords } from '../sync/records';
import { weekStats, type StatsData } from '../stats/weekly';
import { plannerDataFrom } from '../../store/schoolAutomation';
import { examsWithoutGrade } from './grades';
import { autoCompleteHomework, isHomeworkClosed, isHomeworkExpired, learnedHomeworkMinutes, openHomework } from './homework';
import { planSchoolWork } from './schoolPlanner';
import { upcomingExams } from './exams';

const MON: DateKey = '2026-10-05';
const TUE: DateKey = '2026-10-06';
const WED: DateKey = '2026-10-07';
const THU: DateKey = '2026-10-08';
const FRI: DateKey = '2026-10-09';
const NOW = new Date(`${WED}T09:00:00`);
const store = () => useAppStore.getState();

function hw(id: string, deadline: DateKey, patch: Partial<Homework> = {}): Homework {
  return {
    id,
    subjectId: store().subjects[0].id,
    title: id,
    estimatedMinutes: 30,
    priority: 'medium',
    energy: 'medium',
    assignedDate: MON,
    deadline: { date: deadline, source: 'manual' },
    status: 'todo',
    plannedBlocks: [],
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    ...patch,
  };
}

describe('Vergangene Hausaufgaben automatisch abhaken', () => {
  beforeEach(() => {
    store().resetAll();
    store().completeOnboarding({ name: '', withExample: true, today: WED });
  });

  it('Randfälle: heute fällig bleibt offen, gestern fällig wird erledigt', () => {
    expect(isHomeworkExpired(hw('a', WED), WED)).toBe(false); // heute fällig – auch nach der Uhrzeit
    expect(isHomeworkExpired(hw('b', TUE), WED)).toBe(true); // gestern
    expect(isHomeworkExpired(hw('c', MON), WED)).toBe(true); // früher
    expect(isHomeworkExpired(hw('d', THU), WED)).toBe(false); // morgen
    expect(isHomeworkExpired(hw('e', TUE, { status: 'done' }), WED)).toBe(false); // schon abgehakt
    expect(isHomeworkExpired(hw('f', TUE, { keepOpen: true }), WED)).toBe(false); // wieder geöffnet
    expect(isHomeworkExpired(hw('g', TUE), WED, false)).toBe(false); // ausgeschaltet
    expect(isHomeworkClosed(hw('h', TUE), WED)).toBe(true);
  });

  it('markiert nur Abgelaufenes, ohne Minuten, und gibt offene Blöcke ab heute frei', () => {
    const block = (id: string, date: DateKey) => ({ id, date, start: '16:00', durationMin: 30, source: 'auto' as const, done: false });
    const list = [
      hw('old', TUE, { plannedBlocks: [block('past', MON), block('today', WED)] }),
      hw('fresh', THU),
      hw('real', TUE, { status: 'done', completedAt: '2026-10-06T12:00:00.000Z', actualMinutes: 25 }),
    ];
    const next = autoCompleteHomework(list, WED, NOW);
    expect(next[0]).toMatchObject({ status: 'done', autoCompleted: true });
    expect(next[0].actualMinutes).toBeUndefined();
    expect(next[0].plannedBlocks.map((b) => b.id)).toEqual(['past']);
    expect(next[1]).toBe(list[1]);
    expect(next[2]).toBe(list[2]); // echt Erledigtes bleibt unangetastet
    expect(next[2].autoCompleted).toBeUndefined();
    // Zweiter Lauf ändert nichts mehr (gleiche Liste).
    expect(autoCompleteHomework(next, WED, NOW)).toBe(next);
  });

  it('Store: läuft einmalig, respektiert die Einstellung und das Wieder-Öffnen', () => {
    useAppStore.setState({ homework: [hw('x', TUE), hw('y', THU)] });
    store().updateSchoolSettings({ autoCompleteHomework: false });
    store().autoCompleteHomework(WED, NOW);
    expect(store().homework.map((h) => h.status)).toEqual(['todo', 'todo']);

    store().updateSchoolSettings({ autoCompleteHomework: true });
    store().autoCompleteHomework(WED, NOW);
    expect(store().homework.map((h) => h.status)).toEqual(['done', 'todo']);
    expect(store().homework[0].autoCompleted).toBe(true);

    // Wieder öffnen (Deadline schon vorbei) → bleibt offen, auch beim nächsten Lauf.
    store().toggleHomeworkDone('x');
    expect(store().homework[0]).toMatchObject({ status: 'todo', keepOpen: true });
    store().autoCompleteHomework(WED, NOW);
    expect(store().homework[0].status).toBe('todo');

    // Selbst abhaken → echt erledigt (kein autoCompleted).
    store().toggleHomeworkDone('x');
    expect(store().homework[0]).toMatchObject({ status: 'done' });
    expect(store().homework[0].autoCompleted).toBeUndefined();
  });

  it('zählt nicht als gelernte Zeit – außer du trägst selbst eine Zeit ein', () => {
    const base = plannerDataFrom(store());
    const subjectId = store().subjects[0].id;
    const real = (id: string, min: number) => hw(id, MON, { status: 'done', actualMinutes: min, completedAt: `2026-10-0${id}T12:00:00.000Z` });
    const withAuto = { ...base, homework: [real('1', 20), real('2', 40), hw('auto', MON, { status: 'done', autoCompleted: true, actualMinutes: 999 })] };
    expect(learnedHomeworkMinutes(withAuto, subjectId)).toEqual({ minutes: 30, samples: 2 });

    useAppStore.setState({ homework: [hw('z', TUE, { status: 'done', autoCompleted: true })] });
    store().setHomeworkActualMinutes('z', 45);
    expect(store().homework[0]).toMatchObject({ actualMinutes: 45 });
    expect(store().homework[0].autoCompleted).toBeUndefined();
  });

  it('Rückblick: automatisch Erledigtes zählt nicht als erledigt', () => {
    const done = '2026-10-06T12:00:00.000Z';
    useAppStore.setState({ homework: [hw('echt', TUE, { status: 'done', completedAt: done }), hw('auto', TUE, { status: 'done', completedAt: done, autoCompleted: true })] });
    const stats = weekStats(store() as unknown as StatsData, MON, new Date(`${FRI}T20:00:00`));
    expect(stats.homework.map((h) => h.id)).toEqual(['echt']);
  });

  it('Planer: für vergangene Hausaufgaben (auch ungespeichert) keine Blöcke mehr', () => {
    const data = { ...plannerDataFrom(store()), homework: [hw('old', TUE, { estimatedMinutes: 60 }), hw('new', FRI, { estimatedMinutes: 60 })] };
    const result = planSchoolWork(data, NOW);
    expect(Object.keys(result.homework)).toEqual(['new']);
    expect(result.added.filter((a) => a.owner === 'homework').every((a) => a.id === 'new')).toBe(true);
    expect(result.unplanned.some((g) => g.id === 'old')).toBe(false);
    // Ausgeschaltet: wie früher wird die überfällige Hausaufgabe noch eingeplant.
    const off = { ...data, settings: { ...data.settings, school: { ...data.settings.school, autoCompleteHomework: false } } };
    expect(Object.keys(planSchoolWork(off, NOW).homework)).toContain('old');
  });

  it('Offene Liste blendet Abgelaufenes sofort aus', () => {
    const data = { ...plannerDataFrom(store()), homework: [hw('old', TUE), hw('today', WED), hw('keep', TUE, { keepOpen: true })] };
    expect(openHomework(data, WED).map((h) => h.id).sort()).toEqual(['keep', 'today']);
    expect(openHomework(data).map((h) => h.id)).toHaveLength(3);
  });

  it('Tests: vergangener Test ist nicht mehr "anstehend", die Note bleibt eintragbar', () => {
    const examId = store().addExam({
      subjectId: store().subjects[0].id,
      title: 'Klassenarbeit',
      date: TUE,
      priority: 'medium',
      energy: 'medium',
      desiredStudyMinutes: 60,
      studySessions: [],
    });
    const data = plannerDataFrom(store());
    expect(upcomingExams(data, WED).map((e) => e.id)).not.toContain(examId);
    expect(Object.keys(planSchoolWork(data, NOW).exams)).not.toContain(examId);
    expect(examsWithoutGrade(store().exams, store().grades, WED, MON).map((e) => e.id)).toEqual([examId]);
    store().addGrade({ subjectId: store().subjects[0].id, value: 2, typeId: store().settings.school.gradeTypes[0].id, date: TUE, examId });
    expect(examsWithoutGrade(store().exams, store().grades, WED, MON)).toEqual([]);
  });

  it('Sync: autoCompleted übersteht Datensätze und ältere Daten ohne die Felder bleiben gültig', () => {
    useAppStore.setState({ homework: [hw('s', TUE, { status: 'done', autoCompleted: true, completedAt: '2026-10-07T07:00:00.000Z' }), hw('t', THU)] });
    const s = store();
    const data = normalizeData({ ...s } as never);
    const records = [...toRecords(data).values()]
      .filter((r) => r.collection === 'homework')
      .map((r) => ({ collection: r.collection, id: r.id, data: JSON.parse(JSON.stringify(r.data)), deleted: false, updatedAt: '2026-10-07T07:00:00.000Z' }));
    const restored = applyRecords({ ...data, homework: [] }, records as never);
    expect(restored.homework.find((h) => h.id === 's')).toMatchObject({ status: 'done', autoCompleted: true });
    expect(restored.homework.find((h) => h.id === 't')?.autoCompleted).toBeUndefined();
    // Neue Einstellung kommt bei alten gespeicherten Einstellungen über die Standardwerte dazu.
    const { autoCompleteHomework: _drop, ...oldSchool } = data.settings.school;
    expect(normalizeData({ ...data, settings: { ...data.settings, school: oldSchool as never } }).settings.school.autoCompleteHomework).toBe(true);
  });
});
