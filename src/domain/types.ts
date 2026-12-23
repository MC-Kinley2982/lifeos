/**
 * Zentrales Datenmodell der App.
 *
 * Regeln:
 * - Keine React-Abhängigkeiten in diesem Ordner.
 * - Gespeicherte Daten verwenden Strings für Uhrzeiten ("HH:MM") und Daten ("YYYY-MM-DD"),
 *   damit sie serialisierbar und später leicht mit Cloud/Google Calendar austauschbar sind.
 * - Berechnete Daten (ScheduleBlock, EnergyState, …) werden nie gespeichert,
 *   sondern von den Services in `src/services/planner` abgeleitet.
 */

export type ID = string;
/** Uhrzeit im Format "HH:MM" (24h). */
export type TimeHHMM = string;
/** Lokales Datum im Format "YYYY-MM-DD". */
export type DateKey = string;
/** ISO-Zeitstempel. */
export type ISODateTime = string;

/** 0 = Montag … 6 = Sonntag */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

/** Energie-Level 1 (sehr niedrig) bis 5 (sehr hoch). */
export type EnergyLevel = 1 | 2 | 3 | 4 | 5;

/** Benötigte Energie für eine Aufgabe. Schwellwerte sind in den Planungs-Einstellungen konfigurierbar. */
export type TaskEnergy = 'low' | 'medium' | 'high';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening';

/**
 * Eindeutige Referenz auf eine Quelle im Tagesplan.
 * Wird von Zustandsregeln, Pausenregeln und Energie-Regeln benutzt.
 *   "sleep" | "meal:<id>" | "routine:<id>"
 */
export type SourceKey = string;

// ─────────────────────────────────────────────────────────────
// Profil & Einstellungen
// ─────────────────────────────────────────────────────────────

export interface UserProfile {
  id: ID;
  name: string;
  createdAt: ISODateTime;
}

export interface Category {
  id: ID;
  name: string;
  color: string;
  /** Schlüssel aus der Icon-Registry der UI. */
  icon: string;
}

export interface SleepTimes {
  /** Wann ich an diesem Tag aufstehe. */
  wakeTime: TimeHHMM;
  /** Wann ich am Abend dieses Tages schlafen gehe (< 12:00 = nach Mitternacht). */
  bedtime: TimeHHMM;
}

export interface SleepSettings {
  enabled: boolean;
  default: SleepTimes;
  /** Optionale Abweichungen pro Wochentag. */
  perWeekday: Partial<Record<Weekday, SleepTimes>>;
  color: string;
}

export interface Meal {
  id: ID;
  name: string;
  time: TimeHHMM;
  durationMin: number;
  weekdays: Weekday[];
  enabled: boolean;
  color: string;
}

export type BreakTrigger =
  | { type: 'afterSource'; sourceKey: SourceKey }
  | { type: 'afterCategory'; categoryId: ID }
  | { type: 'afterLongBlock'; minBlockMin: number };

export interface BreakRule {
  id: ID;
  name: string;
  enabled: boolean;
  trigger: BreakTrigger;
  durationMin: number;
}

export interface EnergyTimeWindow {
  id: ID;
  label: string;
  start: TimeHHMM;
  end: TimeHHMM;
  level: EnergyLevel;
}

export interface EnergyCategoryRule {
  id: ID;
  categoryId: ID;
  /** Energie während einer Aktivität dieser Kategorie (optional). */
  duringLevel?: EnergyLevel;
  /** Energie direkt danach (optional) … */
  afterLevel?: EnergyLevel;
  /** … für so viele Minuten, oder bis eine Pause stattfindet. */
  afterDurationMin: number;
}

export interface EnergySettings {
  /** Fallback, wenn kein Zeitfenster greift. */
  baseline: EnergyLevel;
  timeWindows: EnergyTimeWindow[];
  categoryRules: EnergyCategoryRule[];
}

/**
 * Konfigurierbarer Tageszustand (Normal, Krank, Urlaub, …).
 * Bestimmt, welche Routinen/Mahlzeiten/Schlaf an so einem Tag gelten.
 */
export interface DayStateDefinition {
  id: ID;
  name: string;
  icon: string;
  color: string;
  /** Eingebaute Zustände (z. B. "normal") können nicht gelöscht werden. */
  builtIn: boolean;
  /** Gilt für Quellen, für die weder Quellen- noch Kategorie-Regel existiert. */
  defaultActive: boolean;
  /** Regeln pro Kategorie (z. B. Schule → pausiert). Greift für alle Routinen dieser Kategorie. */
  categoryRules: Record<ID, boolean>;
  /** Explizite Regeln pro Quelle – haben Vorrang vor Kategorie-Regeln. true = aktiv, false = pausiert. */
  sourceRules: Record<SourceKey, boolean>;
  /** Optionale Energie-Obergrenze, z. B. Krank → max. 2. */
  energyCap?: EnergyLevel;
  /** Optional: An solchen Tagen höchstens diesen Anteil der freien Zeit verplanen (0–1), z. B. Krank → 0,3. */
  maxPlannedShare?: number;
  /** Hinweis, der in der Tagesansicht angezeigt wird. */
  message?: string;
}

