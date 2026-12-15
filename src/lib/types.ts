/**
 * ATHLETIC OS – Datenmodell
 * Struktur angelehnt an den Sani-Planer (core.js): versionierte Persistenz,
 * Legacy-Keys, klare CRUD-Typen. Alle Zeiten als ISO-Strings.
 */

export type CategoryKey =
  | 'school' | 'sport' | 'strength' | 'run' | 'rowing' | 'sprint'
  | 'nutrition' | 'sleep' | 'project' | 'leisure' | 'other';

export type Priority = 'low' | 'normal' | 'high';
export type RepeatRule = 'none' | 'daily' | 'weekly';

export interface AppEvent {
  id: string;
  title: string;
  description?: string;
  start: string;          // ISO datetime
  end: string;            // ISO datetime
  category: CategoryKey;
  priority: Priority;
  /** Flexible Termine darf die Umplanung verschieben, feste nicht. */
  flexible: boolean;
  repeat: RepeatRule;
  location?: string;
  done?: boolean;
  /** Von der Umplanung vorgeschlagener neuer Start (noch nicht bestätigt). */
  proposedStart?: string;
  proposedEnd?: string;
}

export interface Task {
  id: string;
  title: string;
  category: CategoryKey;
  priority: Priority;
  due?: string;           // ISO date
  done: boolean;
  createdAt: string;
}

export type SportKind = 'run' | 'strength' | 'rowing' | 'sprint';

export interface TrainingSession {
  id: string;
  kind: SportKind;
  date: string;           // ISO date
  /** Dauer in Minuten */
  duration: number;
  /** Laufen/Sprint: km; Rudern: km; Kraft: 0 */
  distance?: number;
  /** Augenblickliche Leistung, 1–10 (RPE) */
  rpe?: number;
  notes?: string;
  /** Kraft: Sätze */
  sets?: WorkoutSet[];
  /** Laufen: 5-km-Zeit in Sekunden, VO2max etc. */
  metrics?: Record<string, number>;
}

export interface WorkoutSet {
  exercise: string;
  weight: number;
  reps: number;
}

export interface Meal {
  id: string;
  date: string;
  slot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  time?: string;
  title: string;
  notes?: string;
  calories?: number;
}

/* ---------- Ernährung v2: Rezepte & Einkaufsliste ---------- */

export interface Recipe {
  id: string;
  title: string;
  /** Zutaten als freier Text (Menge + Name), z. B. "200g Haferflocken" */
  ingredients: string[];
  steps?: string;
  /** Für welche Mahlzeit geeignet */
  slot: Meal['slot'] | 'any';
  /** Portionen, auf die die Zutatenmengen ausgelegt sind */
  servings?: number;
  notes?: string;
}

export interface ShoppingItem {
  id: string;
  title: string;
  done: boolean;
  /** Zugehöriges Rezept (optional) */
  recipeId?: string;
}

/* ---------- Krafttraining v2: Workout-Pläne ---------- */

export interface WorkoutPlanExercise {
  id: string;
  name: string;
  sets: number;
  reps: number;
  /** Zielgewicht in kg (0 = Körpergewicht) */
  targetWeight: number;
  restSec?: number;
  notes?: string;
}

export interface WorkoutPlan {
  id: string;
  title: string;
  /** Wochentag 0=So..6=Sa, an dem der Plan steht (optional) */
  dayOfWeek?: number;
  focus?: string;             // z. B. "Push", "Rücken"
  exercises: WorkoutPlanExercise[];
  createdAt: string;
}

export interface SleepRecord {
  id: string;
  date: string;
  bedTime?: string;       // "23:00"
  wakeTime?: string;      // "07:00"
  quality?: number;       // 1–5
}

export interface Project {
  id: string;
  title: string;
  description?: string;
  color: string;
  weeklyGoalHours: number;
  deadline?: string;
  tasks: ProjectTask[];
  createdAt: string;
}

export interface ProjectTask {
  id: string;
  title: string;
  done: boolean;
  deadline?: string;
  minutesSpent?: number;
}

