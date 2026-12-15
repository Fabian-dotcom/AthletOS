/**
 * AI Bridge â€“ das ATHLETIC OS Austauschformat (v1).
 *
 * Versioniertes JSON fÃ¼r den Hin- und RÃ¼ckweg zu ChatGPT:
 *  - Import: TrainingsplÃ¤ne, ErnÃ¤hrungsplÃ¤ne, WochenplÃ¤ne, Aufgaben, Ziele
 *  - Export: Profil, Trainingshistorie, Kalender (als "bundle")
 *
 * Designprinzipien:
 *  - Import Ã¼berschreibt NIE ungefragt bestehende Daten â†’ alle Funktionen
 *    liefern Vorschau-Objekte, die Ãœbernahme passiert explizit.
 *  - Alle Felder groÃŸzÃ¼gig validiert, damit ChatGPT-Ausgaben robust importierbar sind.
 */
import {
  CategoryKey, SportKind, AppEvent, Task, Meal, AthleteDB, CATEGORIES,
} from './types';
import { toISODatetime, timeOn, addDays, iso, WD_EN } from './date';

export const AOS_FORMAT = 'athletic-os';
export const AOS_VERSION = 1;

export interface TrainingPlanSession {
  day: string;                 // "monday".."sunday" oder ISO-Datum
  type?: string;               // "running" | "strength" | "rowing" | "sprint" | frei
  title: string;
  duration_minutes?: number;
  intensity?: 'easy' | 'moderate' | 'hard' | string;
  description?: string;
  distance_km?: number;
  start_time?: string;         // "17:00" (optional)
}

export interface TrainingPlan {
  format?: string;
  version?: number;
  type?: 'training_plan';
  name: string;
  duration_weeks?: number;
  sessions: TrainingPlanSession[];
}

export interface MealPlanEntry {
  day: string;
  slot: 'breakfast' | 'lunch' | 'dinner' | 'snack' | string;
  title: string;
  notes?: string;
}

export interface MealPlan {
  format?: string;
  version?: number;
  type?: 'meal_plan';
  name: string;
  meals: MealPlanEntry[];
}

export interface WeeklyScheduleItem {
  day: string;
  start_time?: string;
  duration_minutes?: number;
  title: string;
  category?: string;
  flexible?: boolean;
  optional?: boolean;
  description?: string;
}

export interface WeeklyPlan {
  format?: string;
  version?: number;
  type?: 'weekly_schedule';
  name: string;
  items: WeeklyScheduleItem[];
}

/** Sammel-Bundle: alles, was die App exportieren/importieren kann. */
export interface AOSBundle {
  format: string;
  version: number;
  export_type: 'bundle' | 'training_plan' | 'meal_plan' | 'weekly_schedule';
  data: {
    training_plans?: TrainingPlan[];
    meal_plans?: MealPlan[];
    weekly_schedules?: WeeklyPlan[];
    tasks?: { title: string; category?: string; due?: string; priority?: string }[];
    goals?: { area: string; target: string }[];
    events?: { title: string; start: string; end: string; category?: string; flexible?: boolean }[];
  };
}

/* ================= Export (App â†’ ChatGPT) ================= */

export function exportProfile(db: AthleteDB): string {
  return JSON.stringify({
    format: AOS_FORMAT,
    version: AOS_VERSION,
    export_type: 'bundle',
    data: {
      profile: {
        name: db.settings.name,
        wake_time: db.settings.wakeTime,
        bed_time: db.settings.bedTime,
        sleep_goal_hours: db.settings.sleepGoalHours,
        weekly_training_goal: db.settings.weeklyTrainingGoal,
        weekly_project_goal_hours: db.settings.weeklyProjectGoalHours,
      },
      goals: [
        { area: 'training', target: `${db.settings.weeklyTrainingGoal} Einheiten pro Woche` },
        { area: 'projects', target: `${db.settings.weeklyProjectGoalHours} Stunden pro Woche` },
        { area: 'sleep', target: `${db.settings.sleepGoalHours} Stunden pro Nacht` },
      ],
    },
  }, null, 2);
}