export interface WorkWindow {
  id: ID;
  weekdays: Weekday[];
  start: TimeHHMM;
  end: TimeHHMM;
}

export interface PlanningSettings {
  /** Freie Lücken unter dieser Länge werden ignoriert. */
  minSlotMin: number;
  /** Planungs-Raster in Minuten (Startzeiten werden darauf gerundet). */
  granularityMin: number;
  /** Puffer zwischen zwei geplanten Aufgaben. */
  bufferBetweenTasksMin: number;
  /** Nach so viel ununterbrochener Arbeit wird eine Pause eingeplant. */
  maxFocusMin: number;
  breakAfterFocusMin: number;
  /** Maximaler Anteil der freien Zeit, der automatisch verplant wird (0–1). */
  maxPlannedShare: number;
  /** So viel Freizeit pro Tag bleibt immer unverplant. */
  minFreeTimeMin: number;
  /** Nur innerhalb bevorzugter Arbeitszeiten planen. */
  useWorkWindows: boolean;
  workWindows: WorkWindow[];
  /** Grenzen der Tageszeiten für "bevorzugte Tageszeit". */
  afternoonStarts: TimeHHMM;
  eveningStarts: TimeHHMM;
  /** Mindest-Energie, die eine Aufgabe je Stufe braucht. */
  energyRequirement: Record<TaskEnergy, EnergyLevel>;
  /** Standard-Sitzungslänge, wenn Ziele automatisch eingeplant werden. */
  defaultGoalSessionMin: number;
  /**
   * Geschützte Zeiträume (z. B. Morgenroutine, Familienzeit): Hier plant LifeOS nie automatisch
   * Aufgaben, Hausaufgaben, Lernzeit oder Ziele ein. Feste Termine und Routinen bleiben unberührt.
   */
  protectedPeriods: ProtectedPeriod[];
}

/**
 * Zeitraum, der für die automatische Planung tabu ist.
 * Die freie Zeit darin bleibt freie Zeit – sie wird nur nicht verplant.
 */
export interface ProtectedPeriod {
  id: ID;
  /** z. B. "Morgenroutine", "Abendroutine", "Familienzeit" */
  name: string;
  enabled: boolean;
  weekdays: Weekday[];
  /** Beginn: ab dem Aufstehen (Aufstehzeit des jeweiligen Tages) oder zu einer festen Uhrzeit. */
  from: { at: 'wake' } | { at: 'time'; time: TimeHHMM };
  /** Ende: feste Uhrzeit, Dauer ab Beginn oder bis zum Schlafengehen. */
  until: { at: 'time'; time: TimeHHMM } | { at: 'duration'; minutes: number } | { at: 'bedtime' };
}

export interface UiSettings {
  /** 0 = Montag, 6 = Sonntag */
  weekStartsOn: Weekday;
  /** Erledigte To-dos ausblenden (sie bleiben gespeichert). */
  hideCompletedTodos: boolean;
  /** Schnelleingabe erkennt Tag, Uhrzeit, Dauer, Wiederholung und Wichtigkeit im Text ("morgen 17 Uhr …"). */
  smartQuickAdd: boolean;
  /** Bewegter Hintergrund (Partikel-Netz + Wellen). Ohne Angabe = an; spart Akku, wenn aus. */
  animatedBackground?: boolean;
  /** Sortierung der To-do-Liste: nach Wichtigkeit (Standard) oder nach Frist. */
  todoSort: 'priority' | 'deadline';
  /** Anordnung der Heute-Seite; ohne Angabe gilt die Standard-Anordnung. */
  todayZones?: TodayZones;
}

/** Anordnung der Heute-Seite: Bausteine je Bereich, in Reihenfolge. */
export interface TodayZones {
  left: string[];
  middle: string[];
  right: string[];
  bottom: string[];
}

// ─── Integrationen ───────────────────────────────────────────

/** Was LifeOS (nur auf Wunsch) in Google Kalender einträgt. */
export type GoogleSyncCategory = 'events' | 'homework' | 'study' | 'todos' | 'routines' | 'school';

/** Erinnerung für Einträge, die LifeOS in Google Kalender anlegt. */
export type GoogleReminder = { type: 'calendarDefault' } | { type: 'none' } | { type: 'minutes'; minutes: number };

