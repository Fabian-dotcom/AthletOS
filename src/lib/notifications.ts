/**
 * Benachrichtigungen – lokale Notifications (expo-notifications).
 *
 * WICHTIG (Expo Go / SDK 53+): Das Modul hat in Expo Go auf Android nur
 * eingeschränkten Funktionsumfang und kann beim Modul-Load fehlen
 * ("EventEmitter of undefined"). Deshalb:
 *  - try/catch-require statt Top-Level-Import (App startet immer)
 *  - setNotificationHandler nur setzen, wenn das Modul vorhanden ist
 *  - alle API-Aufrufe no-op, wenn nicht verfügbar
 *
 * Für volle Funktionalität: Development Build (`npx expo run:android`)
 * oder EAS-Build. Local notifications funktionieren dort vollständig.
 */
import { Platform } from 'react-native';
import { AthleteDB } from './types';
import { fromISODatetime, timeOn, iso, addDays } from './date';

// Modul optional laden – Expo Go auf Android kann es fehlen/limitiert sein.
type NotificationsModule = typeof import('expo-notifications') | null;
let Notifications: NotificationsModule = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  Notifications = require('expo-notifications');
} catch {
  Notifications = null;
}

const SUPPORTED = !!Notifications;

if (SUPPORTED && Notifications) {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch { /* ignore */ }
}

const PREFIX = 'aos';

export async function ensurePermission(): Promise<boolean> {
  if (!SUPPORTED || !Notifications) return false;
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    const req = await Notifications.requestPermissionsAsync();
    return req.granted;
  } catch { return false; }
}

async function androidChannel() {
  if (!SUPPORTED || !Notifications) return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('athleticos', {
        name: 'ATHLETIC OS',
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: '#FC5200',
      });
    }
  } catch { /* ignore */ }
}

/** Alle geplanten App-Notifications löschen und neu aufbauen. */
export async function rebuildSchedule(db: AthleteDB): Promise<number> {
  if (!SUPPORTED || !Notifications) return 0;
  if (!db.settings.notificationsEnabled) {
    try { await Notifications.cancelAllScheduledNotificationsAsync(); } catch { }
    return 0;
  }
  if (!(await ensurePermission())) return 0;
  await androidChannel();
  try { await Notifications.cancelAllScheduledNotificationsAsync(); } catch { }

  let count = 0;
  const schedule = async (date: Date, title: string, body: string, idSuffix: string) => {
    if (date.getTime() <= Date.now()) return;
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: `${PREFIX}-${idSuffix}`,
        content: { title, body },
        trigger: date as unknown as import('expo-notifications').NotificationTriggerInput,
      });
      count++;
    } catch { /* ignore single failure */ }
  };

  const today = iso(new Date());

  // Termine (30 Min. vorher), 7 Tage Horizon
  for (let i = 0; i < 7; i++) {
    const day = addDays(new Date(), i);
    for (const e of db.events.filter(ev => iso(fromISODatetime(ev.start)) === iso(day))) {
      await schedule(
        new Date(fromISODatetime(e.start).getTime() - 30 * 60000),
        'Termin in 30 Minuten',
        `${e.title} – ${fmtHM(fromISODatetime(e.start))}`,
        `ev-${e.id}`,
      );
    }
  }

  // Mahlzeiten-Erinnerungen (heutige mit Uhrzeit)
  if (db.settings.mealReminders) {
    for (const m of db.meals.filter(m => m.date === today && m.time)) {
      await schedule(timeOn(new Date(), m.time!), 'Mahlzeit', m.title, `meal-${m.id}`);
    }
  }

  // Schlafenszeit-Erinnerung
  {
    const t = timeOn(new Date(), db.settings.bedTime);
    if (t.getTime() > Date.now()) {
      await schedule(t, 'Schlafenszeit', `Ziel: ${db.settings.sleepGoalHours} h Schlaf. Schlaf hat Vorrang.`, 'bedtime');
    }
  }

  // Aufgaben-Deadlines (heute fällig, 8 Uhr)
  for (const t of db.tasks.filter(t => !t.done && t.due === today)) {
    await schedule(timeOn(new Date(), '08:00'), 'Aufgabe fällig', t.title, `task-${t.id}`);
  }

  return count;
}

function fmtHM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Nach App-Start aufrufen: baut den Zeitplan neu auf (idempotent, no-op in Expo Go). */
export async function syncNotifications(db: AthleteDB): Promise<number> {
  if (!SUPPORTED) return 0;
  try { return await rebuildSchedule(db); } catch { return 0; }
}
