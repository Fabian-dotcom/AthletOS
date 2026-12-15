import React, { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing, typography } from "../../src/theme";
import { Card, Section, EmptyState, Stat } from "../../src/components/ui";
import { BarChart, LineChart } from "../../src/components/charts";
import { useDB } from "../../src/lib/store";
import { iso, addDays, startOfWeek, WD, fmtDuration } from "../../src/lib/date";
import { SPORT_META, SportKind } from "../../src/lib/types";

export default function StatsScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();

  // Letzte 7 Tage Trainingsminuten
  const week = useMemo(() => {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(new Date(), -i);
      const mins = db.trainings
        .filter((t) => t.date === iso(d))
        .reduce((s, t) => s + t.duration, 0);
      out.push({ label: WD[d.getDay()], value: mins });
    }
    return out;
  }, [db.trainings]);

  // 5-km-Zeiten-Verlauf
  const runs5k = useMemo(
    () =>
      db.trainings
        .filter((t) => t.kind === "run" && t.metrics?.["5km"])
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((t) => ({ x: t.date, y: t.metrics!["5km"] })),
    [db.trainings],
  );

  // Wochen-Vergleich: Einheiten pro Woche (letzte 5 Wochen)
  const weekly = useMemo(() => {
    const out = [];
    for (let i = 4; i >= 0; i--) {
      const ws = addDays(startOfWeek(new Date()), -i * 7);
      const we = addDays(ws, 7);
      const n = db.trainings.filter(
        (t) => t.date >= iso(ws) && t.date < iso(we),
      ).length;
      out.push({ label: `${ws.getDate()}.${ws.getMonth() + 1}.`, value: n });
    }
    return out;
  }, [db.trainings]);

  // Schlaf-Verlauf
  const sleep = useMemo(
    () =>
      [...db.sleep]
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-7)
        .map((s) => ({
          x: s.date,
          y: (() => {
            if (!s.bedTime || !s.wakeTime) return 0;
            const [bh, bm] = s.bedTime.split(":").map(Number);
            const [wh, wm] = s.wakeTime.split(":").map(Number);
            let h = wh - bh;
            if (h < 0) h += 24;
            return h + (wm - bm) / 60;
          })(),
        })),
    [db.sleep],
  );

  const kindTotals = useMemo(() => {
    const m = new Map<SportKind, number>();
    for (const t of db.trainings)
      m.set(t.kind, (m.get(t.kind) ?? 0) + t.duration);
    return [...m.entries()];
  }, [db.trainings]);

  const totalMin = db.trainings.reduce((s, t) => s + t.duration, 0);

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[
        s.content,
        { paddingTop: insets.top + spacing(4) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={s.title}>Statistik</Text>

      <Card style={s.statRow}>
        <Stat
          value={`${Math.round(totalMin / 60)} h`}
          label="Training gesamt"
          color={colors.accent}
        />
        <View style={s.div} />
        <Stat
          value={String(db.trainings.length)}
          label="Einheiten"
          color={colors.success}
        />
        <View style={s.div} />
        <Stat
          value={String(db.tasks.filter((t) => t.done).length)}
          label="Aufgaben erledigt"
          color={colors.school}
        />
      </Card>

      <Section title="Trainingsminuten (7 Tage)">
        <Card>
          <BarChart data={week} color={colors.accent} />
        </Card>
      </Section>

      <Section title="Einheiten pro Woche">
        <Card>
          <BarChart data={weekly} color={colors.rowing} />
        </Card>
      </Section>

      <Section title="5-km-Zeit-Verlauf">
        <Card>
          {runs5k.length >= 2 ? (
            <LineChart points={runs5k} color={SPORT_META.run.color} />
          ) : (
            <Text style={s.dim}>
              Trage mindestens zwei 5-km-Zeiten ein, um den Verlauf zu sehen.
            </Text>
          )}
        </Card>
      </Section>

      <Section title="Schlafdauer (Std.)">
        <Card>
          {sleep.length >= 2 ? (
            <LineChart points={sleep} color={colors.sleep} />
          ) : (
            <Text style={s.dim}>
              Erfasse Schlaf im Profil, um den Verlauf zu sehen.
            </Text>
          )}
        </Card>
      </Section>

      {kindTotals.length > 0 && (
        <Section title="Verteilung nach Sportart (Min.)">
          <Card>
            <BarChart
              data={kindTotals.map(([k, v]) => ({
                label: SPORT_META[k].label.slice(0, 4),
                value: v,
              }))}
              color={colors.sprint}
            />
          </Card>
        </Section>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    paddingHorizontal: spacing(5),
    paddingBottom: spacing(12),
    gap: spacing(5),
  },
  title: { ...typography.display, color: colors.text },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing(4),
  },
  div: { width: 1, height: 34, backgroundColor: colors.borderStrong },
  dim: { color: colors.textDim, fontSize: 13 },
});