export function exportTrainingHistory(db: AthleteDB): string {
  return JSON.stringify({
    format: AOS_FORMAT,
    version: AOS_VERSION,
    export_type: 'bundle',
    data: {
      training_history: db.trainings.slice(-30).map(t => ({
        date: t.date, kind: t.kind, duration_minutes: t.duration,
        distance_km: t.distance ?? null, rpe: t.rpe ?? null,
        metrics: t.metrics ?? null,
      })),
      personal_bests: {
        '5km_seconds': Math.min(...db.trainings.filter(t => t.kind === 'run' && t.metrics?.['5km']).map(t => t.metrics!['5km']), Infinity) || null,
      },
    },
  }, null, 2);
}

export function exportCalendar(db: AthleteDB, days = 14): string {
  const start = iso(new Date());
  const end = iso(addDays(new Date(), days));
  return JSON.stringify({
    format: AOS_FORMAT,
    version: AOS_VERSION,
    export_type: 'bundle',
    data: {
      events: db.events
        .filter(e => e.start >= start && e.start <= end)
        .map(e => ({
          title: e.title, start: e.start, end: e.end,
          category: e.category, flexible: e.flexible, priority: e.priority,
        })),
    },
  }, null, 2);
}

/* ================= Validierung (robust gegen LLM-Output) ================= */

const DAY_EN = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DAY_DE = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonnabend', 'sonntag'];
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseDayToIndex(day: string): number | null {
  const s = String(day ?? '').toLowerCase().trim();
  const en = DAY_EN.indexOf(s);
  if (en >= 0) return en;
  const de = DAY_DE.indexOf(s);
  if (de >= 0) return de;
  if (ISO_RE.test(s)) {
    const d = new Date(s);
    if (isNaN(d.getTime())) return null;
    return d.getDay() === 0 ? 6 : d.getDay() - 1;
  }
  return null;
}

export interface ValidationResult<T> {
  ok: boolean;
  errors: string[];
  warnings: string[];
  result?: T;
}

export function validateTrainingPlan(raw: unknown): ValidationResult<TrainingPlan> {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (typeof raw !== 'object' || raw === null) return { ok: false, errors: ['Eingabe ist kein JSON-Objekt'], warnings };
  const o = raw as Record<string, unknown>;
  if (o.format && o.format !== AOS_FORMAT) warnings.push(`Format "${o.format}" â€“ erwartet "athletic-os", wird trotzdem versucht.`);
  const name = typeof o.name === 'string' && o.name.trim() ? o.name.trim() : 'Importierter Trainingsplan';
  const sessionsRaw = Array.isArray(o.sessions) ? o.sessions : Array.isArray(o.items) ? o.items : null;
  if (!sessionsRaw) { errors.push('Kein "sessions"-Array gefunden.'); return { ok: false, errors, warnings }; }
  const sessions: TrainingPlanSession[] = [];
  for (const s of sessionsRaw) {
    if (typeof s !== 'object' || s === null) continue;
    const so = s as Record<string, unknown>;
    if (so.title === undefined || so.title === '') {
      // Titel fehlt: trotzdem Ã¼bernehmen (leer), damit die Vorschau den Fehler meldet
      if (so.day === undefined) { warnings.push('Session ohne Titel und Tag Ã¼bersprungen.'); continue; }
    }
    sessions.push({
      day: String(so.day ?? ''),
      title: String(so.title ?? ''),
      type: so.type ? String(so.type) : undefined,
      duration_minutes: Number(so.duration_minutes ?? so.duration ?? 60) || 60,
      intensity: so.intensity ? String(so.intensity) : undefined,
      description: so.description ? String(so.description) : undefined,
      distance_km: so.distance_km ? Number(so.distance_km) : undefined,
      start_time: so.start_time ? String(so.start_time) : undefined,
    });
  }
  if (!sessions.length) errors.push('Keine gÃ¼ltigen Einheiten gefunden.');
  return { ok: errors.length === 0, errors, warnings, result: sessions.length ? { name, sessions, duration_weeks: Number(o.duration_weeks ?? 1) || 1 } : undefined };
}

