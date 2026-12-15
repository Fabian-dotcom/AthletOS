"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.subjectOptions = exports.deletePlanExercise = exports.addPlanExercise = exports.deleteWorkoutPlan = exports.updateWorkoutPlan = exports.addWorkoutPlan = exports.recipeToShopping = exports.clearDoneShopping = exports.deleteShoppingItem = exports.toggleShoppingItem = exports.addShoppingItem = exports.deleteRecipe = exports.addRecipe = exports.updateSettings = exports.upsertRecovery = exports.addMealsBulk = exports.addTasksBulk = exports.addEventsBulk = exports.deleteSubject = exports.addSubject = exports.toggleProjectTask = exports.addProjectTask = exports.deleteProject = exports.updateProject = exports.addProject = exports.upsertSleep = exports.deleteMeal = exports.addMeal = exports.deleteTraining = exports.addTraining = exports.deleteTask = exports.toggleTask = exports.addTask = exports.deleteEvent = exports.updateEvent = exports.addEvent = exports.getDB = void 0;
exports.flushStore = flushStore;
exports.registerPersistence = registerPersistence;
exports.loadDB = loadDB;
exports.useDB = useDB;
exports.useSettings = useSettings;
exports.setSubjectPausedMonth = setSubjectPausedMonth;
exports.setSubjectActiveFrom = setSubjectActiveFrom;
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
const useSyncExternalStore = () => { };
const AppState = { addEventListener: () => ({ remove: () => { } }) };
const async_storage_1 = __importDefault(require("@react-native-async-storage/async-storage"));
const types_1 = require("../src/lib/types");
let db = (0, types_1.emptyDB)();
let loaded = false;
const listeners = new Set();
const emit = () => { for (const l of listeners)
    l(); };
