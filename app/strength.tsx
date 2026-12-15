import React, { useState } from "react";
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
import { Button, Card } from "../src/components/ui";
import { Eyebrow, BlockRow, Banner } from "../src/components/saniStyle";
import {
  useDB,
  addWorkoutPlan,
  deleteWorkoutPlan,
  addPlanExercise,
  deletePlanExercise,
  addTraining,
} from "../src/lib/store";
import { iso } from "../src/lib/date";
import { WorkoutPlan } from "../src/lib/types";

const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/** Krafttraining v2: Planverwaltung mit Übungen, Sätzen, Gewichten. */
export default function StrengthScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [focus, setFocus] = useState("");
  const [openPlan, setOpenPlan] = useState<string | null>(null);

  // Übungs-Eingabe im geöffneten Plan
  const [exName, setExName] = useState("");
  const [exSets, setExSets] = useState("3");
  const [exReps, setExReps] = useState("10");
  const [exWeight, setExWeight] = useState("0");

  const plans = db.workoutPlans ?? [];

  function createPlan() {
    if (!title.trim()) return;
    addWorkoutPlan({
      title: title.trim(),
      focus: focus.trim() || undefined,
      exercises: [],
    });
    setTitle("");
    setFocus("");
    setFormOpen(false);
  }

  function addExercise(planId: string) {
    if (!exName.trim()) return;
    addPlanExercise(planId, {
      name: exName.trim(),
      sets: Number(exSets) || 3,
      reps: Number(exReps) || 10,
      targetWeight: Number(exWeight) || 0,
    });
    setExName("");
    setExSets("3");
    setExReps("10");
    setExWeight("0");
  }

  /** Plan als Trainingseinheit loggen (Sätze ins Training übernehmen). */
  function logPlan(p: WorkoutPlan) {
    addTraining({
      kind: "strength",
      date: iso(new Date()),
      duration: p.exercises.length * 12,
      rpe: 7,
      sets: p.exercises.map((e) => ({
        exercise: e.name,
        weight: e.targetWeight,
        reps: e.reps,
      })),
      notes: `Plan: ${p.title}`,
    });
    setOpenPlan(null);
  }

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[
        s.content,
        { paddingTop: insets.top + spacing(4) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.head}>
        <Text style={s.title}>Krafttraining</Text>
        <TouchableOpacity onPress={() => setFormOpen(true)} style={s.addBtn}>
          <Text style={s.addText}>ï¼‹ Plan</Text>
        </TouchableOpacity>
      </View>

      {plans.length === 0 ? (
        <Card>
          <Text style={s.dim}>
            Noch keine Pläne. Erstelle z. B. „Push Tag“ mit Übungen, Sätzen und
            Gewichten.
          </Text>
        </Card>
      ) : (
        plans.map((p) => (
          <Card key={p.id}>
            <TouchableOpacity
              onPress={() => setOpenPlan(openPlan === p.id ? null : p.id)}
            >
              <BlockRow
                glyph="ðŸ‹ï¸"
                color={colors.strength}
                title={p.title}
                subtitle={`${p.focus ?? "Allgemein"} Â· ${p.exercises.length} Übungen`}
                right={
                  <Text style={{ color: colors.textFaint }}>
                    {openPlan === p.id ? "â–¾" : "â–¸"}
                  </Text>
                }
              />
            </TouchableOpacity>

            {openPlan === p.id && (
              <View style={s.planBody}>
                {p.exercises.map((e) => (
                  <View key={e.id} style={s.exRow}>
                    <Text style={s.exName}>{e.name}</Text>
                    <Text style={s.exMeta}>
                      {e.sets}Ã—{e.reps} Â·{" "}
                      {e.targetWeight > 0 ? `${e.targetWeight} kg` : "Körper"}
                    </Text>
                    <TouchableOpacity
                      onPress={() => deletePlanExercise(p.id, e.id)}
                    >
                      <Text style={{ color: colors.danger }}>âœ•</Text>
                    </TouchableOpacity>
                  </View>
                ))}
                {/* Übung hinzufügen */}
                <View style={s.exInputRow}>
                  <TextInput
                    style={[s.input, { flex: 2 }]}
                    value={exName}
                    onChangeText={setExName}
                    placeholder="Übung"
                    placeholderTextColor={colors.textFaint}
                  />
                  <TextInput
                    style={[s.input, { flex: 1 }]}
                    value={exSets}
                    onChangeText={setExSets}
                    placeholder="Sätze"
                    placeholderTextColor={colors.textFaint}
                    keyboardType="number-pad"
                  />
                  <TextInput
                    style={[s.input, { flex: 1 }]}
                    value={exReps}
                    onChangeText={setExReps}
                    placeholder="Wdh."
                    placeholderTextColor={colors.textFaint}
                    keyboardType="number-pad"
                  />
                  <TextInput
                    style={[s.input, { flex: 1 }]}
                    value={exWeight}
                    onChangeText={setExWeight}
                    placeholder="kg"
                    placeholderTextColor={colors.textFaint}
                    keyboardType="number-pad"
                  />
                  <TouchableOpacity
                    style={s.addExBtn}
                    onPress={() => addExercise(p.id)}
                  >
                    <Text style={{ color: colors.accent, fontWeight: "800" }}>
                      ï¼‹
                    </Text>
                  </TouchableOpacity>
                </View>
                <Button
                  label="Als Training loggen"
                  onPress={() => logPlan(p)}
                />
                <Button
                  label="Plan löschen"
                  variant="danger"
                  onPress={() => {
                    deleteWorkoutPlan(p.id);
                    setOpenPlan(null);
                  }}
                />
              </View>
            )}
          </Card>
        ))
      )}

      {/* Neuer Plan */}
      <Modal
        visible={formOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFormOpen(false)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setFormOpen(false)}>
          <Pressable style={s.modalSheet} onPress={() => {}}>
            <Text style={s.modalTitle}>Neuer Trainingsplan</Text>
            <TextInput
              style={s.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Titel (z. B. Push Tag)"
              placeholderTextColor={colors.textFaint}
            />
            <TextInput
              style={s.input}
              value={focus}
              onChangeText={setFocus}
              placeholder="Fokus (optional, z. B. Brust/Trizeps)"
              placeholderTextColor={colors.textFaint}
            />
            <Button label="Erstellen" onPress={createPlan} />
            <Button
              label="Abbrechen"
              variant="ghost"
              onPress={() => setFormOpen(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    paddingHorizontal: spacing(5),
    paddingBottom: spacing(12),
    gap: spacing(3),
  },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { ...typography.display, color: colors.text },
  addBtn: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(2),
    borderWidth: 1,
    borderColor: `${colors.accent}55`,
  },
  addText: { color: colors.accent, fontWeight: "700", fontSize: 13 },
  dim: { color: colors.textDim, fontSize: 13 },
  planBody: { gap: spacing(2), marginTop: spacing(2) },
  exRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: spacing(2.5),
  },
  exName: { flex: 2, color: colors.text, fontWeight: "600", fontSize: 13 },
  exMeta: { flex: 2, color: colors.textDim, fontSize: 12 },
  exInputRow: { flexDirection: "row", gap: spacing(1), alignItems: "center" },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    color: colors.text,
    paddingHorizontal: spacing(2),
    paddingVertical: spacing(2),
    fontSize: 13,
  },
  addExBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: `${colors.accent}55`,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing(6),
    paddingBottom: spacing(10),
    gap: spacing(3),
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: { ...typography.title, color: colors.text },
});