export function validateMealPlan(raw: unknown): ValidationResult<MealPlan> {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (typeof raw !== 'object' || raw === null) return { ok: false, errors: ['Eingabe ist kein JSON-Objekt'], warnings };
  const o = raw as Record<string, unknown>;
  const name = typeof o.name === 'string' ? o.name : 'Importierter ErnÃ¤hrungsplan';
  const mealsRaw = Array.isArray(o.meals) ? o.meals : null;
  if (!mealsRaw) { errors.push('Kein "meals"-Array gefunden.'); return { ok: false, errors, warnings }; }
  const meals: MealPlanEntry[] = [];
  for (const m of mealsRaw) {
    if (!m || typeof m !== 'object') continue;
    const mo = m as Record<string, unknown>;
    if (!mo.title) { warnings.push('Mahlzeit ohne Titel Ã¼bersprungen.'); continue; }
    meals.push({ day: String(mo.day ?? ''), slot: String(mo.slot ?? 'lunch'), title: String(mo.title), notes: mo.notes ? String(mo.notes) : undefined });
  }
  if (!meals.length) errors.push('Keine gÃ¼ltigen Mahlzeiten gefunden.');
  return { ok: errors.length === 0, errors, warnings, result: meals.length ? { name, meals } : undefined };
}

export function validateWeeklyPlan(raw: unknown): ValidationResult<WeeklyPlan> {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (typeof raw !== 'object' || raw === null) return { ok: false, errors: ['Eingabe ist kein JSON-Objekt'], warnings };
  const o = raw as Record<string, unknown>;
  const name = typeof o.name === 'string' ? o.name : 'Importierter Wochenplan';
  const itemsRaw = Array.isArray(o.items) ? o.items : Array.isArray(o.sessions) ? o.sessions : null;
  if (!itemsRaw) { errors.push('Kein "items"-Array gefunden.'); return { ok: false, errors, warnings }; }
  const items: WeeklyScheduleItem[] = [];
  for (const it of itemsRaw) {
    if (!it || typeof it !== 'object') continue;
    const io = it as Record<string, unknown>;
    if (!io.title) { warnings.push('Element ohne Titel Ã¼bersprungen.'); continue; }
    items.push({
      day: String(io.day ?? ''),
      start_time: io.start_time ? String(io.start_time) : undefined,
      duration_minutes: Number(io.duration_minutes ?? 60) || 60,
      title: String(io.title),
      category: io.category ? String(io.category) : undefined,
      flexible: Boolean(io.flexible ?? true),
      optional: Boolean(io.optional ?? false),
      description: io.description ? String(io.description) : undefined,
    });
  }
  if (!items.length) errors.push('Keine gÃ¼ltigen Elemente gefunden.');
  return { ok: errors.length === 0, errors, warnings, result: items.length ? { name, items } : undefined };
}

/** Erkennt automatisch den Plantyp (training_plan / meal_plan / weekly_schedule / bundle). */
export function detectPlanType(raw: unknown): 'training_plan' | 'meal_plan' | 'weekly_schedule' | 'bundle' | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const t = String(o.type ?? o.export_type ?? '').toLowerCase();
  if (t.includes('training')) return 'training_plan';
  if (t.includes('meal') || t.includes('nutrition')) return 'meal_plan';
  if (t.includes('week') || t.includes('schedule')) return 'weekly_schedule';
  if (t === 'bundle') return 'bundle';
  if (Array.isArray(o.sessions)) return 'training_plan';
  if (Array.isArray(o.meals)) return 'meal_plan';
  if (Array.isArray(o.items)) return 'weekly_schedule';
  return null;
}

/* ================= Ãœbernahme in die DB ================= */

const SPORT_BY_TYPE: Record<string, SportKind> = {
  running: 'run', run: 'run', lauf: 'run', laufen: 'run',
  strength: 'strength', kraft: 'strength', gym: 'strength',
  rowing: 'rowing', rudern: 'rowing', row: 'rowing',
  sprint: 'sprint', sprinting: 'sprint',
};

function typeToKind(type?: string): SportKind | undefined {
  if (!type) return undefined;
  return SPORT_BY_TYPE[String(type).toLowerCase().trim()];
}

function mapTypeToCategory(type?: string, fallback: CategoryKey = 'sport'): CategoryKey {
  const kind = typeToKind(type);
  if (kind) return kind;
  return fallback;
}