export interface GoogleCalendarSettings {
  /** Verbundenes Google-Konto – nur zur Anzeige. Zugriffsrechte bleiben auf dem jeweiligen Gerät. */
  accountEmail?: string;
  /** Kalender, aus dem gelesen und in den geschrieben wird. Ohne = nicht verbunden. */
  calendarId?: string;
  calendarName?: string;
  /** Google-Termine in LifeOS anzeigen; sie blockieren Zeit wie feste Termine. */
  importEvents: boolean;
  /** Welche LifeOS-Inhalte in Google Kalender eingetragen werden – standardmäßig nichts. */
  push: Record<GoogleSyncCategory, boolean>;
  /** Erinnerung für eingetragene Einträge (To-dos können eine eigene haben). */
  reminder: GoogleReminder;
}

export interface IntegrationSettings {
  googleCalendar: GoogleCalendarSettings;
}

export interface SchoolSettings {
  enabled: boolean;
  /**
   * Routine, deren Zeiten an Tagen mit Stundenplan aus dem Stundenplan kommen (z. B. "Schule").
   * Weg, Pausen-, Zustands- und Energie-Regeln dieser Routine gelten dann für die Schulzeit weiter.
   */
  linkedRoutineId?: ID;
  /** Kategorie der Schulzeit, wenn keine Routine verknüpft ist (für Zustands-, Pausen- und Energie-Regeln). */
  categoryId: ID;
  /** Schulweg, wenn keine Routine verknüpft ist. */
  travelBeforeMin: number;
  travelAfterMin: number;
  /** Kategorie für Hausaufgaben- und Lernblöcke. */
  workCategoryId: ID;
  /** Durchschnittliche Hausaufgabenzeit – Standard für neue Hausaufgaben. */
  defaultHomeworkMinutes: number;
  defaultHomeworkPriority: Priority;
  /** Nach Schulschluss nach neuen Hausaufgaben fragen. */
  askForHomework: boolean;
  /** Hausaufgaben und Lernzeit automatisch in freie Zeit einplanen. */
  autoPlan: boolean;
  /** Hausaufgaben dürfen auf mehrere Blöcke verteilt werden. */
  allowSplitHomework: boolean;
  /** Kleinster sinnvoller Arbeitsblock. */
  minBlockMin: number;
  /** Anteil der freien Zeit, den Schulaufgaben höchstens belegen dürfen (statt des allgemeinen Planungsanteils). */
  maxSchoolShare: number;
  /** Wird kein nächster Unterricht gefunden: Deadline nach so vielen Tagen. */
  fallbackDeadlineDays: number;
  /** So weit im Voraus wird nach der nächsten Stunde eines Fachs gesucht. */
  lookaheadDays: number;
  /** Standard für neue Tests. */
  defaultStudyMinutes: number;
  /** So viele Tage vor einem Test beginnt die Lernzeit (wenn kein eigener Start gesetzt ist). */
  defaultStudyLeadDays: number;
  defaultStudySessionMin: number;
  /** Höchstens so viel Lernzeit pro Tag und Test. */
  maxStudyMinPerDay: number;
  /** Hausaufgabenzeit pro Fach aus den tatsächlich gebrauchten Minuten lernen. */
  learnHomeworkTime: boolean;
  /** Nach dem Erledigen fragen, wie lange es gedauert hat. */
  askActualHomeworkTime: boolean;
  /** Hausaufgaben, deren Deadline vorbei ist, ab dem nächsten Tag automatisch als erledigt führen. */
  autoCompleteHomework: boolean;
  /** Gleitender Durchschnitt über so viele der letzten Hausaufgaben eines Fachs … */
  homeworkLearnSamples: number;
  /** … sobald mindestens so viele Werte vorliegen. */
  homeworkLearnMinSamples: number;
  /** Notenarten (Klassenarbeit, Test, Mündlich …) mit Gewicht. */
  gradeTypes: GradeType[];
  /**
   * weighted = jede Note zählt mit dem Gewicht ihrer Art (Klassenarbeit doppelt …),
   * byType   = erst Durchschnitt je Art, dann diese nach Gewicht als Anteil (z. B. schriftlich 50 % / mündlich 50 %).
   */
  gradeAverageMode: 'weighted' | 'byType';
  /** Wert von Plus/Minus, z. B. 0,3 → "2-" = 2,3 und "2+" = 1,7. */
  gradeTendencyStep: number;
}

export interface GradeType {
  id: ID;
  name: string;
  /** Gewicht (Modus weighted) bzw. Anteil (Modus byType). */
  weight: number;
}

/** Lernkartei (Leitner-System) für Vokabeln. */
export interface VocabSettings {
  /**
   * Wiederholungsabstand je Box in Tagen – die Länge bestimmt die Anzahl der Boxen.
   * Standard [1, 3, 7, 14, 30]: Box 1 täglich … Box 5 monatlich.
   */
  intervals: number[];
  /** Falsch beantwortet: zurück in Box 1 (klassisch) oder nur eine Box zurück. */
  wrongTo: 'first' | 'previous';
  /** Höchstens so viele Karten pro Lerneinheit (0 = alle fälligen). */
  sessionLimit: number;
}

