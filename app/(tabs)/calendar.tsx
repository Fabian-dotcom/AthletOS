import React, { useMemo, useState } from "react";
import {
  ScrollView, StyleSheet, Text, View, Modal, Pressable, TextInput, Switch, TouchableOpacity,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing, radius, typography } from "../../src/theme";
import { Card, Section, Button, Pill, EmptyState } from "../../src/components/ui";
import { glyphFor } from "../../src/components/icons";
import { dayOccurrences } from "../../src/lib/repeats";
import {
  useDB, addEvent, deleteEvent, updateEvent, toggleTask, addTask,
} from "../../src/lib/store";
import { iso, parseISO, fmtTime, WDL, addDays, timeOn, fromISODatetime, toISODatetime } from "../../src/lib/date";
import { CATEGORIES, CategoryKey, Priority, AppEvent } from "../../src/lib/types";

type Mode = "day" | "week";

export default function CalendarScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const [anchor, setAnchor] = useState(() => { const d = new Date(); d.setHours(0,0,0,0); return d; });
  const [mode, setMode] = useState<Mode>("day");
  const [formOpen, setFormOpen] = useState(false);

  const weekStart = useMemo(() => addDays(anchor, -((anchor.getDay() + 6) % 7)), [anchor]);
  const days = useMemo(() => Array.from({ length: mode === "day" ? 1 : 7 }, (_, i) => addDays(mode === "day" ? anchor : weekStart, i)), [anchor, weekStart, mode]);

  const eventsFor = (d: Date) =>
    dayOccurrences(d, db.events, db.subjects)
      .sort((a, b) => fromISODatetime(a.start).getTime() - fromISODatetime(b.start).getTime());

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[s.content, { paddingTop: insets.top + spacing(4) }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.head}>
        <Text style={s.title}>Kalender</Text>
        <TouchableOpacity onPress={() => setFormOpen(true)} style={s.addButton}>
          <Text style={s.addText}>ï¼‹ Termin</Text>
        </TouchableOpacity>
      </View>

      {/* Navigation */}
      <View style={s.navRow}>
        <TouchableOpacity onPress={() => setAnchor(addDays(anchor, mode === "day" ? -1 : -7))}>
          <Text style={s.navArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.navLabel}>
          {mode === "day"
            ? `${WDL[anchor.getDay()]}, ${anchor.getDate()}. ${anchor.getMonth() + 1}.`
            : `KW Â· ${weekStart.getDate()}. – ${addDays(weekStart, 6).getDate()}.`}
        </Text>
        <View style={s.modeSwitch}>
          {(["day", "week"] as Mode[]).map(m => (
            <TouchableOpacity key={m} onPress={() => setMode(m)} style={[s.modeBtn, mode === m && s.modeBtnActive]}>
              <Text style={[s.modeText, mode === m && s.modeTextActive]}>{m === "day" ? "Tag" : "Woche"}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity onPress={() => setAnchor(addDays(anchor, mode === "day" ? 1 : 7))}>
          <Text style={s.navArrow}>›</Text>
        </TouchableOpacity>
      </View>

      {/* Terminlisten */}
      {mode === "week" && (
        <View style={s.weekGrid}>
          {days.map(d => (
            <TouchableOpacity key={iso(d)} style={[s.weekCell, iso(d) === iso(new Date()) && s.weekCellToday]} onPress={() => { setAnchor(d); setMode("day"); }}>
              <Text style={s.weekDay}>{WDL[d.getDay()].slice(0, 2)}</Text>
              <Text style={[s.weekNum, iso(d) === iso(new Date()) && { color: colors.accent }]}>{d.getDate()}</Text>
              <View style={s.weekDots}>
                {eventsFor(d).slice(0, 3).map(e => (
                  <View key={e.id} style={[s.weekDot, { backgroundColor: CATEGORIES[e.category].color }]} />
                ))}
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {days.map(d => {
        const list = eventsFor(d);
        return (
          <Section key={iso(d)} title={`${WDL[d.getDay()]}, ${d.getDate()}. ${d.getMonth() + 1}.`}>
            {list.length === 0 ? (
              <Card><Text style={s.dim}>Keine Termine.</Text></Card>
            ) : list.map(e => <EventRow key={e.id} event={e} />)}
          </Section>
        );
      })}

      <EventForm
        visible={formOpen}
        defaultStart={anchor}
        onClose={() => setFormOpen(false)}
      />
    </ScrollView>
  );
}

function EventRow({ event: e }: { event: AppEvent }) {
  const c = CATEGORIES[e.category];
  return (
    <Card style={s.evCard}>
      <Pressable style={{ flex: 1 }} onLongPress={() => deleteEvent(e.id)}>
        <View style={s.evRow}>
          <View style={[s.evBar, { backgroundColor: c.color }]} />
          <View style={{ flex: 1 }}>
            <Text style={[s.evTitle, e.done && s.evDone]}>{e.title}</Text>
            <Text style={s.dim}>
              {fmtTime(fromISODatetime(e.start))}–{fmtTime(fromISODatetime(e.end))} Â· {c.label}
              {e.location ? ` Â· ${e.location}` : ""}
            </Text>
          </View>
          <View style={s.evFlags}>
            <Pill label={e.flexible ? "flexibel" : "fest"} color={e.flexible ? colors.success : colors.school} dim={!e.flexible} />
            <TouchableOpacity onPress={() => updateEvent(e.id, { done: !e.done })} style={s.checkBtn}>
              <Text style={{ color: e.done ? colors.success : colors.textFaint, fontSize: 16 }}>{e.done ? "âœ“" : "â—‹"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Pressable>
    </Card>
  );
}

function EventForm({ visible, onClose, defaultStart }: {
  visible: boolean; onClose: () => void; defaultStart: Date;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CategoryKey>("sport");
  const [startH, setStartH] = useState("17:00");
  const [durMin, setDurMin] = useState("60");
  const [flexible, setFlexible] = useState(true);
  const [location, setLocation] = useState("");

  function save() {
    if (!title.trim()) return;
    const [h, m] = startH.split(":").map(Number);
    const start = new Date(defaultStart.getFullYear(), defaultStart.getMonth(), defaultStart.getDate(), h || 0, m || 0);
    const end = new Date(start.getTime() + (Number(durMin) || 60) * 60000);
    addEvent({
      title: title.trim(),
      start: toISODatetime(start),
      end: toISODatetime(end),
      category,
      priority: "normal",
      flexible,
      repeat: "none",
      location: location.trim() || undefined,
    });
    setTitle(""); setLocation("");
    onClose();
  }

  const cats = Object.entries(CATEGORIES) as [CategoryKey, { label: string; color: string }][];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.modalBackdrop} onPress={onClose}>
        <Pressable style={s.modalSheet} onPress={() => {}}>
          <Text style={s.modalTitle}>Neuer Termin</Text>
          <TextInput style={s.input} placeholder="Titel" placeholderTextColor={colors.textFaint} value={title} onChangeText={setTitle} />
          <View style={s.catWrap}>
            {cats.map(([key, c]) => (
              <TouchableOpacity key={key} onPress={() => setCategory(key)} style={[s.catChip, { borderColor: category === key ? c.color : colors.border }, { backgroundColor: category === key ? `${c.color}22` : colors.surfaceAlt }]}>
                <Text style={{ color: category === key ? c.color : colors.textDim, fontSize: 11, fontWeight: "700" }}>{glyphFor[key]} {c.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={s.row2}>
            <TextInput style={[s.input, { flex: 1 }]} value={startH} onChangeText={setStartH} placeholder="Start (HH:MM)" placeholderTextColor={colors.textFaint} />
            <TextInput style={[s.input, { flex: 1 }]} value={durMin} onChangeText={setDurMin} placeholder="Dauer (Min)" placeholderTextColor={colors.textFaint} keyboardType="number-pad" />
          </View>
          <TextInput style={s.input} value={location} onChangeText={setLocation} placeholder="Ort (optional)" placeholderTextColor={colors.textFaint} />
          <View style={s.switchRow}>
            <Text style={s.dim}>Flexibler Termin (darf verschoben werden)</Text>
            <Switch value={flexible} onValueChange={setFlexible} trackColor={{ true: colors.accent }} />
          </View>
          <Button label="Speichern" onPress={save} />
          <Button label="Abbrechen" variant="ghost" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing(5), paddingBottom: spacing(12), gap: spacing(5) },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { ...typography.display, color: colors.text },
  addButton: { backgroundColor: colors.accentSoft, borderRadius: radius.full, paddingHorizontal: spacing(3.5), paddingVertical: spacing(2), borderWidth: 1, borderColor: `${colors.accent}55` },
  addText: { color: colors.accent, fontWeight: "700", fontSize: 13 },
  navRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navArrow: { color: colors.textDim, fontSize: 26, paddingHorizontal: spacing(2) },
  navLabel: { color: colors.text, fontWeight: "700", fontSize: 15, flex: 1, textAlign: "center" },
  modeSwitch: { flexDirection: "row", backgroundColor: colors.surfaceAlt, borderRadius: radius.full, padding: 2 },
  modeBtn: { paddingHorizontal: spacing(2.5), paddingVertical: spacing(1), borderRadius: radius.full },
  modeBtnActive: { backgroundColor: colors.accent },
  modeText: { color: colors.textDim, fontSize: 12, fontWeight: "700" },
  modeTextActive: { color: "#fff" },
  weekGrid: { flexDirection: "row", gap: spacing(1) },
  weekCell: { flex: 1, alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.sm, paddingVertical: spacing(2), borderWidth: 1, borderColor: colors.border, gap: 2 },
  weekCellToday: { borderColor: colors.accent },
  weekDay: { color: colors.textFaint, fontSize: 10, fontWeight: "700" },
  weekNum: { color: colors.text, fontSize: 14, fontWeight: "700" },
  weekDots: { flexDirection: "row", gap: 2, marginTop: 2 },
  weekDot: { width: 4, height: 4, borderRadius: 2 },
  evCard: { paddingVertical: spacing(3), marginBottom: spacing(2) },
  evRow: { flexDirection: "row", gap: spacing(3), alignItems: "center" },
  evBar: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  evTitle: { color: colors.text, fontSize: 15, fontWeight: "600" },
  evDone: { textDecorationLine: "line-through", color: colors.textDim },
  evFlags: { alignItems: "flex-end", gap: spacing(1) },
  checkBtn: { padding: 2 },
  dim: { color: colors.textDim, fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  modalSheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing(6), paddingBottom: spacing(10), gap: spacing(3), borderWidth: 1, borderColor: colors.border },
  modalTitle: { ...typography.title, color: colors.text },
  input: { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, color: colors.text, paddingHorizontal: spacing(3.5), paddingVertical: spacing(3), fontSize: 15 },
  catWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  catChip: { borderRadius: radius.full, borderWidth: 1, paddingHorizontal: spacing(2.5), paddingVertical: spacing(1.5) },
  row2: { flexDirection: "row", gap: spacing(2) },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