/** Erstellt aus einem validierten Trainingsplan konkrete Termine (als Vorschau). */
export function planToEvents(plan: TrainingPlan, startDate: Date): AppEvent[] {
  const events: AppEvent[] = [];
  const weeks = plan.duration_weeks ?? 1;
  for (let w = 0; w < weeks; w++) {
    for (const s of plan.sessions) {
      const dayIdx = parseDayToIndex(s.day);
      if (dayIdx === null) continue;
      // Montag = Wochenstart, wie im Kalender
      const date = addDays(startDate, w * 7 + dayIdx);
      const start = timeOn(date, s.start_time ?? '17:00');
      const end = new Date(start.getTime() + (s.duration_minutes ?? 60) * 60000);
      events.push({
        id: `plan-${plan.name}-${w}-${dayIdx}-${s.title}`.replace(/\s+/g, '-'),
        title: s.title,
        description: s.description,
        start: toISODatetime(start),
        end: toISODatetime(end),
        category: mapTypeToCategory(s.type),
        priority: 'normal',
        flexible: true,
        repeat: 'none',
      });
    }
  }
  return events;
}

/** Erstellt aus einem ErnÃ¤hrungsplan Mahlzeiten-EintrÃ¤ge (als Vorschau). */
export function planToMeals(plan: MealPlan, startDate: Date): Meal[] {
  const meals: Meal[] = [];
  for (const m of plan.meals) {
    const dayIdx = parseDayToIndex(m.day);
    if (dayIdx === null) continue;
    const date = addDays(startDate, dayIdx);
    const slot = (['breakfast', 'lunch', 'dinner', 'snack'].includes(m.slot) ? m.slot : 'lunch') as Meal['slot'];
    meals.push({
      id: `planmeal-${m.day}-${m.slot}-${m.title}`.replace(/\s+/g, '-'),
      date: iso(date),
      slot,
      title: m.title,
      notes: m.notes,
    });
  }
  return meals;
}

/** Wochenplan â†’ Termine (flexibel per Item, optional â†’ mit Hinweis). */
export function weeklyPlanToEvents(plan: WeeklyPlan, startDate: Date): AppEvent[] {
  return plan.items.map(it => {
    const dayIdx = parseDayToIndex(it.day);
    const date = dayIdx === null ? new Date(startDate) : addDays(startDate, dayIdx);
    const start = timeOn(date, it.start_time ?? '17:00');
    const end = new Date(start.getTime() + (it.duration_minutes ?? 60) * 60000);
    const cat = (it.category && it.category in CATEGORIES ? it.category : 'sport') as CategoryKey;
    return {
      id: `wplan-${plan.name}-${it.day}-${it.title}`.replace(/\s+/g, '-'),
      title: it.title,
      description: it.optional ? `${it.description ?? ''} (Optional)` : it.description,
      start: toISODatetime(start),
      end: toISODatetime(end),
      category: cat,
      priority: it.flexible ? 'normal' : 'high',
      flexible: it.flexible ?? true,
      repeat: 'none',
    } as AppEvent;
  });
}

/* =====================================================================
 * Data Exchange 2.0 â€“ erweiterte Exporte (v1, rÃ¼ckwÃ¤rtskompatibel)
 * ===================================================================== */

export type ExportType =
  | 'athlete_profile'
  | 'training_history'
  | 'recovery_history'
  | 'nutrition_history'
  | 'calendar_events'
  | 'weekly_overview'
  | 'complete_profile';

export const EXPORT_LABELS: Record<ExportType, { label: string; hint: string; glyph: string }> = {
  athlete_profile: { label: 'Athleten-Profil', hint: 'Name, Schlafzeiten, Ziele', glyph: 'ðŸ‘¤' },
  training_history: { label: 'Trainingshistorie', hint: 'Letzte Einheiten & PBs', glyph: 'ðŸƒ' },
  recovery_history: { label: 'Recovery-Daten', hint: 'Schlaf, MÃ¼digkeit, Scores', glyph: 'ðŸ’š' },
  nutrition_history: { label: 'ErnÃ¤hrungsdaten', hint: 'Mahlzeiten der letzten 14 Tage', glyph: 'ðŸŽ' },
  calendar_events: { label: 'Kalender (14 Tage)', hint: 'Termine mit FlexibilitÃ¤t', glyph: 'ðŸ“…' },
  weekly_overview: { label: 'WochenÃ¼bersicht', hint: 'Belastung, Erledigtes, Score', glyph: 'ðŸ“ˆ' },
  complete_profile: { label: 'VollstÃ¤ndiges Profil', hint: 'Alles oben zusammen', glyph: 'ðŸ“¦' },
};

export interface AOSEnvelope {
  format: string;
  version: number;
  export_type: ExportType | 'bundle';
  /** ISO-Datum/Uhrzeit des Exports */
  exported_at: string;
  data: Record<string, unknown>;
}

