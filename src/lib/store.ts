/**
 * Store – Persistenz mit AsyncStorage (Offline-First).
 * Muster vom Sani-Planer übernommen: versionierte DB, Legacy-Import,
 * normalize-Migration. Später kann hier eine Supabase-Sync-Schicht
 * angedockt werden, ohne die UI zu ändern.
 */
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AthleteDB, DB_KEY, DB_VERSION, emptyDB, Settings,
  AppEvent, Task, TrainingSession, Meal, SleepRecord, Project, SchoolSubject,
} from './types';

let db: AthleteDB = emptyDB();
let loaded = false;
const listeners = new Set<() => void>();

const emit = () => { for (const l of listeners) l(); };

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    AsyncStorage.setItem(DB_KEY, JSON.stringify(db)).catch(() => { });
  }, 150);
}

export async function loadDB(): Promise<AthleteDB> {
  if (loaded) return db;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(DB_KEY);
    if (raw) db = normalize(JSON.parse(raw));
  } catch {
    db = emptyDB();
  }
  emit();
  return db;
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
  for (const key of ['events', 'tasks', 'trainings', 'meals', 'sleep', 'projects', 'subjects'] as const) {
    if (!Array.isArray(merged[key])) merged[key] = [];
  }
  return merged;
}

export const getDB = () => db;
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

/** React-Hook: liefert die aktuelle DB und triggert Re-Render bei Änderung. */
export function useDB(): AthleteDB {
  useSyncExternalStore(subscribe, getDB, getDB);
  return db;
}

export function useSettings(): Settings {
  return useDB().settings;
}

/* ---------- CRUD ---------- */

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function mutate(fn: (d: AthleteDB) => void) {
  fn(db);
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

/* Sleep */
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

/* Subjects */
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
    const list = ((d as AthleteDB & { recovery?: RecoveryEntry[] }).recovery ??= []);
    const i = list.findIndex(x => x.date === r.date);
    if (i >= 0) list[i] = { ...list[i], ...r };
    else list.push(r);
  });

/* Settings */
export const updateSettings = (patch: Partial<Settings>) =>
  mutate(d => { Object.assign(d.settings, patch); });
