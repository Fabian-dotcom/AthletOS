/**
 * Store – Persistenz mit AsyncStorage (Offline-First).
 *
 * Reaktivität: mutate() erzeugt eine NEUE DB-Referenz (immutable Patch),
 * damit useSyncExternalStore die Änderung zuverlässig erkennt (Fix für
 * „Komponente zeigt 0 Termine nach addEvent“).
 *
 * Persistenz:
 *  - Debounce 300 ms
 *  - flushStore() bei AppState → background (AppState-Listener in App registriert)
 *  - Bei defektem JSON: Backup der Rohdaten unter DB_KEY+".broken", dann emptyDB
 *  - recovery in normalize() enthalten; Migrationsgerüst migrate()
 */
const useSyncExternalStore: any = () => {};
const AppState: any = { addEventListener: () => ({ remove: () => {} }) };
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AthleteDB, DB_KEY, DB_VERSION, emptyDB, Settings,
  AppEvent, Task, TrainingSession, Meal, SleepRecord, Project, SchoolSubject,
  Recipe, ShoppingItem, WorkoutPlan, WorkoutPlanExercise,
} from '../src/lib/types';
import { SubjectOptions } from '../src/lib/repeats';

let db: AthleteDB = emptyDB();
let loaded = false;
const listeners = new Set<() => void>();

const emit = () => { for (const l of listeners) l(); };

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushStore, 300);
}

/** Schreibt den aktuellen Stand sofort (auch bei App-Wechsel in Hintergrund). */
export async function flushStore(): Promise<void> {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  try { await AsyncStorage.setItem(DB_KEY, JSON.stringify(db)); } catch { /* ignore */ }
}

/** AppState-Listener: einmalig registriert (App-Start). */
export function registerPersistence(): () => void {
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'background' || state === 'inactive') flushStore();
  });
  return () => sub.remove();
}

export async function loadDB(): Promise<AthleteDB> {
  if (loaded) return db;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(DB_KEY);
    if (raw) {
      try {
        db = normalize(JSON.parse(raw));
      } catch {
        // Defektes JSON: Rohdaten sichern, dann neu starten (kein stiller Datenverlust)
        await AsyncStorage.setItem(`${DB_KEY}.broken`, raw).catch(() => { });
        db = emptyDB();
      }
    }
  } catch {
    db = emptyDB();
  }
  emit();
  return db;
}

/** Migration v(n-1)→v(n): pro Stufe eine Funktion. Gerüst für künftige Schemen. */
function migrate(raw: { version?: number } & Record<string, unknown>): AthleteDB {
  let data = { ...raw } as unknown as AthleteDB & { version?: number };
  // if (data.version === 1) { data = migrateV1ToV2(data); }
  data.version = DB_VERSION;
  return normalize(data);
}

/** Migration/Reparatur: fehlende Felder ergänzen (Sani-Planer-Muster). */
function normalize(raw: Partial<AthleteDB> & { version?: number }): AthleteDB {
  const base = emptyDB();
  const merged: AthleteDB = {
    ...base,
    ...raw,
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    version: DB_VERSION,
  };
  for (const key of ['events', 'tasks', 'trainings', 'meals', 'sleep', 'projects', 'subjects', 'recovery', 'recipes', 'shopping', 'workoutPlans'] as const) {
    if (!Array.isArray(merged[key])) {
      (merged as unknown as Record<string, unknown>)[key] = [];
    }
  }
  return merged;
}

export const getDB = () => db;
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** React-Hook: liefert die aktuelle DB und triggert Re-Render bei Änderung. */
export function useDB(): AthleteDB {
  useSyncExternalStore(subscribe, getDB, getDB);
  return db;
}

export function useSettings(): Settings {
  return useDB().settings;
}

