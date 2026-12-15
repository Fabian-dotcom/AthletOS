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
  Share,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing, radius, typography } from "../src/theme";
import { Button, Pill, Card } from "../src/components/ui";
import { Eyebrow, BlockRow, Banner } from "../src/components/saniStyle";
import {
  useDB,
  addEventsBulk,
  addTasksBulk,
  addMealsBulk,
  addTraining,
} from "../src/lib/store";
import {
  AOS_FORMAT,
  detectPlanType,
  validateTrainingPlan,
  validateMealPlan,
  validateWeeklyPlan,
  planToEvents,
  planToMeals,
  weeklyPlanToEvents,
  exportProfile,
  exportTrainingHistory,
  exportCalendar,
  TrainingPlan,
  MealPlan,
  WeeklyPlan,
} from "../src/lib/aiBridge";
import { checkConflicts } from "../src/lib/scheduler";
import { CATEGORIES, AppEvent } from "../src/lib/types";
import { fmtTime, fmtDate, fromISODatetime, iso } from "../src/lib/date";

type ImportState =
  | { step: "input" }
  | {
      step: "review";
      events: AppEvent[];
      meals: { date: string; slot: any; title: string; notes?: string }[];
      warnings: string[];
      conflicts: { proposed: AppEvent; with: AppEvent }[];
      free: AppEvent[];
    }
  | { step: "done"; summary: string };