export interface SchoolSubject {
  id: string;
  name: string;
  day: number;            // 0=So .. 6=Sa (Stundenplan)
  start: string;          // "07:55"
  end: string;            // "08:40"
  room?: string;
}

export interface Settings {
  name: string;
  wakeTime: string;
  bedTime: string;
  sleepGoalHours: number;
  weeklyTrainingGoal: number;   // Einheiten pro Woche
  weeklyProjectGoalHours: number;
  notificationsEnabled: boolean;
  mealReminders: boolean;
  /** Schlaf-Rhythmus-Coach: Wunsch-Schlafenszeit (kann früher als bedTime sein) */
  goalBedTime?: string;
  /** Mobilität: Fahrtzeiten in Minuten */
  travelThereMin?: number;
  travelBackMin?: number;
  changeMin?: number;
  showerMin?: number;
}

export interface AthleteDB {
  version: number;
  events: AppEvent[];
  tasks: Task[];
  trainings: TrainingSession[];
  meals: Meal[];
  sleep: SleepRecord[];
  projects: Project[];
  subjects: SchoolSubject[];
  settings: Settings;
  /** Tägliches Recovery-Check-in (Recovery Center) */
  recovery?: RecoveryEntryLite[];
  /** Ernährung v2 */
  recipes?: Recipe[];
  shopping?: ShoppingItem[];
  /** Krafttraining v2 */
  workoutPlans?: WorkoutPlan[];
}

export interface RecoveryEntryLite {
  date: string;
  sleepHours?: number;
  sleepQuality?: number;   // 1–5
  fatigue?: number;        // 1–5 (5 = sehr müde)
  soreness?: number;       // 1–5
  wellbeing?: number;      // 1–5
  notes?: string;
}

export const DB_VERSION = 1;
export const DB_KEY = 'athleticos.db.v1';

export const CATEGORIES: Record<CategoryKey, { label: string; color: string }> = {
  school: { label: 'Schule', color: '#3B6FD8' },
  sport: { label: 'Sport', color: '#FC5200' },
  strength: { label: 'Krafttraining', color: '#D2588F' },
  run: { label: 'Laufen', color: '#2F8F6B' },
  rowing: { label: 'Rudern', color: '#1F8FA0' },
  sprint: { label: 'Sprinten', color: '#C8741F' },
  nutrition: { label: 'Ernährung', color: '#8FA31F' },
  sleep: { label: 'Schlaf', color: '#6B4FBB' },
  project: { label: 'Projekte', color: '#A146C0' },
  leisure: { label: 'Freizeit', color: '#3E7C8B' },
  other: { label: 'Sonstiges', color: '#9BA1A6' },
};

export const SPORT_META: Record<SportKind, { label: string; color: string; unit: string }> = {
  run: { label: 'Laufen', color: '#2F8F6B', unit: 'km' },
  strength: { label: 'Krafttraining', color: '#D2588F', unit: 'Sätze' },
  rowing: { label: 'Rudern', color: '#1F8FA0', unit: 'km' },
  sprint: { label: 'Sprinten', color: '#C8741F', unit: 'm' },
};

export const DEFAULT_SETTINGS: Settings = {
  name: 'Athlet',
  wakeTime: '07:00',
  bedTime: '23:00',
  sleepGoalHours: 8,
  weeklyTrainingGoal: 5,
  weeklyProjectGoalHours: 8,
  notificationsEnabled: true,
  mealReminders: true,
  goalBedTime: '22:45',
  travelThereMin: 35,
  travelBackMin: 35,
  changeMin: 10,
  showerMin: 15,
};

export const SUBJECT_PAUSED_MONTH_KEY = 'subjectPausedMonth';
export const SUBJECT_ACTIVE_FROM_KEY = 'subjectActiveFromMonth';

export const emptyDB = (): AthleteDB => ({
  version: DB_VERSION,
  events: [],
  tasks: [],
  trainings: [],
  meals: [],
  sleep: [],
  projects: [],
  subjects: [],
  settings: { ...DEFAULT_SETTINGS },
});
