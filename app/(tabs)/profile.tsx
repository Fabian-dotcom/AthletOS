import React, { useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  Modal,
  Pressable,
  TextInput,
  TouchableOpacity,
  Switch,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { colors, spacing, radius, typography } from "../../src/theme";
import { Card, Section, Button, EmptyState, Stat } from "../../src/components/ui";
import {
  useDB,
  updateSettings,
  upsertSleep,
  addMeal,
  deleteMeal,
  toggleTask,
  addTask,
} from "../../src/lib/store";
import { iso, fmtDate } from "../../src/lib/date";
import { CategoryKey } from "../../src/lib/types";
import { APP_VERSION } from "../../src/lib/version";

const SLOTS: {
  key: "breakfast" | "lunch" | "dinner" | "snack";
  label: string;
  glyph: string;
}[] = [
  { key: "breakfast", label: "Frühstück", glyph: "ðŸŒ…" },
  { key: "lunch", label: "Mittag", glyph: "â˜€ï¸" },
  { key: "dinner", label: "Abend", glyph: "ðŸŒ™" },
  { key: "snack", label: "Snacks", glyph: "ðŸ¥œ" },
];

export default function ProfileScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const set = db.settings;
  const today = iso(new Date());
  const [sleepOpen, setSleepOpen] = useState(false);
  const [mealOpen, setMealOpen] = useState(false);

  const todayMeals = db.meals.filter((m) => m.date === today);
  const lastSleep = [...db.sleep].sort((a, b) =>
    b.date.localeCompare(a.date),
  )[0];

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[
        s.content,
        { paddingTop: insets.top + spacing(4) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={s.title}>Profil</Text>

      {/* Schlaf */}
      <Section
        title="Schlaf"
        action={
          <Text style={s.link} onPress={() => setSleepOpen(true)}>
            Eintragen →
          </Text>
        }
      >
        <Card style={s.statRow}>
          <Stat
            value={set.bedTime}
            label="Schlafenszeit"
            color={colors.sleep}
          />
          <View style={s.div} />
          <Stat value={set.wakeTime} label="Aufstehen" color={colors.sleep} />
          <View style={s.div} />
          <Stat
            value={lastSleep?.quality ? `${lastSleep.quality}/5` : "—"}
            label="Qualität"
            color={colors.warning}
          />
        </Card>
        <Text style={s.hint}>
          Ziel: {set.sleepGoalHours} Stunden. Schlaf hat in der Umplanung immer
          Vorrang.
        </Text>
      </Section>

      {/* Ernährung */}
      <Section
        title="Ernährung heute"
        action={
          <Text style={s.link} onPress={() => setMealOpen(true)}>
            ï¼‹ Mahlzeit
          </Text>
        }
      >
        {todayMeals.length === 0 ? (
          <Card>
            <Text style={s.dim}>Noch nichts geplant.</Text>
          </Card>
        ) : (
          todayMeals.map((m) => (
            <Card key={m.id} style={s.rowCard}>
              <Pressable
                style={{
                  flex: 1,
                  flexDirection: "row",
                  gap: spacing(3),
                  alignItems: "center",
                }}
                onLongPress={() => deleteMeal(m.id)}
              >
                <Text style={{ fontSize: 20 }}>
                  {SLOTS.find((x) => x.key === m.slot)?.glyph}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemTitle}>{m.title}</Text>
                  <Text style={s.dim}>
                    {SLOTS.find((x) => x.key === m.slot)?.label}
                    {m.time ? ` Â· ${m.time}` : ""}
                  </Text>
                </View>
              </Pressable>
            </Card>
          ))
        )}
      </Section>

      {/* Module */}
      <Section title="Module">
        <Card onPress={() => router.push("/strength")} style={s.rowCard}>
          <Text style={s.itemTitle}>🏋️  Krafttraining-Pläne</Text>
          <Text style={s.dim}>Pläne mit Übungen, Sätzen & Gewichten – als Training loggen</Text>
        </Card>
        <Card onPress={() => router.push("/nutrition")} style={s.rowCard}>
          <Text style={s.itemTitle}>🍎  Ernährung</Text>
          <Text style={s.dim}>Rezepte & Einkaufsliste – Energie fürs Training, ohne Defizitlogik</Text>
        </Card>
        <Card onPress={() => router.push("/timetable")} style={s.rowCard}>
          <Text style={s.itemTitle}>🎓  Stundenplan</Text>
          <Text style={s.dim}>Fächer mit Pausen-Regel (z. B. Rudern ab März inaktiv)</Text>
        </Card>
        <Card onPress={() => router.push("/progress")} style={s.rowCard}>
          <Text style={s.itemTitle}>📈  Progress Center</Text>
          <Text style={s.dim}>5-km-Verlauf, Kraft-Volumen, Wochenkilometer – 3/6/12 Monate</Text>
        </Card>
      </Section>

      {/* AI Coach & Recovery */}
      <Section title="AI Coach & System">
        <Card onPress={() => router.push("/ai-coach")} style={s.rowCard}>
          <Text style={s.itemTitle}>🤖  AI Coach</Text>
          <Text style={s.dim}>Export/Import (athletic-os JSON), Quick Export, Garmin-Daten, Importhistorie & Planversionen</Text>
        </Card>
        <Card onPress={() => router.push("/recovery")} style={s.rowCard}>
          <Text style={s.itemTitle}>💚  Recovery Center</Text>
          <Text style={s.dim}>Tägliches Check-in: Schlaf, Müdigkeit, Muskelkater → Erholungsscore</Text>
        </Card>
      </Section>

      {/* Aufgaben */}
      <Section title="Aufgaben">
        {db.tasks.length === 0 ? (
          <Card>
            <Text style={s.dim}>Keine Aufgaben.</Text>
          </Card>
        ) : (
          db.tasks
            .filter((t) => !t.done)
            .slice(0, 6)
            .map((t) => (
              <Card key={t.id} style={s.rowCard}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    gap: spacing(3),
                    alignItems: "center",
                  }}
                  onPress={() => toggleTask(t.id)}
                >
                  <Text style={{ color: colors.textFaint, fontSize: 16 }}>
                    â—‹
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.itemTitle}>{t.title}</Text>
                    {t.due ? (
                      <Text style={s.dim}>bis {fmtDate(new Date(t.due))}</Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              </Card>
            ))
        )}
        <NewTaskRow />
      </Section>

      {/* Einstellungen */}
      <Section title="Einstellungen">
        <Card style={s.gap}>
          <SettingRow
            label="Trainings-Erinnerungen"
            value={set.notificationsEnabled}
            onChange={(v) => updateSettings({ notificationsEnabled: v })}
          />
          <SettingRow
            label="Mahlzeiten-Erinnerungen"
            value={set.mealReminders}
            onChange={(v) => updateSettings({ mealReminders: v })}
          />
          <GoalRow
            label="Wochenziel Training"
            value={set.weeklyTrainingGoal}
            suffix="Einheiten"
            onChange={(v) => updateSettings({ weeklyTrainingGoal: v })}
          />
          <GoalRow
            label="Wochenziel Projekte"
            value={set.weeklyProjectGoalHours}
            suffix="Std."
            onChange={(v) => updateSettings({ weeklyProjectGoalHours: v })}
          />
        </Card>
      </Section>

      {/* Version (wie SaniAlarmPlaner: Version-Pill in den Einstellungen) */}
      <Text style={s.versionText}>{APP_VERSION.label}</Text>

      <SleepForm visible={sleepOpen} onClose={() => setSleepOpen(false)} />
      <MealForm visible={mealOpen} onClose={() => setMealOpen(false)} />
    </ScrollView>
  );
}

function SettingRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={s.settingRow}>
      <Text style={s.itemTitle}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.borderStrong }}
      />
    </View>
  );
}

function GoalRow({
  label,
  value,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  suffix: string;
  onChange: (v: number) => void;
}) {
  return (
    <View style={s.settingRow}>
      <Text style={s.itemTitle}>{label}</Text>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: spacing(2) }}
      >
        <TouchableOpacity
          onPress={() => onChange(Math.max(0, value - 1))}
          style={s.stepper}
        >
          <Text style={s.stepperText}>âˆ’</Text>
        </TouchableOpacity>
        <Text style={s.goalValue}>
          {value} {suffix}
        </Text>
        <TouchableOpacity onPress={() => onChange(value + 1)} style={s.stepper}>
          <Text style={s.stepperText}>ï¼‹</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function NewTaskRow() {
  const [title, setTitle] = useState("");
  return (
    <View style={s.newTaskRow}>
      <TextInput
        style={s.input}
        value={title}
        onChangeText={setTitle}
        placeholder="Neue Aufgabe…"
        placeholderTextColor={colors.textFaint}
      />
      <TouchableOpacity
        style={s.addBtn}
        onPress={() => {
          if (!title.trim()) return;
          addTask({
            title: title.trim(),
            category: "other" as CategoryKey,
            priority: "normal",
            done: false,
          });
          setTitle("");
        }}
      >
        <Text style={{ color: colors.accent, fontWeight: "800", fontSize: 16 }}>
          ï¼‹
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function SleepForm({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const [bed, setBed] = useState("23:00");
  const [wake, setWake] = useState("07:00");
  const [quality, setQuality] = useState(3);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={s.modalBackdrop} onPress={onClose}>
        <Pressable style={s.modalSheet} onPress={() => {}}>
          <Text style={s.modalTitle}>Schlaf heute eintragen</Text>
          <View style={s.row2}>
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={bed}
              onChangeText={setBed}
              placeholder="Schlafenszeit"
              placeholderTextColor={colors.textFaint}
            />
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={wake}
              onChangeText={setWake}
              placeholder="Aufstehzeit"
              placeholderTextColor={colors.textFaint}
            />
          </View>
          <Text style={s.dim}>Qualität: {quality}/5</Text>
          <View style={s.qualityRow}>
            {[1, 2, 3, 4, 5].map((q) => (
              <TouchableOpacity key={q} onPress={() => setQuality(q)}>
                <Text
                  style={{ fontSize: 24, opacity: q <= quality ? 1 : 0.25 }}
                >
                  â˜…
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Button
            label="Speichern"
            onPress={() => {
              upsertSleep({
                date: iso(new Date()),
                bedTime: bed,
                wakeTime: wake,
                quality,
              });
              onClose();
            }}
          />
          <Button label="Abbrechen" variant="ghost" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function MealForm({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const [slot, setSlot] = useState<"breakfast" | "lunch" | "dinner" | "snack">(
    "lunch",
  );
  const [title, setTitle] = useState("");
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={s.modalBackdrop} onPress={onClose}>
        <Pressable style={s.modalSheet} onPress={() => {}}>
          <Text style={s.modalTitle}>Mahlzeit planen</Text>
          <View style={s.catWrap}>
            {SLOTS.map((sl) => (
              <TouchableOpacity
                key={sl.key}
                onPress={() => setSlot(sl.key)}
                style={[
                  s.catChip,
                  {
                    borderColor:
                      slot === sl.key ? colors.accent : colors.border,
                    backgroundColor:
                      slot === sl.key ? colors.accentSoft : colors.surfaceAlt,
                  },
                ]}
              >
                <Text
                  style={{
                    color: slot === sl.key ? colors.accent : colors.textDim,
                    fontSize: 11,
                    fontWeight: "700",
                  }}
                >
                  {sl.glyph} {sl.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            style={s.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Was gibt's?"
            placeholderTextColor={colors.textFaint}
          />
          <Button
            label="Speichern"
            onPress={() => {
              if (!title.trim()) return;
              addMeal({ date: iso(new Date()), slot, title: title.trim() });
              setTitle("");
              onClose();
            }}
          />
          <Button label="Abbrechen" variant="ghost" />
        </Pressable>
      </Pressable>
    </Modal>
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
  link: { color: colors.accent, fontWeight: "600", fontSize: 13 },
  hint: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: spacing(1),
    paddingHorizontal: spacing(0.5),
  },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing(4),
  },
  div: { width: 1, height: 34, backgroundColor: colors.borderStrong },
  rowCard: { paddingVertical: spacing(3), marginBottom: spacing(2) },
  itemTitle: { color: colors.text, fontSize: 15, fontWeight: "600" },
  dim: { color: colors.textDim, fontSize: 13 },
  versionText: { color: colors.textFaint, fontSize: 12, textAlign: "center", marginTop: spacing(2), letterSpacing: 0.5 },
  gap: { gap: spacing(3) },
  settingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stepper: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperText: { color: colors.text, fontSize: 16, fontWeight: "700" },
  goalValue: {
    color: colors.accent,
    fontWeight: "700",
    minWidth: 70,
    textAlign: "center",
  },
  newTaskRow: { flexDirection: "row", gap: spacing(2) },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(2.5),
    fontSize: 15,
    flex: 1,
  },
  addBtn: {
    width: 46,
    borderRadius: radius.md,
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
  catWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  catChip: {
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1.5),
  },
  row2: { flexDirection: "row", gap: spacing(2) },
  qualityRow: {
    flexDirection: "row",
    gap: spacing(2),
    justifyContent: "center",
    paddingVertical: spacing(2),
  },
});