export default function PlanStudio() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const [json, setJson] = useState("");
  const [state, setState] = useState<ImportState>({ step: "input" });
  const [errors, setErrors] = useState<string[]>([]);
  const [exportOpen, setExportOpen] = useState(false);

  const exports = useMemo(
    () => ({
      "Profil & Ziele": () => exportProfile(db),
      Trainingshistorie: () => exportTrainingHistory(db),
      "Kalender (14 Tage)": () => exportCalendar(db),
    }),
    [db],
  );

  function parseAndValidate(): boolean {
    setErrors([]);
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      setErrors(["Ungültiges JSON – bitte das komplette Objekt einfügen."]);
      return false;
    }
    const type = detectPlanType(raw);

    if (type === "training_plan") {
      const v = validateTrainingPlan(raw);
      if (!v.ok || !v.result) {
        setErrors(v.errors);
        return false;
      }
      const plan = v.result as TrainingPlan;
      const events = planToEvents(plan, nextMonday());
      const report = checkConflicts(events, db.events);
      setState({
        step: "review",
        events,
        meals: [],
        warnings: v.warnings,
        conflicts: report.conflicts,
        free: report.free,
      });
      return true;
    }
    if (type === "meal_plan") {
      const v = validateMealPlan(raw);
      if (!v.ok || !v.result) {
        setErrors(v.errors);
        return false;
      }
      const plan = v.result as MealPlan;
      const meals = planToMeals(plan, nextMonday());
      setState({
        step: "review",
        events: [],
        meals,
        warnings: v.warnings,
        conflicts: [],
        free: [],
      });
      return true;
    }
    if (type === "weekly_schedule") {
      const v = validateWeeklyPlan(raw);
      if (!v.ok || !v.result) {
        setErrors(v.errors);
        return false;
      }
      const plan = v.result as WeeklyPlan;
      const events = weeklyPlanToEvents(plan, nextMonday());
      const report = checkConflicts(events, db.events);
      setState({
        step: "review",
        events,
        meals: [],
        warnings: v.warnings,
        conflicts: report.conflicts,
        free: report.free,
      });
      return true;
    }
    setErrors([
      'Plantyp nicht erkannt. Erwartet: type "training_plan", "meal_plan" oder "weekly_schedule".',
    ]);
    return false;
  }

  function commit(includeConflicts: boolean) {
    if (state.step !== "review") return;
    const eventsToApply = includeConflicts
      ? [...state.free, ...state.conflicts.map((c) => c.proposed)]
      : state.free;
    if (eventsToApply.length) {
      addEventsBulk(eventsToApply.map(({ id: _id, ...e }) => e));
    }
    if (state.meals.length) addMealsBulk(state.meals);
    const parts: string[] = [];
    if (eventsToApply.length) parts.push(`${eventsToApply.length} Termine`);
    if (state.meals.length) parts.push(`${state.meals.length} Mahlzeiten`);
    setState({
      step: "done",
      summary: parts.length
        ? `${parts.join(" und ")} übernommen.`
        : "Nichts zu übernehmen.",
    });
  }

  async function shareExport(key: keyof typeof exports) {
    try {
      await Share.share({ message: exports[key]() });
    } catch {}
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
      <Text style={s.title}>Plan Studio</Text>
      <Text style={s.dim}>
        Importiere Pläne aus ChatGPT (JSON) oder exportiere deine Daten als
        athletic-os-Bundle. Import ist immer additiv – bestehende Termine werden
        nie überschrieben.
      </Text>

      {/* Export-Sektion */}
      <View style={s.sectionHead}>
        <Eyebrow>Rückkanal Â· Export für ChatGPT</Eyebrow>
      </View>
      <BlockRow
        glyph="ðŸ“¤"
        color={colors.rowing}
        title="Profil & Ziele exportieren"
        subtitle="Schlaf, Ziele, Wochenumfänge"
        onPress={() => setExportOpen(true)}
      />

      {/* Import */}
      <View style={s.sectionHead}>
        <Eyebrow>Plan importieren</Eyebrow>
      </View>
      {state.step === "input" && (
        <>
          <TextInput
            style={[s.jsonBox, errors.length ? s.jsonBoxError : null]}
            value={json}
            onChangeText={setJson}
            placeholder={`{\n  "format": "athletic-os",\n  "type": "training_plan",\n  "name": "...",\n  "sessions": [...]\n}`}
            placeholderTextColor={colors.textFaint}
            multiline
          />
          {errors.length > 0 && (
            <Banner
              tone="danger"
              title="Validierung fehlgeschlagen"
              text={errors.join(" ")}
            />
          )}
          <Button label="Plan prüfen" onPress={parseAndValidate} />
        </>
      )}

      {state.step === "review" && (
        <>
          {state.warnings.length > 0 && (
            <Banner
              tone="warn"
              title="Hinweise"
              text={state.warnings.join(" Â· ")}
            />
          )}
          <Banner
            tone="info"
            title={`${state.free.length} konfliktfrei Â· ${state.conflicts.length} Konflikte`}
            text="Konfliktfreie Termine werden übernommen. Bei Konflikten entscheidest du einzeln."
          />
          {state.free.slice(0, 12).map((e) => (
            <BlockRow
              key={e.id}
              glyph="âž•"
              color={CATEGORIES[e.category].color}
              title={e.title}
              subtitle={`${fmtDate(fromISODatetime(e.start))} Â· ${fmtTime(fromISODatetime(e.start))} – ${fmtTime(fromISODatetime(e.end))}`}
            />
          ))}
          {state.conflicts.map((c, i) => (
            <BlockRow
              key={`c-${i}`}
              glyph="âš ï¸"
              color={colors.danger}
              title={c.proposed.title}
              subtitle={`Kollision mit „${c.with.title}“ (${fmtDate(fromISODatetime(c.with.start))})`}
            />
          ))}
          <Button
            label={`Übernehmen (${state.free.length})`}
            onPress={() => commit(false)}
          />
          {state.conflicts.length > 0 && (
            <Button
              label="Alle inkl. Konflikte übernehmen"
              variant="ghost"
              onPress={() => commit(true)}
            />
          )}
          <Button
            label="Verwerfen"
            variant="ghost"
            onPress={() => setState({ step: "input" })}
          />
        </>
      )}

      {state.step === "done" && (
        <>
          <Banner
            tone="info"
            title="Import abgeschlossen"
            text={state.summary}
          />
          <Button
            label="Weiteren Plan importieren"
            onPress={() => {
              setJson("");
              setState({ step: "input" });
            }}
          />
        </>
      )}

      {/* Format-Referenz */}
      <View style={s.sectionHead}>
        <Eyebrow>Format-Referenz</Eyebrow>
      </View>
      <Card>
        <Text style={s.mono}>{`{
  "format": "athletic-os",
  "version": 1,
  "type": "training_plan",
  "name": "5 km Block – 4 Wochen",
  "duration_weeks": 4,
  "sessions": [
    {
      "day": "thursday",
      "type": "running",
      "title": "Intervalle",
      "duration_minutes": 45,
      "intensity": "hard",
      "start_time": "17:30"
    }
  ]
}`}</Text>
      </Card>

      {/* Export-Auswahl */}
      <Modal
        visible={exportOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setExportOpen(false)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setExportOpen(false)}>
          <Pressable style={s.modalSheet} onPress={() => {}}>
            <Text style={s.modalTitle}>Export wählen</Text>
            {(Object.keys(exports) as (keyof typeof exports)[]).map((k) => (
              <TouchableOpacity
                key={k}
                style={s.exportRow}
                onPress={() => {
                  shareExport(k);
                  setExportOpen(false);
                }}
              >
                <Text style={s.exportLabel}>{k}</Text>
                <Text style={s.exportArrow}>→</Text>
              </TouchableOpacity>
            ))}
            <Button
              label="Schließen"
              variant="ghost"
              onPress={() => setExportOpen(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

function nextMonday(): Date {
  const d = new Date();
  const add = (8 - d.getDay()) % 7 || 7; // nächster Montag
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate() + add);
  return r;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: {
    paddingHorizontal: spacing(5),
    paddingBottom: spacing(12),
    gap: spacing(3),
  },
  title: { ...typography.display, color: colors.text },
  dim: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  sectionHead: { marginTop: spacing(3), marginBottom: spacing(1) },
  jsonBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    padding: spacing(3.5),
    fontFamily: "monospace",
    fontSize: 12,
    minHeight: 160,
    textAlignVertical: "top",
  },
  jsonBoxError: { borderColor: colors.danger },
  mono: {
    color: colors.textDim,
    fontFamily: "monospace",
    fontSize: 11,
    lineHeight: 16,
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
  exportRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3.5),
  },
  exportLabel: { color: colors.text, fontWeight: "600", fontSize: 15 },
  exportArrow: { color: colors.accent, fontWeight: "700" },
});