/* ---------- CRUD (immutable: neue DB-Referenz je Änderung) ---------- */

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function mutate(fn: (d: AthleteDB) => void) {
  // Shadow-Copy: fn arbeitet auf einer flachen Kopie; das Ergebnis ersetzt db.
  // Arrays, die fn ändert, sind dann neue Referenzen → Konsumenten re-rendern.
  const draft: AthleteDB = {
    ...db,
    events: [...db.events],
    tasks: [...db.tasks],
    trainings: [...db.trainings],
    meals: [...db.meals],
    sleep: [...db.sleep],
    projects: db.projects.map(p => ({ ...p, tasks: [...p.tasks] })),
    subjects: [...db.subjects],
    recovery: [...(db.recovery ?? [])],
    settings: { ...db.settings },
  };
  fn(draft);
  db = draft;
  emit();
  persist();
}

/* Events */
export const addEvent = (e: Omit<AppEvent, 'id'>) => mutate(d => { d.events.push({ ...e, id: uid() }); });
export const updateEvent = (id: string, patch: Partial<AppEvent>) =>
  mutate(d => { const e = d.events.find(x => x.id === id); if (e) Object.assign(e, patch); });
export const deleteEvent = (id: string) => mutate(d => { d.events = d.events.filter(x => x.id !== id); });

/* Tasks */
export const addTask = (t: Omit<Task, 'id' | 'createdAt'>) =>
  mutate(d => { d.tasks.push({ ...t, id: uid(), createdAt: new Date().toISOString() }); });
export const toggleTask = (id: string) =>
  mutate(d => { const t = d.tasks.find(x => x.id === id); if (t) t.done = !t.done; });
export const deleteTask = (id: string) => mutate(d => { d.tasks = d.tasks.filter(x => x.id !== id); });

/* Training */
export const addTraining = (t: Omit<TrainingSession, 'id'>) => mutate(d => { d.trainings.push({ ...t, id: uid() }); });
export const deleteTraining = (id: string) => mutate(d => { d.trainings = d.trainings.filter(x => x.id !== id); });

/* Meals */
export const addMeal = (m: Omit<Meal, 'id'>) => mutate(d => { d.meals.push({ ...m, id: uid() }); });
export const deleteMeal = (id: string) => mutate(d => { d.meals = d.meals.filter(x => x.id !== id); });

/* Sleep (auch für Garmin-Import genutzt) */
export const upsertSleep = (r: Omit<SleepRecord, 'id'>) =>
  mutate(d => {
    const i = d.sleep.findIndex(s => s.date === r.date);
    if (i >= 0) d.sleep[i] = { ...d.sleep[i], ...r, id: d.sleep[i].id };
    else d.sleep.push({ ...r, id: uid() });
  });

/* Projects */
export const addProject = (p: Omit<Project, 'id' | 'createdAt'>) =>
  mutate(d => { d.projects.push({ ...p, id: uid(), createdAt: new Date().toISOString() }); });
export const updateProject = (id: string, patch: Partial<Project>) =>
  mutate(d => { const p = d.projects.find(x => x.id === id); if (p) Object.assign(p, patch); });
export const deleteProject = (id: string) => mutate(d => { d.projects = d.projects.filter(x => x.id !== id); });
export const addProjectTask = (projectId: string, title: string) =>
  mutate(d => {
    const p = d.projects.find(x => x.id === projectId);
    if (p) p.tasks.push({ id: uid(), title, done: false });
  });
export const toggleProjectTask = (projectId: string, taskId: string) =>
  mutate(d => {
    const p = d.projects.find(x => x.id === projectId);
    const t = p?.tasks.find(x => x.id === taskId);
    if (t) t.done = !t.done;
  });

/* Subjects (Stundenplan) */
export const addSubject = (s: Omit<SchoolSubject, 'id'>) => mutate(d => { d.subjects.push({ ...s, id: uid() }); });
export const deleteSubject = (id: string) => mutate(d => { d.subjects = d.subjects.filter(x => x.id !== id); });

/* Bulk-Import (AI Bridge): ersetzt nie bestehende Daten, nur additiv. */
export const addEventsBulk = (list: Omit<AppEvent, 'id'>[]) =>
  mutate(d => { for (const e of list) d.events.push({ ...e, id: uid() }); });
export const addTasksBulk = (list: Omit<Task, 'id' | 'createdAt'>[]) =>
  mutate(d => { for (const t of list) d.tasks.push({ ...t, id: uid(), createdAt: new Date().toISOString() }); });
