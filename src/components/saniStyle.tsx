/**
 * Sani-Style – die Layout-Muster aus dem SaniAlarmPlaner (Web), adaptiert
 * für ATHLETIC OS Dark:
 *  - StatTile: dunkle Stat-Kachel (.stat) mit Icon-Farbe, Label, Wert, Trend
 *  - NextCard: dunkle "Mein nächster Dienst"-Hero-Karte (.next) mit Eyebrow,
 *    großem Datum, Pill und Meta-Zeile
 *  - Eyebrow: kleine Versal-Zeile (.eyebrow)
 *  - Segmented: Segmented Control (.seg)
 *  - BlockRow: .blk-Zeilen (Icon-Kachel + Text) für Listen
 *  - Banner: Alarm-/Info-Banner (.panic-banner/.alert) für Warnungen
 */
import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { colors, spacing, radius, typography } from "../theme";

/** Kleine Versal-Zeile wie .eyebrow */
export function Eyebrow({
  children,
  color,
}: {
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <Text style={[s.eyebrow, color ? { color } : undefined]}>{children}</Text>
  );
}

/** Dunkle Stat-Kachel wie .stat (4er-Grid im Sani-Dashboard) */
export function StatTile({
  glyph,
  color,
  label,
  value,
  suffix,
  trend,
}: {
  glyph: string;
  color: string;
  label: string;
  value: string | number;
  suffix?: string;
  trend?: { n: number | string; dir: "up" | "down"; good: boolean };
}) {
  return (
    <View style={s.statTile}>
      <Text style={[s.statGlyph, { color }]}>{glyph}</Text>
      <Text style={s.statLbl}>{label}</Text>
      <Text style={s.statVal}>
        {value}
        {suffix ? <Text style={s.statSuffix}>{suffix}</Text> : null}
        {trend ? (
          <Text
            style={[
              s.trend,
              { color: trend.good ? colors.success : colors.danger },
            ]}
          >
            {"  "}
            {trend.dir === "up" ? "▲" : "▼"} {trend.n}
          </Text>
        ) : null}
      </Text>
    </View>
  );
}

/** Hero-Karte wie .next (dunkel, Eyebrow + großes Datum + Pill + Meta) */
export function NextCard({
  eyebrow,
  dateLine,
  pill,
  meta,
  onPress,
  accentColor,
  children,
}: {
  eyebrow: string;
  dateLine: string;
  pill?: string;
  meta?: string[];
  onPress?: () => void;
  accentColor?: string;
  children?: React.ReactNode;
}) {
  const Comp: React.ComponentType<any> = onPress ? TouchableOpacity : View;
  return (
    <Comp onPress={onPress} activeOpacity={0.8} style={s.nextCard}>
      <View style={s.nextRow}>
        <View style={{ flex: 1 }}>
          <Eyebrow>{eyebrow}</Eyebrow>
          <Text style={s.nextDate}>{dateLine}</Text>
        </View>
        {pill ? (
          <View
            style={[
              s.nextPill,
              accentColor
                ? {
                    backgroundColor: `${accentColor}26`,
                    borderColor: `${accentColor}55`,
                  }
                : undefined,
            ]}
          >
            <Text
              style={[
                s.nextPillText,
                accentColor ? { color: accentColor } : undefined,
              ]}
            >
              {pill}
            </Text>
          </View>
        ) : null}
      </View>
      {meta && meta.length > 0 ? (
        <View style={s.nextMeta}>
          {meta.map((m, i) => (
            <Text key={i} style={s.nextMetaItem}>
              {m}
            </Text>
          ))}
        </View>
      ) : null}
      {children}
    </Comp>
  );
}

/** .blk-Zeile: dunkle Icon-Kachel + zweizeiliger Text */
export function BlockRow({
  glyph,
  color,
  title,
  subtitle,
  right,
  onLongPress,
  onPress,
}: {
  glyph: string;
  color: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onLongPress?: () => void;
  onPress?: () => void;
}) {
  const Comp: React.ComponentType<any> =
    onPress || onLongPress ? TouchableOpacity : View;
  return (
    <Comp
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.75}
      style={s.blk}
    >
      <View style={[s.blkIcon, { backgroundColor: `${color}22` }]}>
        <Text style={{ fontSize: 16, color }}>{glyph}</Text>
      </View>
      <View style={s.blkText}>
        <Text style={s.blkTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={s.blkSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </Comp>
  );
}

/** Banner wie .panic-banner/.alert */
export function Banner({
  tone = "warn",
  title,
  text,
  actionLabel,
  onAction,
}: {
  tone?: "warn" | "info" | "danger";
  title: string;
  text?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const toneColor =
    tone === "warn"
      ? colors.warning
      : tone === "danger"
        ? colors.danger
        : colors.school;
  return (
    <View
      style={[
        s.banner,
        { borderColor: `${toneColor}44`, backgroundColor: `${toneColor}12` },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[s.bannerTitle, { color: toneColor }]}>{title}</Text>
        {text ? <Text style={s.bannerText}>{text}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <TouchableOpacity
          onPress={onAction}
          style={[s.bannerBtn, { borderColor: `${toneColor}66` }]}
        >
          <Text style={[s.bannerBtnText, { color: toneColor }]}>
            {actionLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** Erholungs-/Fortschrittsring im Sani-„track/fill“-Stil */
export function ScoreBar({
  value,
  color,
  height = 8,
}: {
  value: number;
  color: string;
  height?: number;
}) {
  return (
    <View style={[s.track, { height }]}>
      <LinearGradient
        colors={[color, `${color}99`]}
        style={{
          width: `${Math.max(2, Math.min(100, value))}%`,
          height,
          borderRadius: height,
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  eyebrow: {
    fontSize: 12,
    fontWeight: "500",
    letterSpacing: 1.2,
    color: colors.textDim,
    textTransform: "uppercase",
  },
  statTile: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.tile,
    padding: spacing(3.5),
    gap: spacing(1.5),
  },
  statGlyph: { fontSize: 20 },
  statLbl: { color: colors.textDim, fontSize: 12, fontWeight: "500" },
  statVal: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "300",
    letterSpacing: -0.4,
  },
  statSuffix: { color: colors.textFaint, fontSize: 13, fontWeight: "500" },
  trend: { fontSize: 11, fontWeight: "700" },
  nextCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing(5),
    gap: spacing(3),
  },
  nextRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing(2),
  },
  nextDate: { ...typography.title, color: colors.text, marginTop: spacing(1) },
  nextPill: {
    borderRadius: radius.full,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1),
    backgroundColor: "rgba(59,111,216,0.18)",
    borderWidth: 1,
    borderColor: "rgba(59,111,216,0.4)",
  },
  nextPillText: { color: "#6FB2FF", fontSize: 12, fontWeight: "600" },
  nextMeta: { flexDirection: "row", gap: spacing(4), flexWrap: "wrap" },
  nextMetaItem: { color: colors.textDim, fontSize: 13 },
  blk: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(3),
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    marginBottom: spacing(2),
  },
  blkIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  blkText: { flex: 1 },
  blkTitle: { color: colors.text, fontSize: 14, fontWeight: "600" },
  blkSub: { color: colors.textDim, fontSize: 12, marginTop: 1 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing(3.5),
  },
  bannerTitle: { fontWeight: "700", fontSize: 14 },
  bannerText: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  bannerBtn: {
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.5),
  },
  bannerBtnText: { fontWeight: "700", fontSize: 12 },
  track: {
    backgroundColor: colors.borderStrong,
    borderRadius: 99,
    overflow: "hidden",
  },
});
