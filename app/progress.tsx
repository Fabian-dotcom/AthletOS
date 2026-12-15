import React, { useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Modal,
  Pressable,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing, radius, typography } from "../src/theme";
import { Button, Card, Pill } from "../src/components/ui";
import { Eyebrow, BlockRow } from "../src/components/saniStyle";
import {
  useDB,
  addWorkoutPlan,
  deleteWorkoutPlan,
  addPlanExercise,
  deletePlanExercise,
} from "../src/lib/store";
import { WorkoutPlan, WorkoutPlanExercise } from "../src/lib/types";

/** Progress Center – langfristige Trainingsentwicklung (3/6/12 Monate). */
export default function ProgressScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const [rangeMonths, setRangeMonths] = useState<3 | 6 | 12>(6);

  const since = useMemo(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - rangeMonths);
    return d.toISOString().slice(0, 10);
  }, [rangeMonths]);

  // 5-km-Verlauf
  const runs5k = useMemo(
    () =>
      db.trainings
        .filter(
          (t) => t.kind === "run" && t.metrics?.["5km"] && t.date >= since,
        )
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((t) => ({ date: t.date, sec: t.metrics!["5km"] })),
    [db.trainings, since],
  );
  const pb5k = runs5k.length ? Math.min(...runs5k.map((r) => r.sec)) : null;
  const first5k = runs5k.length ? runs5k[0].sec : null;
  const delta5k = pb5k !== null && first5k !== null ? first5k - pb5k : null; // positiv = schneller

  // Volumen pro Kraftübung (aus sets: exercise, weight*reps)
  const strengthVolume = useMemo(() => {
    const map = new Map<
      string,
      { volume: number; maxWeight: number; sessions: number }
    >();
    for (const t of db.trainings.filter(
      (t) => t.kind === "strength" && t.date >= since,
    )) {
      for (const s of t.sets ?? []) {
        const cur = map.get(s.exercise) ?? {
          volume: 0,
          maxWeight: 0,
          sessions: 0,
        };
        cur.volume += s.weight * s.reps;
        cur.maxWeight = Math.max(cur.maxWeight, s.weight);
        map.set(s.exercise, cur);
      }
      for (const [k, v] of map)
        if (!t.sets?.some((s) => s.exercise === k)) v.sessions += 0;
    }
    return [...map.entries()].sort((a, b) => b[1].volume - a[1].volume);
  }, [db.trainings, since]);

  // Wochenkilometer Laufen
  const weeklyKm = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of db.trainings.filter(
      (t) => t.kind === "run" && t.date >= since,
    )) {
      map.set(t.date, (map.get(t.date) ?? 0) + (t.distance ?? 0));
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [db.trainings, since]);
  const totalKm = weeklyKm.reduce((s, [, km]) => s + km, 0);

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[
        s.content,
        { paddingTop: insets.top + spacing(4) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={s.title}>Progress Center</Text>

      <View style={s.seg}>
        {([3, 6, 12] as const).map((m) => (
          <TouchableOpacity
            key={m}
            onPress={() => setRangeMonths(m)}
            style={[s.segBtn, rangeMonths === m && s.segBtnActive]}
          >
            <Text style={[s.segText, rangeMonths === m && s.segTextActive]}>
              {m} Monate
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Kennzahlen */}
      <Card style={s.statRow}>
        <StatBox
          value={pb5k ? fmtDur(pb5k) : "—"}
          label="5 km PB"
          color={colors.run}
        />
        <View style={s.div} />
        <StatBox
          value={
            delta5k !== null
              ? `${delta5k > 0 ? "âˆ’" : "+"}${Math.abs(Math.round(delta5k))}s`
              : "—"
          }
          label="Verbesserung"
          color={delta5k && delta5k > 0 ? colors.success : colors.textDim}
        />
        <View style={s.div} />
        <StatBox
          value={`${Math.round(totalKm)} km`}
          label={`${rangeMonths} Monate`}
          color={colors.rowing}
        />
      </Card>

      {/* 5-km-Verlauf */}
      <View style={s.sectionHead}>
        <Eyebrow>5-km-Verlauf</Eyebrow>
      </View>
      <Card>
        {runs5k.length >= 2 ? (
          runs5k.map((r, i) => (
            <BlockRow
              key={i}
              glyph="ðŸƒ"
              color={colors.run}
              title={fmtDur(r.sec)}
              subtitle={r.date}
              right={
                r.sec === pb5k ? (
                  <Pill label="PB" color={colors.accent} />
                ) : undefined
              }
            />
          ))
        ) : (
          <Text style={s.dim}>
            Mindestens zwei 5-km-Zeiten im Zeitraum nötig.
          </Text>
        )}
      </Card>

      {/* Volumen pro Übung */}
      <View style={s.sectionHead}>
        <Eyebrow>Kraft-Volumen pro Übung</Eyebrow>
      </View>
      {strengthVolume.length === 0 ? (
        <Card>
          <Text style={s.dim}>Noch keine Kraft-Sätze mit Übungen erfasst.</Text>
        </Card>
      ) : (
        <Card>
          {strengthVolume.map(([name, v]) => (
            <BlockRow
              key={name}
              glyph="ðŸ‹ï¸"
              color={colors.strength}
              title={`${name} Â· ${Math.round(v.volume).toLocaleString("de-DE")} kg Volumen`}
              subtitle={`Max: ${v.maxWeight} kg`}
            />
          ))}
        </Card>
      )}

      {/* Wochenkilometer */}
      <View style={s.sectionHead}>
        <Eyebrow>Wochenkilometer (Laufen)</Eyebrow>
      </View>
      <Card>
        {weeklyKm.length === 0 ? (
          <Text style={s.dim}>Keine Läufe im Zeitraum.</Text>
        ) : (
          weeklyKm.map(([d, km]) => (
            <BlockRow
              key={d}
              glyph="ðŸ“…"
              color={colors.run}
              title={`${Math.round(km * 10) / 10} km`}
              subtitle={d}
            />
          ))
        )}
      </Card>
    </ScrollView>
  );
}

function StatBox({
  value,
  label,
  color,
}: {
  value: string;
  label: string;
  color: string;
}) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={{ color, fontSize: 22, fontWeight: "800" }}>{value}</Text>
      <Text
        style={{
          color: colors.textFaint,
          fontSize: 11,
          fontWeight: "600",
          textTransform: "uppercase",
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function fmtDur(sec: number): string {
  const m = Math.floor(sec / 60),
    s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    paddingHorizontal: spacing(5),
    paddingBottom: spacing(12),
    gap: spacing(3),
  },
  title: { ...typography.display, color: colors.text },
  dim: { color: colors.textDim, fontSize: 13 },
  seg: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 2,
  },
  segBtn: {
    flex: 1,
    paddingVertical: spacing(1.5),
    borderRadius: radius.full,
    alignItems: "center",
  },
  segBtnActive: { backgroundColor: colors.accent },
  segText: { color: colors.textDim, fontSize: 12, fontWeight: "700" },
  segTextActive: { color: "#fff" },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing(4),
  },
  div: { width: 1, height: 30, backgroundColor: colors.borderStrong },
  sectionHead: { marginTop: spacing(2), marginBottom: spacing(1) },
});