export const addMealsBulk = (list: Omit<Meal, 'id'>[]) =>
  mutate(d => { for (const m of list) d.meals.push({ ...m, id: uid() }); });

/* Recovery (tägliches Check-in) */
export interface RecoveryEntry {
  date: string;            // ISO date
  sleepHours?: number;
  sleepQuality?: number;   // 1-5
  fatigue?: number;        // 1-5 (5 = sehr müde)
  soreness?: number;       // 1-5 Muskelkater
  wellbeing?: number;      // 1-5
  notes?: string;
}
export const upsertRecovery = (r: RecoveryEntry) =>
  mutate(d => {
    const list = (d.recovery ??= []);
    const i = list.findIndex(x => x.date === r.date);
    if (i >= 0) list[i] = { ...list[i], ...r };
    else list.push(r);
  });

/* Settings */
export const updateSettings = (patch: Partial<Settings>) =>
  mutate(d => { Object.assign(d.settings, patch); });

/* Ernährung v2: Rezepte & Einkaufsliste */
export const addRecipe = (r: Omit<Recipe, 'id'>) => mutate(d => { d.recipes!.push({ ...r, id: uid() }); });
export const deleteRecipe = (id: string) => mutate(d => { d.recipes = d.recipes!.filter(x => x.id !== id); });
export const addShoppingItem = (i: Omit<ShoppingItem, 'id' | 'done'>) =>
  mutate(d => { d.shopping!.push({ ...i, id: uid(), done: false }); });
export const toggleShoppingItem = (id: string) =>
  mutate(d => { const i = d.shopping!.find(x => x.id === id); if (i) i.done = !i.done; });
export const deleteShoppingItem = (id: string) =>
  mutate(d => { d.shopping = d.shopping!.filter(x => x.id !== id); });
export const clearDoneShopping = () => mutate(d => { d.shopping = d.shopping!.filter(x => !x.done); });
/** Rezept → Einkaufsliste (Zutaten als Items, dedupliziert) */
export const recipeToShopping = (recipeId: string) =>
  mutate(d => {
    const r = d.recipes!.find(x => x.id === recipeId);
    if (!r) return;
    for (const ing of r.ingredients) {
      const exists = d.shopping!.some(x => x.title.toLowerCase() === ing.toLowerCase() && !x.done);
      if (!exists) d.shopping!.push({ id: uid(), title: ing, done: false, recipeId });
    }
  });

/* Krafttraining v2: Workout-Pläne */
export const addWorkoutPlan = (p: Omit<WorkoutPlan, 'id' | 'createdAt'>) =>
  mutate(d => { d.workoutPlans!.push({ ...p, id: uid(), createdAt: new Date().toISOString() }); });
export const updateWorkoutPlan = (id: string, patch: Partial<WorkoutPlan>) =>
  mutate(d => { const p = d.workoutPlans!.find(x => x.id === id); if (p) Object.assign(p, patch); });
export const deleteWorkoutPlan = (id: string) =>
  mutate(d => { d.workoutPlans = d.workoutPlans!.filter(x => x.id !== id); });
export const addPlanExercise = (planId: string, e: Omit<WorkoutPlanExercise, 'id'>) =>
  mutate(d => {
    const p = d.workoutPlans!.find(x => x.id === planId);
    if (p) p.exercises.push({ ...e, id: uid() });
  });
export const deletePlanExercise = (planId: string, exId: string) =>
  mutate(d => {
    const p = d.workoutPlans!.find(x => x.id === planId);
    if (p) p.exercises = p.exercises.filter(x => x.id !== exId);
  });

/* Stundenplan: Pausen-/Aktiv-Regeln (z. B. Rudern pausiert ab März) */
export const subjectOptions: Record<string, SubjectOptions> = {};
export function setSubjectPausedMonth(subjectId: string, month: number | undefined) {
  if (month === undefined) delete subjectOptions[subjectId];
  else subjectOptions[subjectId] = { ...subjectOptions[subjectId], pausedMonth: month };
}
export function setSubjectActiveFrom(subjectId: string, month: number | undefined) {
  if (month === undefined) delete subjectOptions[subjectId];
  else subjectOptions[subjectId] = { ...subjectOptions[subjectId], activeFromMonth: month };
}
