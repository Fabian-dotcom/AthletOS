import React, { useEffect, useMemo, useState } from "react";
import {
  ScrollView, StyleSheet, Text, View, Modal, Pressable,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing, radius, typography } from "../../src/theme";
import { Button, Pill } from "../../src/components/ui";
import { StatTile, NextCard, Banner, BlockRow, ScoreBar, Eyebrow } from "../../src/components/saniStyle";
import { glyphFor } from "../../src/components/icons";
import { useDB, updateEvent, upsertRecovery } from "../../src/lib/store";
import {
  greeting, fmtDate, fmtTime, WD, iso, fromISODatetime, addDays, WDL, MONTHS,
} from "../../src/lib/date";
import { CATEGORIES, AppEvent } from "../../src/lib/types";
import { proposeReschedule, loadWarning } from "../../src/lib/scheduler";
import { computeRecovery } from "../../src/lib/recovery";

export default function Dashboard() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const now = new Date();
  const today = iso(now);

  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [proposals, setProposals] = useState<{ event: AppEvent; newStart: string; newEnd: string; reason: string }[]>([]);
  const [selected, setSelected] = useState<number | null>(null);

  const todayEvents = useMemo(
    () => db.events
      .filter(e => iso(fromISODatetime(e.start)) === today)
      .sort((a, b) => fromISODatetime(a.start).getTime() - fromISODatetime(b.start).getTime()),
    [db.events, today],
  );

  const nextEvent = todayEvents.find(e => !e.done && fromISODatetime(e.start) >= now);
  const openTasks = db.tasks.filter(t => !t.done);

  const weekStart = useMemo(() => addDays(now, -((now.getDay() + 6) % 7)), [now]);
  const weekTrainings = useMemo(
    () => db.trainings.filter(t => t.date >= iso(weekStart)),
    [db.trainings],
  );
  const loadWarn = useMemo(() => loadWarning(db.trainings), [db.trainings]);

  const dayItems = todayEvents.length + db.tasks.filter(t => t.due === today).length;
  const doneItems = todayEvents.filter(e => e.done).length + db.tasks.filter(t => t.due === today && t.done).length;
  const progress = dayItems === 0 ? 0 : doneItems / dayItems;

  // Recovery Center
  const recoveryToday = db.recovery?.find(r => r.date === today);
  const recovery = useMemo(
    () => computeRecovery(recoveryToday, db.trainings),
    [recoveryToday, db.trainings],
  );

  function openReschedule() {
    const flexible = todayEvents.filter(e => e.flexible && !e.done);
    if (flexible.length === 0) setProposals([]);
    else setProposals(proposeReschedule(flexible[0], {
      events: db.events,
      bedTime: db.settings.bedTime,
      wakeTime: db.settings.wakeTime,
    }));
    setRescheduleOpen(true);
  }

  function applyProposal(i: number) {
    const p = proposals[i];
    if (!p) return;
    updateEvent(p.event.id, { start: p.newStart, end: p.newEnd });
    setRescheduleOpen(false);
  }

  // Relativer Tag fÃ¼r NextCard (wie "Heute"/"Morgen"/"In X Tagen" im Sani-Planer)
  const relLabel = nextEvent
    ? (() => {
        const d = fromISODatetime(nextEvent.start);
        const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 864e5);
        return diff === 0 ? "Heute" : diff === 1 ? "Morgen" : `In ${diff} Tagen`;
      })()
    : null;

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[s.content, { paddingTop: insets.top + spacing(4) }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header wie renderHeader(): BegrÃ¼ÃŸung + heutige Zeile */}
      <View style={s.header}>
        <View>
          <Text style={s.hello}>{greeting(now)},</Text>
          <Text style={s.name}>{db.settings.name || "Athlet"}</Text>
        </View>
        <Text style={s.todayLine}>{WDL[now.getDay()]}, {now.getDate()}. {MONTHS[now.getMonth()]} Â· KW {Math.ceil(((+weekStart - +new Date(now.getFullYear(), 0, 1)) / 864e5 + 1) / 7)}</Text>
      </View>

      {/* Alarm-/Warnbanner wie renderPanicBanner() */}
      {loadWarn ? (
        <Banner tone="warn" title="Belastungs-Warnung" text={loadWarn} />
      ) : recovery.level === "kritisch" ? (
        <Banner tone="danger" title="Erholung berÃ¼cksichtigen" text={recovery.advice} actionLabel="Eintragen" onAction={() => router.push("/recovery")} />
      ) : null}

      {/* 4er-Stat-Grid wie renderStats() */}
      <View style={s.statGrid}>
        <StatTile glyph="ðŸ”¥" color={colors.accent} label="Training diese Woche" value={`${weekTrainings.length}`} suffix={`/${db.settings.weeklyTrainingGoal}`} />
        <StatTile glyph="âœ…" color={colors.school} label="Offene Aufgaben" value={openTasks.length} />
        <StatTile glyph="ðŸ˜´" color={colors.sleep} label="Schlafziel" value={db.settings.sleepGoalHours} suffix=" h" />
        <StatTile glyph="âš¡" color={colors.sprint} label="Heute erledigt" value={`${doneItems}/${dayItems}`} />
      </View>

      {/* Hero: Mein nÃ¤chster Termin (wie renderNext()) */}
      <NextCard
        eyebrow="Mein nÃ¤chster Termin"
        dateLine={nextEvent
          ? `${WDL[fromISODatetime(nextEvent.start).getDay()]}, ${fromISODatetime(nextEvent.start).getDate()}. ${MONTHS[fromISODatetime(nextEvent.start).getMonth()].slice(0, 3)}`
          : "Keine Termine geplant"}
        pill={relLabel ?? "Frei"}
        accentColor={colors.accent}
        meta={nextEvent
          ? [`${fmtTime(fromISODatetime(nextEvent.start))} â€“ ${fmtTime(fromISODatetime(nextEvent.end))}`,
             `${glyphFor[nextEvent.category] ?? "ðŸ“Œ"} ${CATEGORIES[nextEvent.category].label}`,
             nextEvent.location ?? ""].filter(Boolean)
          : ["Trage Termine im Kalender ein oder plane ein Training."]}
        onPress={() => router.push("/calendar")}
      />

      {/* Tagesfortschritt + Tag neu planen */}
      <View style={s.progressCard}>
        <Eyebrow>Tagesfortschritt</Eyebrow>
        <Text style={s.progressValue}>{Math.round(progress * 100)} %</Text>
        <Text style={s.progressSub}>{doneItems} von {dayItems} erledigt</Text>
        <ScoreBar value={progress * 100} color={colors.accent} />
        <Button label="âŸ³  Tag neu planen" onPress={openReschedule} />
      </View>

      {/* Recovery-Kachel */}
      <NextCard
        eyebrow="Recovery Center"
        dateLine={`Erholung: ${recovery.score}/100`}
        pill={recovery.level === "gut" ? "Bereit" : recovery.level === "ok" ? "Moderat" : "Schonen"}
        accentColor={recovery.level === "gut" ? colors.success : recovery.level === "ok" ? colors.warning : colors.danger}
        meta={[recovery.advice]}
        onPress={() => router.push("/recovery")}
      />

      {/* TagesÃ¼bersicht als BlockRows (.blk) */}
      <View style={s.sectionHead}>
        <Eyebrow>Heute</Eyebrow>
        <Text style={s.link} onPress={() => router.push("/calendar")}>Kalender â†’</Text>
      </View>
      {todayEvents.length === 0 ? (
        <Text style={s.dim}>Keine Termine eingetragen.</Text>
      ) : (
        todayEvents.map(e => {
          const c = CATEGORIES[e.category];
          return (
            <BlockRow
              key={e.id}
              glyph={glyphFor[e.category] ?? "ðŸ“Œ"}
              color={c.color}
              title={e.title}
              subtitle={`${fmtTime(fromISODatetime(e.start))} Â· ${c.label}`}
              right={e.flexible ? <Pill label="flex." color={colors.success} /> : <Pill label="fest" color={c.color} dim />}
            />
          );
        })
      )}

      {/* Aufgaben */}
      <View style={s.sectionHead}>
        <Eyebrow>Anstehende Aufgaben</Eyebrow>
        <Text style={s.link} onPress={() => router.push("/profile")}>Alle â†’</Text>
      </View>
      {openTasks.length === 0 ? (
        <Text style={s.dim}>Alles abgehakt. ðŸ’ª</Text>
      ) : (
        openTasks.slice(0, 4).map(t => (
          <BlockRow
            key={t.id}
            glyph={glyphFor.tasks}
            color={colors.school}
            title={t.title}
            subtitle={t.due ? `bis ${fmtDate(new Date(t.due))}` : CATEGORIES[t.category].label}
          />
        ))
      )}

      {/* Umplanungs-Modal */}
      <Modal visible={rescheduleOpen} transparent animationType="slide">
        <Pressable style={s.modalBackdrop} onPress={() => setRescheduleOpen(false)}>
          <Pressable style={s.modalSheet} onPress={() => {}}>
            <Text style={s.modalTitle}>Tag neu planen</Text>
            {proposals.length === 0 ? (
              <Text style={s.dim}>Keine flexiblen Termine zum Verschieben gefunden.</Text>
            ) : (
              <>
                <Text style={s.modalSub}>
                  VorschlÃ¤ge fÃ¼r â€ž{proposals[0]?.event.title}â€œ â€“ feste Termine bleiben unberÃ¼hrt.
                </Text>
                {proposals.map((p, i) => (
                  <Pressable key={i} style={[s.option, selected === i && s.optionActive]} onPress={() => setSelected(i)}>
                    <Text style={s.optionMain}>{fmtTime(fromISODatetime(p.newStart))} â€“ {fmtTime(fromISODatetime(p.newEnd))}</Text>
                    <Text style={s.dim}>{p.reason}</Text>
                  </Pressable>
                ))}
                <Button label="Ãœbernehmen" onPress={() => applyProposal(selected ?? 0)} />
                <Button label="Abbrechen" variant="ghost" onPress={() => setRescheduleOpen(false)} style={{ marginTop: spacing(2) }} />
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing(5), paddingBottom: spacing(12), gap: spacing(4) },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  hello: { color: colors.textDim, fontSize: 16 },
  name: { ...typography.display, color: colors.text },
  todayLine: { color: colors.textFaint, fontSize: 12, fontWeight: "600", textAlign: "right" },
  statGrid: { flexDirection: "row", gap: spacing(2) },
  progressCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(5),
    gap: spacing(2.5),
  },
  progressValue: { color: colors.text, fontSize: 40, fontWeight: "800", letterSpacing: -1 },
  progressSub: { color: colors.textDim, fontSize: 13, marginTop: -spacing(1.5) },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing(1) },
  link: { color: colors.accent, fontWeight: "600", fontSize: 13 },
  dim: { color: colors.textDim, fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    padding: spacing(6), paddingBottom: spacing(10), gap: spacing(3), borderWidth: 1, borderColor: colors.border,
  },
  modalTitle: { ...typography.title, color: colors.text },
  modalSub: { color: colors.textDim, fontSize: 13 },
  option: {
    backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing(3.5),
    borderWidth: 1, borderColor: colors.border, gap: 2,
  },
  optionActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  optionMain: { color: colors.text, fontWeight: "700", fontSize: 15 },
});