/** BasishÃ¼lle fÃ¼r jeden Export. */
function envelope(export_type: ExportType, data: Record<string, unknown>): AOSEnvelope {
  return {
    format: AOS_FORMAT,
    version: AOS_VERSION,
    export_type,
    exported_at: new Date().toISOString(),
    data,
  };
}

function min5k(db: AthleteDB): number | null {
  const t = db.trainings.filter(x => x.kind === 'run' && x.metrics?.['5km']);
  return t.length ? Math.min(...t.map(x => x.metrics!['5km'])) : null;
}

function recoveryScoreOf(db: AthleteDB, date: string): number | null {
  const e = db.recovery?.find(r => r.date === date);
  if (!e) return null;
  // gleiche Gewichtung wie src/lib/recovery.ts (vereinfacht)
  let s = 100;
  s -= ((e.fatigue ?? 2) - 1) * 9;
  s -= ((e.soreness ?? 1) - 1) * 6;
  s -= (5 - (e.sleepQuality ?? 3)) * 5;
  s -= (5 - (e.wellbeing ?? 3)) * 4;
  return Math.max(0, Math.min(100, Math.round(s)));
}

export function exportAthleteProfile(db: AthleteDB): AOSEnvelope {
  return envelope('athlete_profile', {
    profile: {
      name: db.settings.name,
      wake_time: db.settings.wakeTime,
      bed_time: db.settings.bedTime,
      sleep_goal_hours: db.settings.sleepGoalHours,
      weekly_training_goal: db.settings.weeklyTrainingGoal,
      weekly_project_goal_hours: db.settings.weeklyProjectGoalHours,
    },
    goals: [
      { area: 'training', target: `${db.settings.weeklyTrainingGoal} Einheiten pro Woche` },
      { area: 'projects', target: `${db.settings.weeklyProjectGoalHours} Stunden pro Woche` },
      { area: 'sleep', target: `${db.settings.sleepGoalHours} Stunden pro Nacht` },
    ],
  });
}

export function exportTrainingHistoryV2(db: AthleteDB, limit = 60): AOSEnvelope {
  return envelope('training_history', {
    sessions: db.trainings
      .slice(-limit)
      .map(t => ({
        date: t.date, kind: t.kind, duration_minutes: t.duration,
        distance_km: t.distance ?? null, rpe: t.rpe ?? null, metrics: t.metrics ?? null,
      })),
    personal_bests: {
      '5km_seconds': min5k(db),
    },
  });
}

export function exportRecoveryHistory(db: AthleteDB, days = 30): AOSEnvelope {
  const since = iso(addDays(new Date(), -days));
  return envelope('recovery_history', {
    entries: (db.recovery ?? [])
      .filter(r => r.date >= since)
      .map(r => ({ ...r, computed_score: recoveryScoreOf(db, r.date) })),
  });
}

export function exportNutritionHistory(db: AthleteDB, days = 14): AOSEnvelope {
  const since = iso(addDays(new Date(), -days));
  return envelope('nutrition_history', {
    meals: db.meals.filter(m => m.date >= since),
  });
}

export function exportCalendarEvents(db: AthleteDB, days = 14): AOSEnvelope {
  const start = iso(new Date());
  const end = iso(addDays(new Date(), days));
  return envelope('calendar_events', {
    events: db.events
      .filter(e => e.start >= start && e.start <= end)
      .map(e => ({
        title: e.title, start: e.start, end: e.end,
        category: e.category, flexible: e.flexible, priority: e.priority,
      })),
  });
}

export function exportWeeklyOverview(db: AthleteDB): AOSEnvelope {
  const weekStart = iso(addDays(new Date(), -((new Date().getDay() + 6) % 7)));
  const week = db.trainings.filter(t => t.date >= weekStart);
  const today = iso(new Date());
  return envelope('weekly_overview', {
    week_start: weekStart,
    training_units: week.length,
    training_minutes: week.reduce((s, t) => s + t.duration, 0),
    hard_units: week.filter(t => (t.rpe ?? 0) >= 7).length,
    training_goal: db.settings.weeklyTrainingGoal,
    tasks_open: db.tasks.filter(t => !t.done).length,
    tasks_done: db.tasks.filter(t => t.done).length,
    recovery_today: recoveryScoreOf(db, today),
    load_warning: week.filter(t => (t.rpe ?? 0) >= 7).length >= 3
      ? '3+ intensive Einheiten in Folge' : null,
  });
}