let saveTimer = null;
function persist() {
    if (saveTimer)
        clearTimeout(saveTimer);
    saveTimer = setTimeout(flushStore, 300);
}
/** Schreibt den aktuellen Stand sofort (auch bei App-Wechsel in Hintergrund). */
async function flushStore() {
    if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
    }
    try {
        await async_storage_1.default.setItem(types_1.DB_KEY, JSON.stringify(db));
    }
    catch { /* ignore */ }
}
/** AppState-Listener: einmalig registriert (App-Start). */
function registerPersistence() {
    const sub = AppState.addEventListener('change', (state) => {
        if (state === 'background' || state === 'inactive')
            flushStore();
    });
    return () => sub.remove();
}
async function loadDB() {
    if (loaded)
        return db;
    loaded = true;
    try {
        const raw = await async_storage_1.default.getItem(types_1.DB_KEY);
        if (raw) {
            try {
                db = normalize(JSON.parse(raw));
            }
            catch {
                // Defektes JSON: Rohdaten sichern, dann neu starten (kein stiller Datenverlust)
                await async_storage_1.default.setItem(`${types_1.DB_KEY}.broken`, raw).catch(() => { });
                db = (0, types_1.emptyDB)();
            }
        }
    }
    catch {
        db = (0, types_1.emptyDB)();
    }
    emit();
    return db;
}
/** Migration v(n-1)→v(n): pro Stufe eine Funktion. Gerüst für künftige Schemen. */
function migrate(raw) {
    let data = { ...raw };
    // if (data.version === 1) { data = migrateV1ToV2(data); }
    data.version = types_1.DB_VERSION;
    return normalize(data);
}
/** Migration/Reparatur: fehlende Felder ergänzen (Sani-Planer-Muster). */
function normalize(raw) {
    const base = (0, types_1.emptyDB)();
    const merged = {
        ...base,
        ...raw,
        settings: { ...base.settings, ...(raw.settings ?? {}) },
        version: types_1.DB_VERSION,
    };
    for (const key of ['events', 'tasks', 'trainings', 'meals', 'sleep', 'projects', 'subjects', 'recovery', 'recipes', 'shopping', 'workoutPlans']) {
        if (!Array.isArray(merged[key])) {
            merged[key] = [];
        }
    }
    return merged;
}
const getDB = () => db;
exports.getDB = getDB;
const subscribe = (l) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** React-Hook: liefert die aktuelle DB und triggert Re-Render bei Änderung. */
function useDB() {
    useSyncExternalStore(subscribe, exports.getDB, exports.getDB);
    return db;
}
function useSettings() {
    return useDB().settings;
}
/* ---------- CRUD (immutable: neue DB-Referenz je Änderung) ---------- */
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
function mutate(fn) {
    // Shadow-Copy: fn arbeitet auf einer flachen Kopie; das Ergebnis ersetzt db.
    // Arrays, die fn ändert, sind dann neue Referenzen → Konsumenten re-rendern.
    const draft = {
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
const addEvent = (e) => mutate(d => { d.events.push({ ...e, id: uid() }); });
exports.addEvent = addEvent;
const updateEvent = (id, patch) => mutate(d => { const e = d.events.find(x => x.id === id); if (e)
    Object.assign(e, patch); });
exports.updateEvent = updateEvent;
const deleteEvent = (id) => mutate(d => { d.events = d.events.filter(x => x.id !== id); });
exports.deleteEvent = deleteEvent;
/* Tasks */
const addTask = (t) => mutate(d => { d.tasks.push({ ...t, id: uid(), createdAt: new Date().toISOString() }); });
exports.addTask = addTask;
const toggleTask = (id) => mutate(d => { const t = d.tasks.find(x => x.id === id); if (t)
    t.done = !t.done; });
exports.toggleTask = toggleTask;
const deleteTask = (id) => mutate(d => { d.tasks = d.tasks.filter(x => x.id !== id); });
exports.deleteTask = deleteTask;
/* Training */
const addTraining = (t) => mutate(d => { d.trainings.push({ ...t, id: uid() }); });
exports.addTraining = addTraining;
const deleteTraining = (id) => mutate(d => { d.trainings = d.trainings.filter(x => x.id !== id); });
exports.deleteTraining = deleteTraining;
/* Meals */
const addMeal = (m) => mutate(d => { d.meals.push({ ...m, id: uid() }); });
exports.addMeal = addMeal;
const deleteMeal = (id) => mutate(d => { d.meals = d.meals.filter(x => x.id !== id); });
exports.deleteMeal = deleteMeal;
/* Sleep (auch für Garmin-Import genutzt) */
const upsertSleep = (r) => mutate(d => {
    const i = d.sleep.findIndex(s => s.date === r.date);
    if (i >= 0)
        d.sleep[i] = { ...d.sleep[i], ...r, id: d.sleep[i].id };
    else
        d.sleep.push({ ...r, id: uid() });
});
exports.upsertSleep = upsertSleep;
/* Projects */
const addProject = (p) => mutate(d => { d.projects.push({ ...p, id: uid(), createdAt: new Date().toISOString() }); });
exports.addProject = addProject;
const updateProject = (id, patch) => mutate(d => { const p = d.projects.find(x => x.id === id); if (p)
    Object.assign(p, patch); });
exports.updateProject = updateProject;
const deleteProject = (id) => mutate(d => { d.projects = d.projects.filter(x => x.id !== id); });
exports.deleteProject = deleteProject;
const addProjectTask = (projectId, title) => mutate(d => {
    const p = d.projects.find(x => x.id === projectId);
    if (p)
        p.tasks.push({ id: uid(), title, done: false });
});
exports.addProjectTask = addProjectTask;
const toggleProjectTask = (projectId, taskId) => mutate(d => {
    const p = d.projects.find(x => x.id === projectId);
    const t = p?.tasks.find(x => x.id === taskId);
    if (t)
        t.done = !t.done;
});
exports.toggleProjectTask = toggleProjectTask;
/* Subjects (Stundenplan) */
const addSubject = (s) => mutate(d => { d.subjects.push({ ...s, id: uid() }); });
exports.addSubject = addSubject;
const deleteSubject = (id) => mutate(d => { d.subjects = d.subjects.filter(x => x.id !== id); });
exports.deleteSubject = deleteSubject;
/* Bulk-Import (AI Bridge): ersetzt nie bestehende Daten, nur additiv. */
const addEventsBulk = (list) => mutate(d => { for (const e of list)
    d.events.push({ ...e, id: uid() }); });
exports.addEventsBulk = addEventsBulk;
const addTasksBulk = (list) => mutate(d => { for (const t of list)
    d.tasks.push({ ...t, id: uid(), createdAt: new Date().toISOString() }); });
exports.addTasksBulk = addTasksBulk;
const addMealsBulk = (list) => mutate(d => { for (const m of list)
    d.meals.push({ ...m, id: uid() }); });
exports.addMealsBulk = addMealsBulk;
const upsertRecovery = (r) => mutate(d => {
    const list = (d.recovery ?? (d.recovery = []));
    const i = list.findIndex(x => x.date === r.date);
    if (i >= 0)
        list[i] = { ...list[i], ...r };
    else
        list.push(r);
});
exports.upsertRecovery = upsertRecovery;
/* Settings */
const updateSettings = (patch) => mutate(d => { Object.assign(d.settings, patch); });
exports.updateSettings = updateSettings;
/* Ernährung v2: Rezepte & Einkaufsliste */
const addRecipe = (r) => mutate(d => { d.recipes.push({ ...r, id: uid() }); });
exports.addRecipe = addRecipe;
const deleteRecipe = (id) => mutate(d => { d.recipes = d.recipes.filter(x => x.id !== id); });
exports.deleteRecipe = deleteRecipe;
const addShoppingItem = (i) => mutate(d => { d.shopping.push({ ...i, id: uid(), done: false }); });
exports.addShoppingItem = addShoppingItem;
const toggleShoppingItem = (id) => mutate(d => { const i = d.shopping.find(x => x.id === id); if (i)
    i.done = !i.done; });
exports.toggleShoppingItem = toggleShoppingItem;
const deleteShoppingItem = (id) => mutate(d => { d.shopping = d.shopping.filter(x => x.id !== id); });
exports.deleteShoppingItem = deleteShoppingItem;
const clearDoneShopping = () => mutate(d => { d.shopping = d.shopping.filter(x => !x.done); });
exports.clearDoneShopping = clearDoneShopping;
/** Rezept → Einkaufsliste (Zutaten als Items, dedupliziert) */
const recipeToShopping = (recipeId) => mutate(d => {
    const r = d.recipes.find(x => x.id === recipeId);
    if (!r)
        return;
    for (const ing of r.ingredients) {
        const exists = d.shopping.some(x => x.title.toLowerCase() === ing.toLowerCase() && !x.done);
        if (!exists)
            d.shopping.push({ id: uid(), title: ing, done: false, recipeId });
    }
});
exports.recipeToShopping = recipeToShopping;
/* Krafttraining v2: Workout-Pläne */
const addWorkoutPlan = (p) => mutate(d => { d.workoutPlans.push({ ...p, id: uid(), createdAt: new Date().toISOString() }); });
exports.addWorkoutPlan = addWorkoutPlan;
const updateWorkoutPlan = (id, patch) => mutate(d => { const p = d.workoutPlans.find(x => x.id === id); if (p)
    Object.assign(p, patch); });
exports.updateWorkoutPlan = updateWorkoutPlan;
const deleteWorkoutPlan = (id) => mutate(d => { d.workoutPlans = d.workoutPlans.filter(x => x.id !== id); });
exports.deleteWorkoutPlan = deleteWorkoutPlan;
const addPlanExercise = (planId, e) => mutate(d => {
    const p = d.workoutPlans.find(x => x.id === planId);
    if (p)
        p.exercises.push({ ...e, id: uid() });
});
exports.addPlanExercise = addPlanExercise;
const deletePlanExercise = (planId, exId) => mutate(d => {
    const p = d.workoutPlans.find(x => x.id === planId);
    if (p)
        p.exercises = p.exercises.filter(x => x.id !== exId);
});
exports.deletePlanExercise = deletePlanExercise;
/* Stundenplan: Pausen-/Aktiv-Regeln (z. B. Rudern pausiert ab März) */
exports.subjectOptions = {};
function setSubjectPausedMonth(subjectId, month) {
    if (month === undefined)
        delete exports.subjectOptions[subjectId];
    else
        exports.subjectOptions[subjectId] = { ...exports.subjectOptions[subjectId], pausedMonth: month };
}
function setSubjectActiveFrom(subjectId, month) {
    if (month === undefined)
        delete exports.subjectOptions[subjectId];
    else
        exports.subjectOptions[subjectId] = { ...exports.subjectOptions[subjectId], activeFromMonth: month };
}