export interface Settings {
  profile: UserProfile;
  onboardingDone: boolean;
  sleep: SleepSettings;
  meals: Meal[];
  breakRules: BreakRule[];
  energy: EnergySettings;
  dayStates: DayStateDefinition[];
  categories: Category[];
  planning: PlanningSettings;
  school: SchoolSettings;
  vocab: VocabSettings;
  training: TrainingSettings;
  ui: UiSettings;
  integrations: IntegrationSettings;
}

// ─────────────────────────────────────────────────────────────
// Routinen, Termine, Aufgaben, Ziele
// ─────────────────────────────────────────────────────────────

export interface Routine {
  id: ID;
  name: string;
  description?: string;
  categoryId: ID;
  color: string;
  weekdays: Weekday[];
  start: TimeHHMM;
  end: TimeHHMM;
  priority: Priority;
  /** Blockiert die Routine freie Zeit? (z. B. "Lesen (optional)" → nein) */
  blocksFreeTime: boolean;
  enabled: boolean;
  /**
   * In Google Kalender eintragen, wenn "Routinen" dort aktiv ist? Ohne Angabe = ja.
   * Schulblöcke (auch einer verknüpften Schul-Routine) steuert nur der Schalter "Schule".
   */
  googleSync?: boolean;
  /** Weg-/Vorbereitungszeit vor bzw. nach der Routine. */
  travelBeforeMin: number;
  travelAfterMin: number;
  /** Optionaler Gültigkeitszeitraum (z. B. Schuljahr). */
  validFrom?: DateKey;
  validUntil?: DateKey;
  /** Zeit zählt automatisch auf dieses Ziel ein. */
  goalId?: ID;
  /** Nur jede n-te Woche (Standard/leer = jede Woche). Braucht `anchorDate`, sonst gilt "jede Woche". */
  everyWeeks?: number;
  /** Ein Datum in einer Woche, in der die Routine stattfindet (z. B. der nächste Termin). */
  anchorDate?: DateKey;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/** Herkunft eines Termins – Grundlage für spätere Synchronisierung (Google Calendar …). */
export type EventSource = 'local' | 'google';

export interface CalendarEvent {
  id: ID;
  title: string;
  description?: string;
  location?: string;
  date: DateKey;
  start: TimeHHMM;
  end: TimeHHMM;
  allDay: boolean;
  categoryId: ID;
  color?: string;
  blocksFreeTime: boolean;
  travelBeforeMin: number;
  travelAfterMin: number;
  goalId?: ID;
  source: EventSource;
  /** ID im externen System (z. B. Google-Event-ID). */
  externalId?: string;
  calendarId?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface TaskSchedule {
  date: DateKey;
  /** Ohne Startzeit = "an diesem Tag erledigen", mit Startzeit = fester Block im Tagesplan. */
  start?: TimeHHMM;
  /** Von der automatischen Planung gesetzt – darf zum Schutz der Freizeit verschoben werden. */
  auto?: boolean;
}

export interface Task {
  id: ID;
  title: string;
  description?: string;
  estimatedMin: number;
  deadline?: DateKey;
  priority: Priority;
  categoryId: ID;
  goalId?: ID;
  energy: TaskEnergy;
  preferredTimeOfDay?: TimeOfDay;
  status: TaskStatus;
  schedule?: TaskSchedule;
  /** Tatsächlich investierte Zeit (optional, sonst zählt die Schätzung). */
  actualMin?: number;
  /** Entstanden aus einem To-do ("Planen") – Erledigt-Status läuft mit dem To-do gemeinsam. */
  todoId?: ID;
  completedAt?: ISODateTime;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

// ─────────────────────────────────────────────────────────────
// To-dos – schnelle persönliche Liste, unabhängig von der Planung
// ─────────────────────────────────────────────────────────────

/** Wann: an einem bestimmten Tag, irgendwann in einer Woche oder später (ohne Datum). */
export type TodoHorizon = 'day' | 'week' | 'later';

export interface TodoReminder {
  /** Minuten vor der Uhrzeit des To-dos (0 = zur Uhrzeit). */
  minutesBefore: number;
}

/**
 * Wiederholung eines To-dos (z. B. "Sporttasche packen" jeden Montag).
 * Nach dem Abhaken erscheint automatisch das nächste Vorkommen als neues To-do.
 * `every` = alle n Tage/Wochen/Monate, gezählt ab `anchor` (Datum, an dem die Wiederholung beginnt).
 */
export type TodoRepeat =
  | { type: 'daily'; every: number; anchor: DateKey }
  | { type: 'weekly'; every: number; anchor: DateKey; weekdays: Weekday[] }
  /** day = Tag im Monat (1–31; in kürzeren Monaten der letzte Tag). */
  | { type: 'monthly'; every: number; anchor: DateKey; day: number };

/**
 * Ein To-do ist nur "Das möchte ich erledigen" – es blockiert keine Zeit und wird nie
 * automatisch geplant. Erst "Planen" verknüpft es mit einer Aufgabe, für die LifeOS Zeit sucht.
 */
export interface Todo {
  id: ID;
  title: string;
  completed: boolean;
  completedAt?: ISODateTime;
  horizon: TodoHorizon;
  /** horizon "day": der Tag · horizon "week": erster Tag der Woche · "later": keins. */
  date?: DateKey;
  /** Optionale Uhrzeit (z. B. für eine Erinnerung). */
  time?: TimeHHMM;
  /** Wichtigkeit: niedrig · mittel (Standard, wenn leer) · hoch. "urgent" (aus der Schnelleingabe) zählt wie hoch. */
  priority?: Priority;
  /** Frist: Bis wann es erledigt sein muss – unabhängig von "Wann?" (z. B. diese Woche, aber bis Freitag). */
  dueDate?: DateKey;
  /** Zeitraum: Ende eines Zeitraums, der bei `date` (horizon "day") beginnt. Das Ende ist zugleich die Frist. */
  endDate?: DateKey;
  note?: string;
  /** Standardmäßig keine Erinnerung. Zugestellt wird sie über Google Kalender. */
  reminder?: TodoReminder;
  /** Nur auf ausdrücklichen Wunsch in Google Kalender eintragen. */
  googleCalendarSync?: boolean;
  /** Von LifeOS angelegter Google-Termin (nach der ersten Synchronisierung). */
  googleCalendarEventId?: string;
  /** Verknüpfte Aufgabe nach "Planen" – ohne bleibt es ein reines To-do. */
  taskId?: ID;
  /** Optionale Wiederholung – braucht einen festen Tag. */
  repeat?: TodoRepeat;
  /** Geschätzte Dauer (z. B. aus "… 45 min") – Vorschlag für "Planen". */
  estimatedMin?: number;
  /** Beim Abhaken angelegtes nächstes Vorkommen (wird beim Wieder-Öffnen zurückgenommen, solange unverändert). */
  repeatNextId?: ID;
  /** Sortierung innerhalb der Liste. */
  order: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type GoalTarget = { type: 'weeklyMinutes'; minutes: number };

export interface GoalLogEntry {
  id: ID;
  date: DateKey;
  minutes: number;
  note?: string;
}

export interface Goal {
  id: ID;
  title: string;
  description?: string;
  color: string;
  categoryId: ID;
  target: GoalTarget;
  /** Bevorzugte Länge einer automatisch geplanten Einheit. */
  sessionMin: number;
  energy: TaskEnergy;
  preferredTimeOfDay?: TimeOfDay;
  active: boolean;
  log: GoalLogEntry[];
  /**
   * Namen aus dem Focus Co-Pilot (Gruppen, Apps oder Websites), deren erfasste Rechnerzeit
   * automatisch auf dieses Ziel zählt. Groß-/Kleinschreibung ist egal.
   */
  focusMatch?: string[];
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

// ─────────────────────────────────────────────────────────────
// Rechnerzeit aus dem Focus Co-Pilot
// ─────────────────────────────────────────────────────────────

/** Ein Eintrag einer Gruppe, App oder Website mit seiner Zeit. */
export interface FocusEntry {
  name: string;
  minutes: number;
}

/**
 * Was der Focus Co-Pilot an einem Tag am Rechner erfasst hat (ein Datensatz pro Tag, `id` = Datum).
 * Wird nur vom Co-Pilot geschrieben und über die Cloud synchronisiert – LifeOS liest es nur.
 * Der Tag folgt dem Nutzungstag des Co-Pilots (beginnt dort um 04:00).
 */
export interface FocusDay {
  id: DateKey;
  date: DateKey;
  /** Aktive Zeit am Rechner insgesamt. */
  totalMin: number;
  /** Aufteilung nach Einstufung des Co-Pilots. */
  byCategory: { productive: number; neutral: number; unproductive: number };
  /** Gruppen des Co-Pilots (z. B. "Blender", "Schach"). */
  groups: FocusEntry[];
  /** Meistgenutzte Apps/Websites (nur Namen, keine Titel oder Adressen) – optional. */
  activities?: Array<FocusEntry & { kind?: 'app' | 'web' }>;
  /** Wann der Co-Pilot den Tag zuletzt berechnet hat. */
  sentAt?: ISODateTime;
}

// ─────────────────────────────────────────────────────────────
// Schule: Fächer, Stundenplan, Hausaufgaben, Tests
// ─────────────────────────────────────────────────────────────

export interface Subject {
  id: ID;
  name: string;
  /** Kurzform für kompakte Anzeigen, z. B. "Ma". */
  shortName?: string;
  color: string;
  teacher?: string;
  room?: string;
  /**
   * Optionale Ø-Hausaufgabenzeit für dieses Fach – überschreibt den allgemeinen Standard.
   * (Vorbereitet, um später Durchschnittswerte pro Fach automatisch zu lernen.)
   */
  homeworkMinutes?: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface TimetableEntry {
  id: ID;
  subjectId: ID;
  weekday: Weekday;
  start: TimeHHMM;
  end: TimeHHMM;
  teacher?: string;
  room?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/** Geplanter Arbeitsblock für eine Hausaufgabe bzw. Lerneinheit für einen Test. */
export interface SchoolBlock {
  id: ID;
  date: DateKey;
  start: TimeHHMM;
  durationMin: number;
  /** auto = vom Planer gesetzt, manual = vom Nutzer gesetzt oder verschoben (wird nie automatisch bewegt). */
  source: 'auto' | 'manual';
  done: boolean;
}

/** Lerneinheit für einen Test. */
export type StudySession = SchoolBlock;

export interface HomeworkDeadline {
  date: DateKey;
  /** Beginn der Stunde, vor der die Hausaufgabe fertig sein muss. */
  time?: TimeHHMM;
  /** nextLesson = aus dem Stundenplan, fallback = keine Stunde gefunden, manual = selbst gesetzt */
  source: 'nextLesson' | 'fallback' | 'manual';
}

export interface Homework {
  id: ID;
  subjectId: ID;
  /** Aufgabe, z. B. "S. 43 Nr. 3–7". */
  title: string;
  description?: string;
  note?: string;
  estimatedMinutes: number;
  priority: Priority;
  energy: TaskEnergy;
  /** Tag, an dem die Hausaufgabe aufgegeben wurde. */
  assignedDate: DateKey;
  deadline: HomeworkDeadline;
  status: TaskStatus;
  plannedBlocks: SchoolBlock[];
  /** Tatsächlich gebrauchte Zeit (optional, nach dem Erledigen) – daraus lernt LifeOS die Zeit pro Fach. */
  actualMinutes?: number;
  completedAt?: ISODateTime;
  /**
   * Von LifeOS automatisch als erledigt markiert, weil die Deadline vorbei war – nicht von dir abgehakt.
   * Zählt weder für die gelernte Hausaufgabenzeit noch als "erledigt" im Rückblick.
   */
  autoCompleted?: boolean;
  /** Von dir wieder geöffnet, obwohl die Deadline vorbei ist: LifeOS hakt sie nicht noch einmal automatisch ab. */
  keepOpen?: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/** Eine Note (deutsche Skala 1–6, Plus/Minus als Dezimalwert, z. B. 2- = 2,3). */
export interface Grade {
  id: ID;
  subjectId: ID;
  value: number;
  /** Notenart aus den Schul-Einstellungen (Gewicht). */
  typeId: ID;
  /** Abweichendes Gewicht nur für diese Note (optional). */
  weight?: number;
  date: DateKey;
  /** z. B. "1. Klassenarbeit", "Vokabeltest Lektion 3" */
  title?: string;
  /** Zugehöriger Test (optional). */
  examId?: ID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Exam {
  id: ID;
  subjectId: ID;
  /** z. B. "Klassenarbeit", "Vokabeltest". */
  title: string;
  date: DateKey;
  startTime?: TimeHHMM;
  endTime?: TimeHHMM;
  room?: string;
  notes?: string;
  priority: Priority;
  energy: TaskEnergy;
  /** Gewünschte Lernzeit insgesamt in Minuten (0 = kein Lernplan). */
  desiredStudyMinutes: number;
  /** Lernbeginn – sonst gilt der Standard-Vorlauf aus den Einstellungen. */
  studyStartDate?: DateKey;
  /** Bevorzugte Länge einer Lerneinheit. */
  sessionMinutes?: number;
  preferredTimeOfDay?: TimeOfDay;
  studySessions: StudySession[];
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

// ─────────────────────────────────────────────────────────────
// Vokabeln: Decks und Karten (Leitner-System)
// ─────────────────────────────────────────────────────────────

/** In welche Richtung abgefragt wird: Vorderseite zeigen (→ Rückseite nennen), umgekehrt oder gemischt. */
export type VocabDirection = 'forward' | 'backward' | 'mixed';

export interface VocabDeck {
  id: ID;
  name: string;
  /** Optional einem Schulfach zugeordnet (Farbe, Anzeige). */
  subjectId?: ID;
  /** Beschriftung der Seiten, z. B. "Deutsch" und "Russisch". */
  frontLabel: string;
  backLabel: string;
  direction: VocabDirection;
  /** So viele neue Karten kommen pro Tag dazu (0 = unbegrenzt). */
  newPerDay: number;
  /** Optional: eigene Farbe, wenn kein Fach zugeordnet ist. */
  color?: string;
  /**
   * Optional: Tag des Tests bzw. die Deadline. Gelernt sein soll alles bis zum Abend davor: Bis dahin wird der Stoff
   * so verteilt, dass nichts erst am Testtag fällig wird, am Tag davor kommen alle Karten dran. Nach dem letzten
   * Lerntag erinnert das Deck nicht mehr von selbst – wiederholt wird dann mit "Alle lernen".
   */
  deadline?: DateKey;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface VocabCard {
  id: ID;
  deckId: ID;
  front: string;
  back: string;
  note?: string;
  /** Leitner-Box 1…n (Anzahl = Länge von VocabSettings.intervals). */
  box: number;
  /** Ab diesem Tag fällig. Ohne = neue Karte, noch nie gelernt. */
  due?: DateKey;
  /** Tag der ersten Abfrage (für das Tageslimit neuer Karten). */
  introducedOn?: DateKey;
  lastReviewed?: DateKey;
  correct: number;
  wrong: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

// ─────────────────────────────────────────────────────────────
// Tageszustand, Urlaub, besondere Tage
// ─────────────────────────────────────────────────────────────

export interface DailyState {
  date: DateKey;
  /** Manuell gewählter Zustand – überschreibt besondere Tage und Urlaub. */
  stateId?: ID;
  /** Manuelle Energie – gilt für den ganzen Tag. */
  energy?: EnergyLevel;
  energyUpdatedAt?: ISODateTime;
  /** Einzelne Quellen nur heute auslassen (z. B. "Fußball fällt aus"). */
  skippedSources: SourceKey[];
  note?: string;
  /** Nachfrage "Welche Hausaufgaben hast du heute bekommen?" – beantwortet oder vertagt. */
  homeworkPrompt?: { status: 'done' | 'snoozed'; until?: ISODateTime };
  /**
   * "Ich brauche heute mehr Freizeit": an diesem Tag mindestens so viele Minuten frei halten
   * (gemessen ab dem Zeitpunkt der Anfrage). Automatisch geplante Dinge werden dafür verschoben.
   */
  freeTarget?: number;
  /** Training laut Tagesplan ("Synchronisieren" auf der Training-Seite) – ersetzt für diesen Tag den Wochenplan. */
  training?: SyncedTraining;
}

export interface SyncedTraining {
  title: string;
  intensity: TrainingIntensity;
  kind: TrainingKind;
  /** Gefundene Einträge des Tagesplans, z. B. "Fußballtraining 17:00–19:00". */
  items: string[];
  syncedAt: ISODateTime;
}

export interface Vacation {
  id: ID;
  name: string;
  startDate: DateKey;
  endDate: DateKey;
  /** Zustand, der im Zeitraum gilt (z. B. "Urlaub" oder "Ferien"). */
  stateId: ID;
  /** 'google' = automatisch aus einem Ferien-Eintrag im Google Kalender. */
  source?: 'google';
  /** Ausnahmen nur für diesen Zeitraum (Routine/Mahlzeit läuft bzw. pausiert) – vor den Regeln des Zustands. */
  sourceRules?: Record<SourceKey, boolean>;
}

export interface SpecialDay {
  id: ID;
  name: string;
  date: DateKey;
  stateId: ID;
  note?: string;
}

// ─────────────────────────────────────────────────────────────
// Berechnete Strukturen (werden nicht gespeichert)
// ─────────────────────────────────────────────────────────────

export type BlockKind =
  | 'sleep'
  | 'meal'
  | 'routine'
  | 'event'
  | 'travel'
  | 'break'
  | 'task'
  | 'school'
  | 'homework'
  | 'study'
  | 'exam';

/** Eine Unterrichtsstunde innerhalb eines Schul-Blocks. */
export interface LessonInfo {
  entryId: ID;
  subjectId: ID;
  title: string;
  shortName: string;
  color: string;
  start: number;
  end: number;
  room?: string;
}

export interface ScheduleBlock {
  /** Deterministische ID: `${sourceKey}@${date}` (+ Suffix). */
  id: string;
  date: DateKey;
  /** Minuten seit Mitternacht. */
  start: number;
  end: number;
  kind: BlockKind;
  title: string;
  color: string;
  categoryId?: ID;
  sourceKey: SourceKey;
  /** ID des Ursprungsobjekts (Routine, Event, Task, …). */
  sourceId?: ID;
  blocksFreeTime: boolean;
  priority?: Priority;
  goalId?: ID;
  /** Wofür eine Wegzeit/Pause gehört. */
  relatedTo?: string;
  /** Kann (nur für heute) ausgelassen werden. */
  skippable: boolean;
  /** ID eines Unterelements, z. B. des Hausaufgaben- oder Lernblocks. */
  itemId?: ID;
  /** Erledigt (für Arbeitsblöcke wie Hausaufgaben und Lerneinheiten). */
  done?: boolean;
  /** Unterrichtsstunden innerhalb eines Schul-Blocks. */
  lessons?: LessonInfo[];
}

export interface TimeSlot {
  start: number;
  end: number;
}

export interface ProtectedSlot extends TimeSlot {
  periodId: ID;
  name: string;
}

export type DayStateOrigin = 'manual' | 'specialDay' | 'vacation' | 'default';

export interface ResolvedDayState {
  definition: DayStateDefinition;
  origin: DayStateOrigin;
  /** z. B. Name des Urlaubs oder besonderen Tages. */
  label?: string;
}

export interface EnergyState {
  level: EnergyLevel;
  source: 'manual' | 'estimated';
  reason: string;
  /** Wurde durch den Tageszustand begrenzt. */
  capped: boolean;
}

export interface DaySchedule {
  date: DateKey;
  weekday: Weekday;
  dayState: ResolvedDayState;
  /** Wachzeit des Tages (Minuten). */
  awake: TimeSlot;
  blocks: ScheduleBlock[];
  /** Ganztägige Termine (blockieren keine Uhrzeit). */
  allDayEvents: CalendarEvent[];
  /** Unterricht an diesem Tag (leer, wenn die Schule pausiert ist). */
  lessons: LessonInfo[];
  /** Tests an diesem Tag (auch ohne Uhrzeit). */
  exams: Exam[];
  /** Ausgelassene Quellen (pausiert durch Zustand oder manuell). */
  inactive: Array<{ sourceKey: SourceKey; title: string; reason: 'state' | 'skipped' }>;
  freeSlots: TimeSlot[];
  /** Geschützte Zeiträume dieses Tages (z. B. Morgenroutine) – hier wird nie automatisch geplant. */
  protectedSlots: ProtectedSlot[];
  totalFreeMin: number;
  /** So viel Zeit muss an diesem Tag frei bleiben (Einstellung bzw. "Mehr Freizeit"-Wunsch). */
  requiredFreeMin: number;
  scheduledTaskMin: number;
}

// ─────────────────────────────────────────────────────────────
// Training (Garmin-Check-in mit Ampel – Werte werden von Hand eingetragen)
// ─────────────────────────────────────────────────────────────

export type TrainingIntensity = 'easy' | 'medium' | 'hard' | 'long' | 'rest';
/** Laufen (Garmin-Coach-Plan) oder anderer Sport (Fußball, Spikeball …). */
export type TrainingKind = 'run' | 'sport';

export interface TrainingPlanDay {
  weekday: Weekday;
  title: string;
  intensity: TrainingIntensity;
  kind: TrainingKind;
}

export interface TrainingSettings {
  /** Wochenplan, ein Eintrag je Wochentag (0 = Montag). */
  plan: TrainingPlanDay[];
  /** Persönlicher HRV-Normalbereich in ms (laut Uhr). Ohne Angabe zählt der 7-Tage-Schnitt. */
  hrvLow?: number;
  hrvHigh?: number;
  /** Wettkampf, auf den hintrainiert wird (für den Countdown). */
  raceName: string;
  raceDate?: DateKey;
  /** Training-Kachel wurde einmalig auf die Heute-Seite gelegt (danach entscheidet der Nutzer). */
  widgetAdded?: boolean;
}

export type LegsFeeling = 'good' | 'ok' | 'heavy';
export type TrafficLight = 'green' | 'yellow' | 'red';

/** HRV-Status, wie ihn die Garmin-Uhr anzeigt. */
export type HrvStatus = 'balanced' | 'unbalanced' | 'low' | 'poor';

/** Täglicher Check-in mit den Werten der Garmin-Uhr. Ein Eintrag pro Tag (id = Datum). */
export interface TrainingCheckin {
  id: DateKey;
  date: DateKey;
  /** Trainingsbereitschaft 0–100. */
  readiness: number;
  /** HRV der letzten Nacht in ms. */
  hrv?: number;
  /** 7-Tage-Durchschnitt der HRV in ms (von der Uhr; ohne Angabe aus den letzten Check-ins berechnet). */
  hrvAvg?: number;
  hrvStatus?: HrvStatus;
  bodyBattery?: number;
  sleepMin?: number;
  sleepScore?: number;
  legs: LegsFeeling;
  sick: boolean;
  pain: boolean;
  plannedTitle: string;
  plannedIntensity: TrainingIntensity;
  plannedKind: TrainingKind;
  note?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}
