"use strict";
/** Datums- & Zeithelfer (Anleihen am Sani-Planer: iso/parse/addDays) */
Object.defineProperty(exports, "__esModule", { value: true });
exports.greeting = exports.fmtDuration = exports.durationMin = exports.toISODatetime = exports.fromISODatetime = exports.timeOn = exports.fmtTime = exports.fmtShort = exports.fmtDate = exports.startOfWeek = exports.addDays = exports.parseISO = exports.iso = exports.MONTHS = exports.WDL = exports.WD_EN = exports.WD = void 0;
exports.WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
exports.WD_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
exports.WDL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
exports.MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
exports.iso = iso;
const parseISO = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
};
exports.parseISO = parseISO;
const addDays = (d, n) => {
    const r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
};
exports.addDays = addDays;
const startOfWeek = (d) => {
    // Woche startet Montag
    const r = new Date(d);
    const day = (r.getDay() + 6) % 7;
    r.setDate(r.getDate() - day);
    r.setHours(0, 0, 0, 0);
    return r;
};
exports.startOfWeek = startOfWeek;
const fmtDate = (d) => `${exports.WD[d.getDay()]}, ${d.getDate()}. ${exports.MONTHS[d.getMonth()]}`;
exports.fmtDate = fmtDate;
const fmtShort = (d) => `${d.getDate()}. ${exports.MONTHS[d.getMonth()].slice(0, 3)}`;
exports.fmtShort = fmtShort;
const fmtTime = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
exports.fmtTime = fmtTime;
/** "07:55" -> Date am selben Tag */
const timeOn = (d, t) => {
    const [h, m] = t.split(':').map(Number);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m || 0);
};
exports.timeOn = timeOn;
/** ISO-String -> Date (lokal) */
const fromISODatetime = (s) => {
    const [datePart, timePart] = s.split('T');
    const d = (0, exports.parseISO)(datePart);
    if (timePart) {
        const [h, m] = timePart.split(':').map(Number);
        d.setHours(h, m || 0);
    }
    return d;
};
exports.fromISODatetime = fromISODatetime;
const toISODatetime = (d) => `${(0, exports.iso)(d)}T${(0, exports.fmtTime)(d)}`;
exports.toISODatetime = toISODatetime;
/** Dauer in Minuten zwischen zwei ISO-Datetimes */
const durationMin = (start, end) => Math.max(0, Math.round(((0, exports.fromISODatetime)(end).getTime() - (0, exports.fromISODatetime)(start).getTime()) / 60000));
exports.durationMin = durationMin;
/** mm:ss für Pace/Zeiten */
const fmtDuration = (totalSec) => {
    const s = Math.round(totalSec);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h > 0
        ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
        : `${m}:${String(sec).padStart(2, '0')}`;
};
exports.fmtDuration = fmtDuration;
const greeting = (d) => {
    const h = d.getHours();
    if (h < 5)
        return 'Gute Nacht';
    if (h < 11)
        return 'Guten Morgen';
    if (h < 18)
        return 'Guten Tag';
    return 'Guten Abend';
};
exports.greeting = greeting;
