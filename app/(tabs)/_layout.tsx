import React from "react";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing } from "../../src/theme";
import {
  HomeIcon,
  CalendarIcon,
  DumbbellIcon,
  ChartIcon,
  UserIcon,
} from "../../src/components/icons";

function IconSwitch({
  name,
  color,
  size,
}: {
  name: string;
  color: any;
  size: number;
}) {
  switch (name) {
    case "dashboard":
      return <HomeIcon color={color} size={size} />;
    case "calendar":
      return <CalendarIcon color={color} size={size} />;
    case "training":
      return <DumbbellIcon color={color} size={size} />;
    case "stats":
      return <ChartIcon color={color} size={size} />;
    case "profile":
      return <UserIcon color={color} size={size} />;
    default:
      return null;
  }
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 62 + insets.bottom,
          paddingTop: spacing(2),
          paddingBottom: insets.bottom,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
          letterSpacing: 0.2,
        },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Heute",
          tabBarIcon: (p) => (
            <IconSwitch name="dashboard" color={p.color!} size={p.size!} />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: "Kalender",
          tabBarIcon: (p) => (
            <IconSwitch name="calendar" color={p.color!} size={p.size!} />
          ),
        }}
      />
      <Tabs.Screen
        name="training"
        options={{
          title: "Training",
          tabBarIcon: (p) => (
            <IconSwitch name="training" color={p.color!} size={p.size!} />
          ),
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: "Statistik",
          tabBarIcon: (p) => (
            <IconSwitch name="stats" color={p.color!} size={p.size!} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profil",
          tabBarIcon: (p) => (
            <IconSwitch name="profile" color={p.color!} size={p.size!} />
          ),
        }}
      />
    </Tabs>
  );
}