/** VollstÃ¤ndiges Profil â€“ nur auf explizite Auswahl des Nutzers. */
export function exportCompleteProfile(db: AthleteDB): AOSEnvelope {
  const base = envelope('complete_profile', {
    athlete_profile: exportAthleteProfile(db).data,
    training_history: exportTrainingHistoryV2(db).data,
    recovery_history: exportRecoveryHistory(db).data,
    nutrition_history: exportNutritionHistory(db).data,
    calendar_events: exportCalendarEvents(db).data,
    weekly_overview: exportWeeklyOverview(db).data,
  });
  return base;
}

/** Erzeugt den JSON-String fÃ¼r einen gewÃ¤hlten Exporttyp. */
export function exportByType(type: ExportType, db: AthleteDB): string {
  const map: Record<ExportType, (d: AthleteDB) => AOSEnvelope> = {
    athlete_profile: exportAthleteProfile,
    training_history: exportTrainingHistoryV2,
    recovery_history: exportRecoveryHistory,
    nutrition_history: exportNutritionHistory,
    calendar_events: exportCalendarEvents,
    weekly_overview: exportWeeklyOverview,
    complete_profile: exportCompleteProfile,
  };
  return JSON.stringify(map[type](db), null, 2);
}

/* =====================================================================
 * Quick Export: "Kontext fÃ¼r ChatGPT" â€“ datensparsam
 * ===================================================================== */

export interface QuickContext {
  format: string;
  version: number;
  export_type: 'quick_context';
  exported_at: string;
  data: {
    goals: { area: string; target: string }[];
    training_summary: { last_14d: number; minutes: number; hard: number; best_5km: number | null };
    weekly_load: { units: number; minutes: number; hard_units: number; goal: number };
    recovery: { score_today: number | null; avg_sleep_last_7: number | null };
    available_times: { weekday: string; free_hours: number }[];
    commitments: { title: string; day: string; flexible: boolean }[];
  };
}

function freeHoursPerWeekday(db: AthleteDB): { weekday: string; free_hours: number }[] {
  // Grobe SchÃ¤tzung: 16 wache Stunden minus terminierte Stunden pro Wochentag
  const out: { weekday: string; free_hours: number }[] = [];
  const wake = db.settings.wakeTime, bed = db.settings.bedTime;
  const [wh, wm] = wake.split(':').map(Number);
  const [bh, bm] = bed.split(':').map(Number);
  let awake = bh - wh; if (awake <= 0) awake += 24;
  awake += (bm - wm) / 60;

  for (let d = 0; d < 7; d++) {
    const busy = db.events
      .filter(e => new Date(e.start).getDay() === (d + 1) % 7)
      .reduce((s, e) => {
        const a = new Date(e.start), b = new Date(e.end);
        return s + (b.getTime() - a.getTime()) / 3.6e6;
      }, 0);
    out.push({
      weekday: WD_EN[d],
      free_hours: Math.max(0, Math.round((awake - busy) * 10) / 10),
    });
  }
  return out;
}

/** Datensparsamer Kontext fÃ¼r ChatGPT â€“ keine Titel, keine Ortsangaben. */
export function buildQuickContext(db: AthleteDB): QuickContext {
  const since14 = iso(addDays(new Date(), -14));
  const weekStart = iso(addDays(new Date(), -((new Date().getDay() + 6) % 7)));
  const recent = db.trainings.filter(t => t.date >= since14);
  const week = db.trainings.filter(t => t.date >= weekStart);

  // Ã˜ Schlaf der letzten 7 Tage
  const last7 = (db.recovery ?? []).filter(r => r.date >= iso(addDays(new Date(), -7)));
  const avgSleep = last7.length
    ? Math.round((last7.reduce((s, r) => s + (r.sleepHours ?? 0), 0) / last7.length) * 10) / 10
    : null;

  const today = iso(new Date());

  return {
    format: AOS_FORMAT,
    version: AOS_VERSION,
    export_type: 'quick_context',
    exported_at: new Date().toISOString(),
    data: {
      goals: [
        { area: 'training', target: `${db.settings.weeklyTrainingGoal} Einheiten/Woche` },
        { area: 'projects', target: `${db.settings.weeklyProjectGoalHours} h/Woche` },
        { area: 'sleep', target: `${db.settings.sleepGoalHours} h/Nacht` },
      ],
      training_summary: {
        last_14d: recent.length,
        minutes: recent.reduce((s, t) => s + t.duration, 0),
        hard: recent.filter(t => (t.rpe ?? 0) >= 7).length,
        best_5km: min5k(db),
      },
      weekly_load: {
        units: week.length,
        minutes: week.reduce((s, t) => s + t.duration, 0),
        hard_units: week.filter(t => (t.rpe ?? 0) >= 7).length,
        goal: db.settings.weeklyTrainingGoal,
      },
      recovery: {
        score_today: recoveryScoreOf(db, today),
        avg_sleep_last_7: avgSleep,
      },
      available_times: freeHoursPerWeekday(db),
      commitments: db.events
        .filter(e => e.start >= today && !e.flexible)
        .slice(0, 15)
        .map(e => ({ title: e.title, day: e.start.slice(0, 10), flexible: e.flexible })),
    },
  };
}

