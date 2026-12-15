import { Stack } from "expo-router";
import { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { colors } from "../src/theme";
import { loadDB, registerPersistence } from "../src/lib/store";
import { syncNotifications } from "../src/lib/notifications";
import { useDB } from "../src/lib/store";

/**
 * Root-Layout: Ein Stack über der Tab-Navigation.
 * WICHTIG: Die Tab-Leiste lebt im (tabs)-Layout; ai-coach/recovery/plan-studio
 * liegen als pushed Screens darüber (wie Subscreens im Sani-Planer).
 */
export default function RootLayout() {
  const db = useDB();
  useEffect(() => {
    loadDB();
    const unregister = registerPersistence(); // Flush bei Hintergrund
    return unregister;
  }, []);
  useEffect(() => {
    // Verzögert + nur einmal pro Substanziel-Änderung; syncNotifications ist
    // ein no-op, wenn expo-notifications nicht verfügbar ist (Expo Go).
    const t = setTimeout(() => syncNotifications(db), 2500);
    return () => clearTimeout(t);
  }, [db.events.length, db.meals.length, db.tasks.length, db.settings.bedTime, db.settings.notificationsEnabled]);

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="ai-coach" />
        <Stack.Screen name="recovery" />
        <Stack.Screen name="plan-studio" />
        <Stack.Screen name="strength" />
        <Stack.Screen name="nutrition" />
        <Stack.Screen name="timetable" />
        <Stack.Screen name="progress" />
      </Stack>
    </>
  );
}
