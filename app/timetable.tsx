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
  addSubject,
  deleteSubject,
  setSubjectPausedMonth,
  setSubjectActiveFrom,
} from "../src/lib/store";
import { SchoolSubject } from "../src/lib/types";
import { MONTHS } from "../src/lib/date";

const DAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

/**
 * Stundenplan-Verwaltung – Fächer mit Wochentag/Zeit, plus Pausen-Regel
 * (z. B. "Dienstag-Rudern pausiert ab März" bzw. "aktiv ab Monat X").
 */
export default function TimetableScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [day, setDay] = useState(1);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("08:45");
  const [room, setRoom] = useState("");

  const [pauseFor, setPauseFor] = useState<SchoolSubject | null>(null);
  const [pauseMonth, setPauseMonth] = useState("");

  function save() {
    if (!name.trim()) return;
    addSubject({
      name: name.trim(),
      day,
      start,
      end,
      room: room.trim() || undefined,
    });
    setName("");
    setRoom("");
    setFormOpen(false);
  }

  const sorted = [...db.subjects].sort(
    (a, b) => a.day - b.day || a.start.localeCompare(b.start),
  );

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
        <Text style={s.title}>Stundenplan</Text>
        <TouchableOpacity onPress={() => setFormOpen(true)} style={s.addBtn}>
          <Text style={s.addText}>ï¼‹ Fach</Text>
        </TouchableOpacity>
      </View>
      <Text style={s.dim}>
        Fächer erscheinen automatisch im Kalender und blockieren die Umplanung
        (Schule = immer fest).
      </Text>

      {sorted.length === 0 ? (
        <Card>
          <Text style={s.dim}>Noch keine Fächer.</Text>
        </Card>
      ) : (
        sorted.map((sub) => (
          <Card key={sub.id}>
            <BlockRow
              glyph="ðŸŽ“"
              color={colors.school}
              title={`${sub.name} Â· ${DAYS[sub.day]} ${sub.start}–${sub.end}`}
              subtitle={sub.room ?? undefined}
              right={
                <TouchableOpacity
                  onPress={() => {
                    setPauseFor(sub);
                    setPauseMonth("");
                  }}
                >
                  <Text
                    style={{
                      color: colors.warning,
                      fontWeight: "700",
                      fontSize: 12,
                    }}
                  >
                    Pausen â–¾
                  </Text>
                </TouchableOpacity>
              }
            />
          </Card>
        ))
      )}

      {/* Fach-Formular */}
      <Modal
        visible={formOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFormOpen(false)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setFormOpen(false)}>
          <Pressable style={s.modalSheet} onPress={() => {}}>
            <Text style={s.modalTitle}>Neues Fach</Text>
            <TextInput
              style={s.input}
              value={name}
              onChangeText={setName}
              placeholder="Fachname"
              placeholderTextColor={colors.textFaint}
            />
            <View style={s.dayRow}>
              {DAYS.map((d, i) => (
                <TouchableOpacity
                  key={i}
                  onPress={() => setDay(i)}
                  style={[s.dayChip, day === i && s.dayChipActive]}
                >
                  <Text
                    style={{
                      color: day === i ? colors.accent : colors.textDim,
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    {d}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: "row", gap: spacing(2) }}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                value={start}
                onChangeText={setStart}
                placeholder="Von (HH:MM)"
                placeholderTextColor={colors.textFaint}
              />
              <TextInput
                style={[s.input, { flex: 1 }]}
                value={end}
                onChangeText={setEnd}
                placeholder="Bis (HH:MM)"
                placeholderTextColor={colors.textFaint}
              />
            </View>
            <TextInput
              style={s.input}
              value={room}
              onChangeText={setRoom}
              placeholder="Raum (optional)"
              placeholderTextColor={colors.textFaint}
            />
            <Button label="Speichern" onPress={save} />
            <Button
              label="Abbrechen"
              variant="ghost"
              onPress={() => setFormOpen(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Pausen-/Aktiv-Regel */}
      <Modal
        visible={!!pauseFor}
        transparent
        animationType="slide"
        onRequestClose={() => setPauseFor(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setPauseFor(null)}>
          <Pressable style={s.modalSheet} onPress={() => {}}>
            <Text style={s.modalTitle}>{pauseFor?.name}</Text>
            <Text style={s.dim}>
              Beispiel: Rudern dienstags pausiert ab März → Monat 3. Leere
              Felder = immer aktiv.
            </Text>
            <View style={s.monthRow}>
              {MONTHS.map((m, i) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => setPauseMonth(String(i + 1))}
                  style={[
                    s.monthChip,
                    pauseMonth === String(i + 1) && s.monthChipActive,
                  ]}
                >
                  <Text
                    style={{
                      color:
                        pauseMonth === String(i + 1)
                          ? colors.accent
                          : colors.textDim,
                      fontSize: 10,
                      fontWeight: "700",
                    }}
                  >
                    {m.slice(0, 3)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Button
              label="Pausiert ab diesem Monat"
              onPress={() => {
                if (pauseFor && pauseMonth)
                  setSubjectPausedMonth(pauseFor.id, Number(pauseMonth));
                setPauseFor(null);
              }}
            />
            <Button
              label="Aktiv erst ab diesem Monat"
              onPress={() => {
                if (pauseFor && pauseMonth)
                  setSubjectActiveFrom(pauseFor.id, Number(pauseMonth));
                setPauseFor(null);
              }}
            />
            <Button
              label="Regel entfernen"
              variant="ghost"
              onPress={() => {
                if (pauseFor) {
                  setSubjectPausedMonth(pauseFor.id, undefined);
                  setSubjectActiveFrom(pauseFor.id, undefined);
                }
                setPauseFor(null);
              }}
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
  dim: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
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
  dayRow: { flexDirection: "row", gap: spacing(1) },
  dayChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing(1.5),
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayChipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  monthRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1) },
  monthChip: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing(2),
    paddingVertical: spacing(1),
  },
  monthChipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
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
