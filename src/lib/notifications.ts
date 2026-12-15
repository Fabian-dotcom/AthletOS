/**
 * Benachrichtigungen – lokale Push-Notifications (expo-notifications).
 *
 * Geplant werden: Termine (30 Min. vorher), Trainingsbeginn, Mahlzeiten,
 * Schlafenszeit, Aufgaben-Deadlines. Alles konfigurierbar über Settings.
 * Keine Remote-Push, kein Server nötig.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { AthleteDB } from './types';
import { fromISODatetime, toISODatetime, timeOn, iso, addDays } from './date';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const PERFIX = 'aos';

export async function ensurePermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

async function androidChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('athleticos', {
      name: 'ATHLETIC OS',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#FC5200',
    });
  }
}

/** Alle geplanten App-Notifications löschen und neu aufbauen. */
export async function rebuildSchedule(db: AthleteDB): Promise<number> {
  if (!db.settings.notificationsEnabled) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    return 0;
  }
  if (!(await ensurePermission())) return 0;
  await androidChannel();
  await Notifications.cancelAllScheduledNotificationsAsync();

  let count = 0;
  const schedule = async (date: Date, title: string, body: string, idSuffix: string) => {
    if (date.getTime() <= Date.now()) return;
    await Notifications.scheduleNotificationAsync({
      identifier: `${PERFIX}-${idSuffix}`,
      content: { title, body },
      trigger: date as unknown as Notifications.NotificationTriggerInput,
    });
    count++;
  };

  const today = iso(new Date());

  // Termine (inkl. Wiederholungen & Stundenplan über 7 Tage), 30 Min. vorher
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

  // Mahlzeiten-Erinnerungen (nur heutige, wenn times gesetzt)
  if (db.settings.mealReminders) {
    for (const m of db.meals.filter(m => m.date === today && m.time)) {
      await schedule(
        timeOn(new Date(), m.time!),
        'Mahlzeit',
        m.title,
        `meal-${m.id}`,
      );
    }
  }

  // Schlafenszeit-Erinnerung (täglich, aus Settings)
  {
    const t = timeOn(new Date(), db.settings.bedTime);
    if (t.getTime() > Date.now()) {
      await schedule(t, 'Schlafenszeit', `Ziel: ${db.settings.sleepGoalHours} h Schlaf. Schlaf hat Vorrang.`, 'bedtime');
    }
  }

  // Aufgaben-Deadlines (heute fällig, morgens 8 Uhr)
  for (const t of db.tasks.filter(t => !t.done && t.due === today)) {
    await schedule(timeOn(new Date(), '08:00'), 'Aufgabe fällig', t.title, `task-${t.id}`);
  }

  return count;
}

function fmtHM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Nach App-Start aufrufen: baut den Zeitplan neu auf (idempotent). */
export async function syncNotifications(db: AthleteDB): Promise<number> {
  try { return await rebuildSchedule(db); } catch { return 0; }
}