export function quickContextJson(db: AthleteDB): string {
  return JSON.stringify(buildQuickContext(db), null, 2);
}

/* =====================================================================
 * Importhistorie & Planversionierung (persistent im AsyncStorage)
 * ===================================================================== */

export interface ImportRecord {
  id: string;
  /** ISO datetime */
  imported_at: string;
  plan_type: 'training_plan' | 'meal_plan' | 'weekly_schedule';
  plan_name: string;
  items_imported: number;
  conflicts_detected: number;
  status: 'imported' | 'partial' | 'discarded';
  /** Roh-JSON des Plans (fÃ¼r Re-Import/Anzeige) */
  raw?: string;
}

export interface PlanVersion {
  id: string;
  plan_type: ImportRecord['plan_type'];
  name: string;
  /** ISO datetime */
  created_at: string;
  raw: string;
}

const HISTORY_KEY = 'athleticos.ai.imports.v1';
const VERSIONS_KEY = 'athleticos.ai.planversions.v1';

async function readList<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch { return []; }
}

async function writeList<T>(key: string, list: T[]): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(list));
}

export const getImportHistory = () => readList<ImportRecord>(HISTORY_KEY);
export const getPlanVersions = () => readList<PlanVersion>(VERSIONS_KEY);

/**
 * Speichert einen Import (historie) und versioniert den Plan.
 * Dedup: identischer Plan-Hash innerhalb 24h â†’ status "discarded".
 */
export async function recordImport(rec: Omit<ImportRecord, 'id' | 'imported_at'>, rawPlan: string): Promise<ImportRecord> {
  const history = await getImportHistory();
  const now = Date.now();
  const hash = rawPlan.replace(/\s/g, '');
  const dup = history.find(h =>
    (h.raw ?? '').replace(/\s/g, '') === hash && now - new Date(h.imported_at).getTime() < 864e5);
  const record: ImportRecord = {
    ...rec,
    id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    imported_at: new Date().toISOString(),
    status: dup ? 'discarded' : rec.status,
  };
  await writeList(HISTORY_KEY, [record, ...history].slice(0, 100));

  // Versionierung: alte PlÃ¤ne bleiben erhalten
  if (!dup) {
    const versions = await getPlanVersions();
    versions.unshift({
      id: record.id,
      plan_type: rec.plan_type,
      name: rec.plan_name,
      created_at: record.imported_at,
      raw: rawPlan,
    });
    await writeList(VERSIONS_KEY, versions.slice(0, 50));
  }
  return record;
}

/* =====================================================================
 * Erweiterte Planvorschau-Validierung
 * ===================================================================== */

export interface PlanIssue {
  severity: 'error' | 'warning' | 'info';
  item: string;
  message: string;
}

export interface PlanPreview {
  events: AppEvent[];
  meals: { date: string; slot: string; title: string; notes?: string }[];
  issues: PlanIssue[];
  conflicts: { proposed: AppEvent; with: AppEvent }[];
  free: AppEvent[];
}

