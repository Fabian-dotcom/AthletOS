/** Datums- & Zeithelfer (Anleihen am Sani-Planer: iso/parse/addDays) */

export const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WD_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WDL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const parseISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};

export const startOfWeek = (d: Date) => {
  // Woche startet Montag
  const r = new Date(d);
  const day = (r.getDay() + 6) % 7;
  r.setDate(r.getDate() - day);
  r.setHours(0, 0, 0, 0);
  return r;
};

export const fmtDate = (d: Date) => `${WD[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`;
export const fmtShort = (d: Date) => `${d.getDate()}. ${MONTHS[d.getMonth()].slice(0, 3)}`;

export const fmtTime = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** "07:55" -> Date am selben Tag */
export const timeOn = (d: Date, t: string) => {
  const [h, m] = t.split(':').map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m || 0);
};

/** ISO-String -> Date (lokal) */
export const fromISODatetime = (s: string) => {
  const [datePart, timePart] = s.split('T');
  const d = parseISO(datePart);
  if (timePart) {
    const [h, m] = timePart.split(':').map(Number);
    d.setHours(h, m || 0);
  }
  return d;
};

export const toISODatetime = (d: Date) => `${iso(d)}T${fmtTime(d)}`;

/** Dauer in Minuten zwischen zwei ISO-Datetimes */
export const durationMin = (start: string, end: string) =>
  Math.max(0, Math.round((fromISODatetime(end).getTime() - fromISODatetime(start).getTime()) / 60000));

/** mm:ss für Pace/Zeiten */
export const fmtDuration = (totalSec: number) => {
  const s = Math.round(totalSec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
};

export const greeting = (d: Date) => {
  const h = d.getHours();
  if (h < 5) return 'Gute Nacht';
  if (h < 11) return 'Guten Morgen';
  if (h < 18) return 'Guten Tag';
  return 'Guten Abend';
};
