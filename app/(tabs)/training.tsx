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
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing, radius, typography } from "../../src/theme";
import {
  Card,
  Section,
  Button,
  Pill,
  EmptyState,
  Stat,
} from "../../src/components/ui";
import { glyphFor } from "../../src/components/icons";
import { useDB, addTraining, deleteTraining } from "../../src/lib/store";
import { fmtShort, fmtDuration, iso } from "../../src/lib/date";
import { SPORT_META, SportKind, TrainingSession } from "../../src/lib/types";

const KINDS: SportKind[] = ["run", "strength", "rowing", "sprint"];

export default function TrainingScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const [kindFilter, setKindFilter] = useState<SportKind | "all">("all");
  const [formOpen, setFormOpen] = useState(false);

  const list = useMemo(() => {
    const t = [...db.trainings].sort((a, b) => b.date.localeCompare(a.date));
    return kindFilter === "all" ? t : t.filter((x) => x.kind === kindFilter);
  }, [db.trainings, kindFilter]);

  const byKind = (k: SportKind) => db.trainings.filter((t) => t.kind === k);
  const best5k = byKind("run")
    .map((t) => t.metrics?.["5km"])
    .filter(Boolean) as number[];
  const pb5k = best5k.length ? Math.min(...best5k) : null;
  const totalKm = byKind("run").reduce((s, t) => s + (t.distance ?? 0), 0);
  const rowKm = byKind("rowing").reduce((s, t) => s + (t.distance ?? 0), 0);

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
        <Text style={s.title}>Training</Text>
        <TouchableOpacity onPress={() => setFormOpen(true)} style={s.addButton}>
          <Text style={s.addText}>ï¼‹ Einheit</Text>
        </TouchableOpacity>
      </View>

      {/* Sportart-Kacheln */}
      <View style={s.kindGrid}>
        {KINDS.map((k) => {
          const meta = SPORT_META[k];
          const n = byKind(k).length;
          return (
            <TouchableOpacity
              key={k}
              style={[
                s.kindTile,
                { borderColor: kindFilter === k ? meta.color : colors.border },
              ]}
              onPress={() => setKindFilter(kindFilter === k ? "all" : k)}
            >
              <Text style={s.kindGlyph}>{glyphFor[k]}</Text>
              <Text style={s.kindLabel}>{meta.label}</Text>
              <Text style={[s.kindCount, { color: meta.color }]}>{n}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Bestleistungen */}
      <Section title="Bestleistungen & Zahlen">
        <Card style={s.statRow}>
          <Stat
            value={pb5k ? fmtDuration(pb5k) : "â€”"}
            label="5 km PB"
            color={SPORT_META.run.color}
          />
          <View style={s.div} />
          <Stat
            value={`${Math.round(totalKm)} km`}
            label="Laufen gesamt"
            color={SPORT_META.run.color}
          />
          <View style={s.div} />
          <Stat
            value={`${Math.round(rowKm)} km`}
            label="Rudern gesamt"
            color={SPORT_META.rowing.color}
          />
        </Card>
      </Section>

      {/* Historie */}
      <Section title="Historie">
        {list.length === 0 ? (
          <Card>
            <EmptyState
              icon="ðŸ‹ï¸"
              title="Noch keine Einheiten"
              subtitle="Trage dein erstes Training ein."
            />
          </Card>
        ) : (
          list.slice(0, 30).map((t) => <TrainingRow key={t.id} t={t} />)
        )}
      </Section>

      <TrainingForm visible={formOpen} onClose={() => setFormOpen(false)} />
    </ScrollView>
  );
}

function TrainingRow({ t }: { t: TrainingSession }) {
  const meta = SPORT_META[t.kind];
  return (
    <Card style={s.rowCard}>
      <Pressable
        style={{
          flex: 1,
          flexDirection: "row",
          gap: spacing(3),
          alignItems: "center",
        }}
        onLongPress={() => deleteTraining(t.id)}
      >
        <Text style={s.rowGlyph}>{glyphFor[t.kind]}</Text>
        <View style={{ flex: 1 }}>
          <Text style={s.rowTitle}>
            {meta.label} Â· {fmtShort(new Date(t.date))}
          </Text>
          <Text style={s.dim}>
            {t.duration} Min.
            {t.distance ? ` Â· ${t.distance} km` : ""}
            {t.rpe ? ` Â· RPE ${t.rpe}` : ""}
            {t.metrics?.["5km"]
              ? ` Â· 5 km: ${fmtDuration(t.metrics["5km"])}`
              : ""}
            {t.sets?.length ? ` Â· ${t.sets.length} SÃ¤tze` : ""}
          </Text>
          {t.notes ? <Text style={s.notes}>{t.notes}</Text> : null}
        </View>
      </Pressable>
    </Card>
  );
}

function TrainingForm({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<SportKind>("run");
  const [duration, setDuration] = useState("60");
  const [distance, setDistance] = useState("");
  const [rpe, setRpe] = useState("6");
  const [km5, setKm5] = useState("");
  const [notes, setNotes] = useState("");

  function save() {
    const metrics: Record<string, number> = {};
    if (km5) metrics["5km"] = Number(km5);
    addTraining({
      kind,
      date: iso(new Date()),
      duration: Number(duration) || 60,
      distance: distance ? Number(distance) : undefined,
      rpe: rpe ? Number(rpe) : undefined,
      notes: notes.trim() || undefined,
      metrics: Object.keys(metrics).length ? metrics : undefined,
    });
    setDistance("");
    setKm5("");
    setNotes("");
    onClose();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={s.modalBackdrop} onPress={onClose}>
        <Pressable style={s.modalSheet} onPress={() => {}}>
          <Text style={s.modalTitle}>Neue Trainingseinheit</Text>
          <View style={s.catWrap}>
            {KINDS.map((k) => (
              <TouchableOpacity
                key={k}
                onPress={() => setKind(k)}
                style={[
                  s.catChip,
                  {
                    borderColor:
                      kind === k ? SPORT_META[k].color : colors.border,
                    backgroundColor:
                      kind === k
                        ? `${SPORT_META[k].color}22`
                        : colors.surfaceAlt,
                  },
                ]}
              >
                <Text
                  style={{
                    color: kind === k ? SPORT_META[k].color : colors.textDim,
                    fontSize: 11,
                    fontWeight: "700",
                  }}
                >
                  {glyphFor[k]} {SPORT_META[k].label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={s.row2}>
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={duration}
              onChangeText={setDuration}
              placeholder="Dauer (Min)"
              placeholderTextColor={colors.textFaint}
              keyboardType="number-pad"
            />
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={distance}
              onChangeText={setDistance}
              placeholder="Distanz (km)"
              placeholderTextColor={colors.textFaint}
              keyboardType="decimal-pad"
            />
          </View>
          <View style={s.row2}>
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={rpe}
              onChangeText={setRpe}
              placeholder="Belastung 1â€“10"
              placeholderTextColor={colors.textFaint}
              keyboardType="number-pad"
            />
            <TextInput
              style={[s.input, { flex: 1 }]}
              value={km5}
              onChangeText={setKm5}
              placeholder="5 km Zeit (sek)"
              placeholderTextColor={colors.textFaint}
              keyboardType="number-pad"
            />
          </View>
          <TextInput
            style={s.input}
            value={notes}
            onChangeText={setNotes}
            placeholder="Notizen"
            placeholderTextColor={colors.textFaint}
            multiline
          />
          <Button label="Speichern" onPress={save} />
          <Button label="Abbrechen" variant="ghost" onPress={onClose} />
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
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { ...typography.display, color: colors.text },
  addButton: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(2),
    borderWidth: 1,
    borderColor: `${colors.accent}55`,
  },
  addText: { color: colors.accent, fontWeight: "700", fontSize: 13 },
  kindGrid: { flexDirection: "row", gap: spacing(2) },
  kindTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing(3),
    alignItems: "center",
    gap: 2,
  },
  kindGlyph: { fontSize: 22 },
  kindLabel: {
    color: colors.textDim,
    fontSize: 10,
    fontWeight: "600",
    textAlign: "center",
  },
  kindCount: { fontSize: 16, fontWeight: "800" },
  statRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing(4),
  },
  div: { width: 1, height: 34, backgroundColor: colors.borderStrong },
  rowCard: { paddingVertical: spacing(3), marginBottom: spacing(2) },
  rowGlyph: { fontSize: 22 },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: "600" },
  notes: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 2,
    fontStyle: "italic",
  },
  dim: { color: colors.textDim, fontSize: 13 },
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
  input: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(3),
    fontSize: 15,
  },
  catWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  catChip: {
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1.5),
  },
  row2: { flexDirection: "row", gap: spacing(2) },
});