const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** Tiefenvalidierung eines Plans inkl. Konflikten und Feldfehlern. */
export function buildPlanPreview(
  plan: TrainingPlan | MealPlan | WeeklyPlan,
  planType: 'training_plan' | 'meal_plan' | 'weekly_schedule',
  existing: AppEvent[],
): PlanPreview {
  const issues: PlanIssue[] = [];
  let events: AppEvent[] = [];
  let meals: PlanPreview['meals'] = [];

  const unknownCat = (cat?: string) =>
    cat && !(cat in CATEGORIES) ? `Unbekannte Kategorie "${cat}"` : null;

  if (planType === 'training_plan') {
    const p = plan as TrainingPlan;
    if (!p.name) issues.push({ severity: 'warning', item: 'Plan', message: 'Kein Planname gesetzt â€“ wird "Importierter Trainingsplan" genannt.' });
    for (const s of p.sessions) {
      if (!s.title) issues.push({ severity: 'error', item: 'Session', message: 'Einheit ohne Titel (Pflichtfeld).' });
      if (parseDayToIndex(s.day) === null)
        issues.push({ severity: 'error', item: s.title || 'Session', message: `UngÃ¼ltiger Tag "${s.day}".` });
      if (s.duration_minutes !== undefined && (isNaN(s.duration_minutes) || s.duration_minutes <= 0))
        issues.push({ severity: 'error', item: s.title || 'Session', message: `UngÃ¼ltige Dauer (${s.duration_minutes}).` });
      if (s.start_time && !TIME_RE.test(s.start_time))
        issues.push({ severity: 'error', item: s.title || 'Session', message: `UngÃ¼ltige Startzeit "${s.start_time}" (HH:MM erwartet).` });
      const uc = unknownCat(s.type);
      if (uc) issues.push({ severity: 'info', item: s.title || 'Session', message: uc });
    }
    events = planToEvents(p, nextMondayRef());
  } else if (planType === 'meal_plan') {
    const p = plan as MealPlan;
    for (const m of p.meals) {
      if (!m.title) issues.push({ severity: 'error', item: 'Mahlzeit', message: 'Mahlzeit ohne Titel (Pflichtfeld).' });
      if (parseDayToIndex(m.day) === null)
        issues.push({ severity: 'error', item: m.title || 'Mahlzeit', message: `UngÃ¼ltiger Tag "${m.day}".` });
      if (!['breakfast', 'lunch', 'dinner', 'snack'].includes(m.slot))
        issues.push({ severity: 'warning', item: m.title || 'Mahlzeit', message: `Unbekanntes Zeitfenster "${m.slot}" â€“ wird "Mittag" zugeordnet.` });
    }
    meals = planToMeals(p, nextMondayRef());
  } else {
    const p = plan as WeeklyPlan;
    for (const it of p.items) {
      if (!it.title) issues.push({ severity: 'error', item: 'Element', message: 'Element ohne Titel (Pflichtfeld).' });
      if (parseDayToIndex(it.day) === null)
        issues.push({ severity: 'error', item: it.title || 'Element', message: `UngÃ¼ltiger Tag "${it.day}".` });
      if (it.start_time && !TIME_RE.test(it.start_time))
        issues.push({ severity: 'error', item: it.title || 'Element', message: `UngÃ¼ltige Startzeit "${it.start_time}".` });
      const uc = unknownCat(it.category);
      if (uc) issues.push({ severity: 'info', item: it.title || 'Element', message: uc });
    }
    events = weeklyPlanToEvents(p, nextMondayRef());
  }

  // Konflikte & Ãœberschneidungen innerhalb des Plans selbst
  const report = checkConflicts(events, existing);
  for (const c of report.conflicts) {
    issues.push({
      severity: 'warning', item: c.proposed.title,
      message: `Ãœberschneidung mit bestehendem Termin â€ž${c.with.title}â€œ.`,
    });
  }
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      const a = events[i], b = events[j];
      if (fromISODatetime(a.start) < fromISODatetime(b.end) && fromISODatetime(b.start) < fromISODatetime(a.end)) {
        issues.push({ severity: 'warning', item: a.title, message: `Ãœberschneidung innerhalb des Plans mit â€ž${b.title}â€œ.` });
      }
    }
  }

  return { events, meals, issues, conflicts: report.conflicts, free: report.free };
}

function nextMondayRef(): Date {
  const d = new Date();
  const add = ((8 - d.getDay()) % 7) || 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add);
}

/** Async-Speicher fÃ¼r aiBridge-Funktionen */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkConflicts } from './scheduler';
import { fromISODatetime } from './date';

