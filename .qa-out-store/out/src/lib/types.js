"use strict";
/**
 * ATHLETIC OS – Datenmodell
 * Struktur angelehnt an den Sani-Planer (core.js): versionierte Persistenz,
 * Legacy-Keys, klare CRUD-Typen. Alle Zeiten als ISO-Strings.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.emptyDB = exports.SUBJECT_ACTIVE_FROM_KEY = exports.SUBJECT_PAUSED_MONTH_KEY = exports.DEFAULT_SETTINGS = exports.SPORT_META = exports.CATEGORIES = exports.DB_KEY = exports.DB_VERSION = void 0;
exports.DB_VERSION = 1;
exports.DB_KEY = 'athleticos.db.v1';
exports.CATEGORIES = {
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
exports.SPORT_META = {
    run: { label: 'Laufen', color: '#2F8F6B', unit: 'km' },
    strength: { label: 'Krafttraining', color: '#D2588F', unit: 'Sätze' },
    rowing: { label: 'Rudern', color: '#1F8FA0', unit: 'km' },
    sprint: { label: 'Sprinten', color: '#C8741F', unit: 'm' },
};
exports.DEFAULT_SETTINGS = {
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
exports.SUBJECT_PAUSED_MONTH_KEY = 'subjectPausedMonth';
exports.SUBJECT_ACTIVE_FROM_KEY = 'subjectActiveFromMonth';
const emptyDB = () => ({
    version: exports.DB_VERSION,
    events: [],
    tasks: [],
    trainings: [],
    meals: [],
    sleep: [],
    projects: [],
    subjects: [],
    settings: { ...exports.DEFAULT_SETTINGS },
});
exports.emptyDB = emptyDB;
