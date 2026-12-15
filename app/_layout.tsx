import { Stack } from "expo-router";
import React, { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { colors } from "../src/theme";
import { loadDB } from "../src/lib/store";

/**
 * Root-Layout: Ein Stack über der Tab-Navigation.
 * WICHTIG: Die Tab-Leiste lebt im (tabs)-Layout; ai-coach/recovery/plan-studio
 * liegen als pushed Screens darüber (wie Subscreens im Sani-Planer).
 */
export default function RootLayout() {
  useEffect(() => { loadDB(); }, []);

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
      </Stack>
    </>
  );
}
