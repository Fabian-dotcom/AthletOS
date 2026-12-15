/** Basiskomponenten – Karten, Buttons, Section-Header, Pill-Badges, Leere-Zustände */
import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ViewStyle,
  TextStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { colors, radius, spacing, typography } from "../theme";

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
}) {
  if (onPress) {
    return (
      <TouchableOpacity
        style={[s.card, style]}
        onPress={onPress}
        activeOpacity={0.7}
      >
        {children}
      </TouchableOpacity>
    );
  }
  return <View style={[s.card, style]}>{children}</View>;
}

export function Section({
  title,
  action,
  children,
  style,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={style}>
      <View style={s.sectionHead}>
        <Text style={s.sectionTitle}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  style,
  small,
}: {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "ghost" | "danger";
  style?: ViewStyle;
  small?: boolean;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.();
      }}
      style={[style]}
    >
      {variant === "primary" ? (
        <LinearGradient
          colors={[colors.accent, "#E04700"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[s.btn, small && s.btnSmall]}
        >
          <Text style={[s.btnTextPrimary, small && s.btnTextSmall]}>
            {label}
          </Text>
        </LinearGradient>
      ) : (
        <View style={[s.btn, s[`${variant}Btn`], small && s.btnSmall]}>
          <Text
            style={[
              variant === "danger" ? s.btnTextDanger : s.btnTextGhost,
              small && s.btnTextSmall,
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export function Pill({
  label,
  color,
  dim,
}: {
  label: string;
  color: string;
  dim?: boolean;
}) {
  return (
    <View
      style={[
        s.pill,
        { backgroundColor: `${color}22`, borderColor: `${color}55` },
      ]}
    >
      <Text style={[s.pillText, { color: dim ? colors.textDim : color }]}>
        {label}
      </Text>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
}: {
  icon: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={s.empty}>
      <Text style={s.emptyIcon}>{icon}</Text>
      <Text style={s.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={s.emptySubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

/** Kleiner Fortschrittsring (SVG) */
export function ProgressRing({
  value,
  size = 56,
  color = colors.accent,
  label,
}: {
  value: number;
  size?: number;
  color?: string;
  label?: string;
}) {
  const RN = require("react-native");
  const Svg = RN.Svg,
    Circle = RN.Circle;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <Svg width={size} height={size}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={colors.borderStrong}
        strokeWidth={stroke}
        fill="none"
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={`${c * v} ${c}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      {label ? RN.Text && null : null}
    </Svg>
  );
}

export function Stat({
  value,
  label,
  color,
}: {
  value: string;
  label: string;
  color?: string;
}) {
  return (
    <View style={s.statBox}>
      <Text style={[s.statValue, color ? { color } : undefined]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
  },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing(2.5),
    paddingHorizontal: spacing(0.5),
  },
  sectionTitle: { ...typography.heading, color: colors.text },
  btn: {
    borderRadius: radius.full,
    paddingVertical: spacing(3.25),
    alignItems: "center",
    justifyContent: "center",
  },
  btnSmall: { paddingVertical: spacing(2), paddingHorizontal: spacing(3) },
  btnTextPrimary: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  btnTextGhost: { color: colors.text, fontSize: 15, fontWeight: "600" },
  btnTextDanger: { color: colors.danger, fontSize: 15, fontWeight: "600" },
  btnTextSmall: { fontSize: 13 },
  ghostBtn: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  dangerBtn: {
    backgroundColor: `${colors.danger}18`,
    borderWidth: 1,
    borderColor: `${colors.danger}44`,
  },
  pill: {
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing(2),
    paddingVertical: spacing(0.75),
    alignSelf: "flex-start",
  },
  pillText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.3 },
  empty: { alignItems: "center", paddingVertical: spacing(8) },
  emptyIcon: { fontSize: 40, marginBottom: spacing(2) },
  emptyTitle: { ...typography.heading, color: colors.textDim },
  emptySubtitle: {
    ...typography.caption,
    color: colors.textFaint,
    marginTop: spacing(1),
    textAlign: "center",
  },
  statBox: { flex: 1, alignItems: "center" },
  statValue: { ...typography.title, color: colors.text },
  statLabel: {
    ...typography.micro,
    color: colors.textFaint,
    marginTop: spacing(0.5),
    textTransform: "uppercase",
  },
});
