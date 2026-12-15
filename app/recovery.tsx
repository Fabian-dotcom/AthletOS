import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View, TextInput, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing, radius, typography } from "../src/theme";
import { Button, Card } from "../src/components/ui";
import {
  Eyebrow,
  ScoreBar,
  Banner,
} from "../src/components/saniStyle";
import { useDB, upsertRecovery } from "../src/lib/store";
import { computeRecovery } from "../src/lib/recovery";
import { iso, addDays, fmtDate, WD } from "../src/lib/date";
import { BarChart } from "../src/components/charts";

/** 1–5 Auswahl (Sterne-Logik ohne Emoji-Font-Abhängigkeit) */
function ScaleRow({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  hint?: string;
}) {
  return (
    <View style={s.scaleRow}>
      <Text style={s.scaleLabel}>{label}</Text>
      {hint ? <Text style={s.scaleHint}>{hint}</Text> : null}
      <View style={s.scaleDots}>
        {[1, 2, 3, 4, 5].map((v) => (
          <TouchableOpacity
            key={v}
            onPress={() => onChange(v)}
            activeOpacity={0.7}
            style={[s.scaleDot, v <= value && { backgroundColor: colors.accent, borderColor: colors.accent }]}
          />
        ))}
      </View>
    </View>
  );
}

export default function RecoveryScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const today = iso(new Date());
  const existing = db.recovery?.find((r) => r.date === today);

  const [sleepHours, setSleepHours] = useState(
    existing?.sleepHours?.toString() ?? "",
  );
  const [sleepQuality, setSleepQuality] = useState(existing?.sleepQuality ?? 3);
  const [fatigue, setFatigue] = useState(existing?.fatigue ?? 2);
  const [soreness, setSoreness] = useState(existing?.soreness ?? 1);
  const [wellbeing, setWellbeing] = useState(existing?.wellbeing ?? 3);

  const draft = useMemo(
    () => ({
      date: today,
      sleepHours: sleepHours ? Number(sleepHours) : undefined,
      sleepQuality,
      fatigue,
      soreness,
      wellbeing,
    }),
    [today, sleepHours, sleepQuality, fatigue, soreness, wellbeing],
  );

  const score = useMemo(
    () => computeRecovery(draft, db.trainings),
    [draft, db.trainings],
  );

  const history7 = useMemo(() => {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(new Date(), -i);
      const e = db.recovery?.find((r) => r.date === iso(d));
      const s = computeRecovery(
        e,
        db.trainings.filter((t) => t.date <= iso(d)),
      );
      out.push({ label: WD[d.getDay()], value: e ? s.score : 0 });
    }
    return out;
  }, [db.recovery, db.trainings]);

  function save() {
    upsertRecovery(draft);
  }

  const scoreColor =
    score.level === "gut"
      ? colors.success
      : score.level === "ok"
        ? colors.warning
        : colors.danger;

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[
        s.content,
        { paddingTop: insets.top + spacing(4) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={s.title}>Recovery Center</Text>
      <Text style={s.dim}>
        Tägliches Check-in. Keine Diagnose – praktische Belastungssteuerung.
      </Text>

      {/* Aktueller Score */}
      <View style={[s.scoreCard, { borderColor: `${scoreColor}44` }]}>
        <Eyebrow>Heutiger Erholungsscore</Eyebrow>
        <Text style={[s.scoreValue, { color: scoreColor }]}>
          {score.score}
          <Text style={s.scoreMax}>/100</Text>
        </Text>
        <ScoreBar value={score.score} color={scoreColor} height={10} />
        <Text style={s.scoreAdvice}>{score.advice}</Text>
      </View>

      {/* Check-in Formular */}
      <View style={s.sectionHead}>
        <Eyebrow>Check-in ({fmtDate(new Date())})</Eyebrow>
      </View>
      <Card style={s.gap}>
        <View
          style={{
            flexDirection: "row",
            gap: spacing(2),
            alignItems: "center",
          }}
        >
          <Text style={s.fieldLabel}>Schlaf (Std.)</Text>
          <TextInput
            style={s.input}
            value={sleepHours}
            onChangeText={setSleepHours}
            placeholder="7.5"
            placeholderTextColor={colors.textFaint}
            keyboardType="decimal-pad"
          />
        </View>
        <ScaleRow
          label="Schlafqualität"
          value={sleepQuality}
          onChange={setSleepQuality}
        />
        <ScaleRow
          label="Müdigkeit"
          value={fatigue}
          onChange={setFatigue}
          hint="5 = erschöpft"
        />
        <ScaleRow
          label="Muskelkater"
          value={soreness}
          onChange={setSoreness}
          hint="5 = stark"
        />
        <ScaleRow
          label="Wohlbefinden"
          value={wellbeing}
          onChange={setWellbeing}
        />
        <Button label="Check-in speichern" onPress={save} />
      </Card>

      {/* Verlauf */}
      <View style={s.sectionHead}>
        <Eyebrow>Erholungsverlauf (7 Tage)</Eyebrow>
      </View>
      <Card>
        <BarChart data={history7} color={colors.sleep} maxOverride={100} />
      </Card>

      {/* Empfehlung */}
      {score.level !== "gut" && (
        <Banner
          tone={score.level === "ok" ? "warn" : "danger"}
          title={
            score.level === "ok" ? "Moderat belasten" : "Erholung hat Vorrang"
          }
          text={
            score.hardToday
              ? "Harte Einheit möglich."
              : "Harte Einheit heute verschieben oder durch lockere Einheit ersetzen."
          }
        />
      )}
    </ScrollView>
  );
}

const DOT = 26;

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    paddingHorizontal: spacing(5),
    paddingBottom: spacing(12),
    gap: spacing(3),
  },
  title: { ...typography.display, color: colors.text },
  dim: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  scoreCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing(5),
    gap: spacing(2.5),
    marginTop: spacing(1),
  },
  scoreValue: { fontSize: 46, fontWeight: "800", letterSpacing: -1 },
  scoreMax: { fontSize: 20, color: colors.textFaint, fontWeight: "600" },
  scoreAdvice: { color: colors.textDim, fontSize: 14, lineHeight: 20 },
  sectionHead: { marginTop: spacing(3), marginBottom: spacing(1) },
  gap: { gap: spacing(4) },
  fieldLabel: {
    color: colors.text,
    fontWeight: "600",
    fontSize: 14,
    width: 110,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2.5),
    fontSize: 15,
  },
  scaleRow: { gap: spacing(1) },
  scaleLabel: { color: colors.text, fontWeight: "600", fontSize: 14 },
  scaleHint: { color: colors.textFaint, fontSize: 12 },
  scaleDots: { flexDirection: "row", gap: spacing(2), marginTop: spacing(1) },
  scaleDot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceAlt,
  },
  scaleHit: { width: 0, height: 0, overflow: "visible" },
});
