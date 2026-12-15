import React, { useEffect, useMemo, useState } from "react";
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
import { Button, Card, Pill } from "../src/components/ui";
import { Eyebrow, BlockRow, Banner } from "../src/components/saniStyle";
import {
  useDB,
  addEventsBulk,
  addMealsBulk,
  upsertSleep,
  upsertRecovery,
} from "../src/lib/store";
import {
  EXPORT_LABELS,
  ExportType,
  exportByType,
  quickContextJson,
  detectPlanType,
  validateTrainingPlan,
  validateMealPlan,
  validateWeeklyPlan,
  buildPlanPreview,
  planToMeals,
  PlanPreview,
  PlanIssue,
} from "../src/lib/aiBridge";
import {
  ImportRecord,
  PlanVersion,
  getImportHistory,
  recordImport,
  getPlanVersions,
} from "../src/lib/aiStorage";
import {
  validateGarminPayload,
  applyGarminDaily,
  cacheGarmin,
  cachedGarmin,
} from "../src/lib/garmin";
import { CATEGORIES, AppEvent } from "../src/lib/types";
import {
  fmtTime,
  fromISODatetime,
  addDays,
  iso,
} from "../src/lib/date";

type Tab = "export" | "import" | "history";

export default function AICoachScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>("export");
  const [selected, setSelected] = useState<Set<ExportType>>(new Set());
  const [shareText, setShareText] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Import
  const [json, setJson] = useState("");
  const [preview, setPreview] = useState<
    (PlanPreview & { planType: string; planName: string }) | null
  >(null);
  const [raw, setRaw] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [editing, setEditing] = useState<{
    index: number;
    title: string;
    startTime: string;
    durMin: string;
  } | null>(null);

  // Historie & Versionen
  const [history, setHistory] = useState<ImportRecord[]>([]);
  const [versions, setVersions] = useState<PlanVersion[]>([]);
  const [viewRecord, setViewRecord] = useState<ImportRecord | null>(null);

  // Garmin
  const [garminJson, setGarminJson] = useState("");
  const [garminMsg, setGarminMsg] = useState<string | null>(null);

  useEffect(() => {
    getImportHistory().then(setHistory);
    getPlanVersions().then(setVersions);
    // Garmin-Auto-Sync beim Öffnen: letzten Cache prüfen (offline-first)
    cachedGarmin().then((c) => {
      if (c && c.daily.length) {
        const fresh = applyGarminDaily(
          JSON.parse(JSON.stringify(db)) as typeof db,
          c.daily,
        );
        if (fresh.sleep || fresh.recovery) {
          setNotice(
            `Garmin-Cache: ${fresh.sleep} Schlaf- und ${fresh.recovery} Recovery-Einträge verfügbar.`,
          );
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle(t: ExportType) {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });
  }

  async function doExport() {
    if (selected.size === 0) {
      setNotice("Erst Daten auswählen.");
      return;
    }
    let combined: string;
    if (selected.size === 1) {
      combined = exportByType([...selected][0], db);
    } else {
      combined = JSON.stringify(
        {
          format: "athletic-os",
          version: 1,
          export_type: "bundle",
          exported_at: new Date().toISOString(),
          data: [...selected].map((t) => JSON.parse(exportByType(t, db)).data),
        },
        null,
        2,
      );
    }
    setShareText(combined);
  }

  async function share(text: string) {
    try {
      await Share.share({ message: text });
    } catch {}
  }

  /* ---------- Import-Flow ---------- */

  function parsePlan(): boolean {
    setErrors([]);
    let obj: unknown;
    try {
      obj = JSON.parse(json);
    } catch {
      setErrors(["Ungültiges JSON."]);
      return false;
    }
    const type = detectPlanType(obj);
    if (!type || type === "bundle") {
      setErrors([
        "Plantyp nicht erkannt (training_plan / meal_plan / weekly_schedule).",
      ]);
      return false;
    }

    let validated;
    if (type === "training_plan") {
      const v = validateTrainingPlan(obj);
      if (!v.ok || !v.result) {
        setErrors(v.errors);
        return false;
      }
      validated = v.result;
    } else if (type === "meal_plan") {
      const v = validateMealPlan(obj);
      if (!v.ok || !v.result) {
        setErrors(v.errors);
        return false;
      }
      validated = v.result;
    } else {
      const v = validateWeeklyPlan(obj);
      if (!v.ok || !v.result) {
        setErrors(v.errors);
        return false;
      }
      validated = v.result;
    }

    const p = buildPlanPreview(validated, type, db.events);
    setPreview({
      ...p,
      planType: type,
      planName: (validated as { name: string }).name,
    });
    setRaw(json);
    return true;
  }

  async function commitPreview(includeConflicts: boolean) {
    if (!preview) return;
    const eventsToApply = includeConflicts
      ? [...preview.free, ...preview.conflicts.map((c) => c.proposed)]
      : preview.free;
    if (eventsToApply.length)
      addEventsBulk(eventsToApply.map(({ id: _id, ...e }) => e));
    if (preview.meals.length) addMealsBulk(preview.meals as never);

    const blocked = includeConflicts ? 0 : preview.conflicts.length;
    const rec = await recordImport(
      {
        plan_type: preview.planType as ImportRecord["plan_type"],
        plan_name: preview.planName,
        items_imported: eventsToApply.length + preview.meals.length,
        conflicts_detected: preview.conflicts.length,
        status:
          blocked > 0 && eventsToApply.length === 0 ? "partial" : "imported",
      },
      raw,
    );
    setHistory((h) => [rec, ...h]);
    getPlanVersions().then(setVersions);
    setPreview(null);
    setJson("");
    setNotice(
      `Import abgeschlossen: ${eventsToApply.length + preview.meals.length} Einträge.` +
        (blocked ? ` ${blocked} Konflikte übersprungen.` : ""),
    );
  }

  function applyEdit() {
    if (!preview || !editing) return;
    setPreview((prev) => {
      if (!prev) return prev;
      const events = [...prev.events];
      const target = events[editing.index];
      if (target) {
        const [h, m] = editing.startTime.split(":").map(Number);
        const s = fromISODatetime(target.start);
        const newStart = new Date(
          s.getFullYear(),
          s.getMonth(),
          s.getDate(),
          h || 0,
          m || 0,
        );
        const newEnd = new Date(
          newStart.getTime() + (Number(editing.durMin) || 60) * 60000,
        );
        events[editing.index] = {
          ...target,
          title: editing.title.trim() || target.title,
          start: `${iso(newStart)}T${fmtTime(newStart)}`,
          end: `${iso(newEnd)}T${fmtTime(newEnd)}`,
        };
      }
      return { ...prev, events };
    });
    setEditing(null);
  }

  /* ---------- Garmin ---------- */

  function importGarmin() {
    setGarminMsg(null);
    let obj: unknown;
    try {
      obj = JSON.parse(garminJson);
    } catch {
      setGarminMsg("Ungültiges JSON.");
      return;
    }
    const v = validateGarminPayload(obj);
    if (!v.ok || !v.daily) {
      setGarminMsg(v.error ?? "Ungültige Daten.");
      return;
    }
    // Übernahme über echte Store-Funktionen (jede Änderung ist ein eigener
    // Snapshot; kein Copy-Objekt mehr, das zwischen DB und UI divergiert).
    let sleepCount = 0, recoveryCount = 0;
    for (const g of v.daily) {
      // Schlafstunden: aus Garmin direkt in db.sleep (Datum, Qualität, Dauer)
      if (g.sleep_hours) {
        if (!db.sleep.some((x) => x.date === g.date)) {
          upsertSleep({
            date: g.date,
            quality: g.sleep_score !== undefined
              ? Math.min(5, Math.max(1, Math.round(g.sleep_score / 20 + 0.5)))
              : undefined,
          });
        }
        sleepCount++;
      }
      // Recovery-Eintrag mit Schlafstunden + Qualität
      const exists = db.recovery?.some((x) => x.date === g.date);
      if (!exists && (g.sleep_hours || g.restingHeartRate !== undefined || g.steps !== undefined)) {
        upsertRecovery({
          date: g.date,
          sleepHours: g.sleep_hours ? Math.round(g.sleep_hours * 10) / 10 : undefined,
          sleepQuality: g.sleep_score !== undefined
            ? Math.min(5, Math.max(1, Math.round(g.sleep_score / 20 + 0.5)))
            : undefined,
        });
        recoveryCount++;
      }
    }
    cacheGarmin(v.daily);
    setGarminMsg(
      `Garmin: ${sleepCount} Schlaf- & ${recoveryCount} Recovery-Tage übernommen.`,
    );
    setGarminJson("");
  }

  const tabDefs: { key: Tab; label: string }[] = [
    { key: "export", label: "Export" },
    { key: "import", label: "Import" },
    { key: "history", label: "Historie" },
  ];

  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[
        s.content,
        { paddingTop: insets.top + spacing(4) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={s.title}>AI Coach</Text>
      <Text style={s.dim}>
        Datensparsame Schnittstelle zu externen KI-Assistenten.
      </Text>

      {/* Quick Export */}
      <BlockRow
        glyph="âš¡"
        color={colors.accent}
        title="Kontext für ChatGPT exportieren"
        subtitle="Ziele, Belastung, freie Zeiten, Recovery – datensparsam"
        onPress={() => share(quickContextJson(db))}
      />

      {notice && <Banner tone="info" title="Hinweis" text={notice} />}

      {/* Tabs */}
      <View style={s.seg}>
        {tabDefs.map((t) => (
          <TouchableOpacity
            key={t.key}
            onPress={() => setTab(t.key)}
            style={[s.segBtn, tab === t.key && s.segBtnActive]}
          >
            <Text style={[s.segText, tab === t.key && s.segTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* ============ EXPORT ============ */}
      {tab === "export" && (
        <>
          <Text style={s.dim}>
            Auswählen, was geteilt werden soll. Nichts wird ungefragt gesendet –
            erst „Teilen“ öffnet das Share Sheet.
          </Text>
          {(Object.keys(EXPORT_LABELS) as ExportType[]).map((t) => {
            const meta = EXPORT_LABELS[t];
            const on = selected.has(t);
            return (
              <TouchableOpacity
                key={t}
                onPress={() => toggle(t)}
                style={[
                  s.exportRow,
                  on && {
                    borderColor: colors.accent,
                    backgroundColor: colors.accentSoft,
                  },
                ]}
              >
                <Text style={{ fontSize: 18 }}>{meta.glyph}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.exportLabel}>{meta.label}</Text>
                  <Text style={s.dimSmall}>{meta.hint}</Text>
                </View>
                <Text
                  style={{
                    color: on ? colors.accent : colors.textFaint,
                    fontWeight: "800",
                    fontSize: 16,
                  }}
                >
                  {on ? "âœ“" : "â—‹"}
                </Text>
              </TouchableOpacity>
            );
          })}
          <Button label={`Teilen (${selected.size})`} onPress={doExport} />
        </>
      )}

      {/* ============ IMPORT ============ */}
      {tab === "import" && !preview && (
        <>
          <TextInput
            style={s.jsonBox}
            value={json}
            onChangeText={setJson}
            placeholder={`{\n  "format": "athletic-os",\n  "type": "training_plan", ...\n}`}
            placeholderTextColor={colors.textFaint}
            multiline
          />
          {errors.length > 0 && (
            <Banner tone="danger" title="Validierung" text={errors.join(" ")} />
          )}
          <Button label="Plan prüfen & Vorschau" onPress={parsePlan} />
          <Text style={s.dimSmall}>
            Unterstützt: training_plan, meal_plan, weekly_schedule. Identischer
            Plan innerhalb 24 h wird als Duplikat verworfen.
          </Text>
        </>
      )}

      {tab === "import" && preview && (
        <>
          <Banner
            tone="info"
            title={`${preview.events.length + preview.meals.length} Einträge erkannt`}
            text={`${preview.conflicts.length} Konflikte Â· ${preview.issues.length} Validierungshinweise`}
          />

          {/* Probleme */}
          {preview.issues.length > 0 && (
            <Card style={{ gap: spacing(1.5) }}>
              <Eyebrow>Validierung</Eyebrow>
              {preview.issues.map((i: PlanIssue, k) => (
                <Text
                  key={k}
                  style={{
                    color:
                      i.severity === "error"
                        ? colors.danger
                        : i.severity === "warning"
                          ? colors.warning
                          : colors.textDim,
                    fontSize: 12,
                  }}
                >
                  {i.severity === "error"
                    ? "âœ•"
                    : i.severity === "warning"
                      ? "âš "
                      : "â„¹"}{" "}
                  {i.item}: {i.message}
                </Text>
              ))}
            </Card>
          )}

          {/* Termine (editierbar) */}
          {preview.events.map((e, idx) => {
            const conflict = preview.conflicts.some((c) => c.proposed === e);
            return (
              <TouchableOpacity
                key={e.id || idx}
                style={[
                  s.evRow,
                  conflict && { borderColor: `${colors.warning}55` },
                ]}
                onPress={() =>
                  setEditing({
                    index: idx,
                    title: e.title,
                    startTime: fmtTime(fromISODatetime(e.start)),
                    durMin: String(
                      Math.round(
                        (fromISODatetime(e.end).getTime() -
                          fromISODatetime(e.start).getTime()) /
                          60000,
                      ),
                    ),
                  })
                }
              >
                <View
                  style={[
                    s.evBar,
                    {
                      backgroundColor:
                        CATEGORIES[e.category]?.color ?? colors.accent,
                    },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <Text style={s.evTitle}>
                    {e.title}{" "}
                    {conflict ? (
                      <Text style={{ color: colors.warning }}>âš </Text>
                    ) : null}
                  </Text>
                  <Text style={s.dimSmall}>
                    {fmtDateOnly(e.start)} Â·
                    {fmtTime(fromISODatetime(e.start))}–
                    {fmtTime(fromISODatetime(e.end))} Â· Tippen zum Bearbeiten
                  </Text>
                </View>
                <Pill
                  label={e.flexible ? "flex." : "fest"}
                  color={e.flexible ? colors.success : colors.school}
                  dim={!e.flexible}
                />
              </TouchableOpacity>
            );
          })}

          {/* Mahlzeiten */}
          {preview.meals.map((m, idx) => (
            <BlockRow
              key={`m-${idx}`}
              glyph="ðŸŽ"
              color={colors.nutrition}
              title={m.title}
              subtitle={`${fmtDateOnly(m.date)} Â· ${m.slot}`}
            />
          ))}

          <Button
            label={`Übernehmen (${preview.free.length})`}
            onPress={() => commitPreview(false)}
          />
          {preview.conflicts.length > 0 && (
            <Button
              label={`Alle inkl. Konflikte (${preview.events.length})`}
              variant="ghost"
              onPress={() => commitPreview(true)}
            />
          )}
          <Button
            label="Verwerfen"
            variant="ghost"
            onPress={() => setPreview(null)}
          />
        </>
      )}

      {/* ============ HISTORIE ============ */}
      {tab === "history" && (
        <>
          <View style={s.sectionHead}>
            <Eyebrow>Importhistorie</Eyebrow>
          </View>
          {history.length === 0 ? (
            <Text style={s.dim}>Noch keine Imports.</Text>
          ) : (
            history
              .slice(0, 20)
              .map((h) => (
                <BlockRow
                  key={h.id}
                  glyph={
                    h.status === "discarded"
                      ? "ðŸš«"
                      : h.status === "partial"
                        ? "âš ï¸"
                        : "âœ…"
                  }
                  color={
                    h.status === "discarded"
                      ? colors.danger
                      : h.status === "partial"
                        ? colors.warning
                        : colors.success
                  }
                  title={`${h.plan_name} (${h.plan_type.replace("_plan", "").replace("_", " ")})`}
                  subtitle={`${new Date(h.imported_at).toLocaleDateString("de-DE")} Â· ${h.items_imported} Einträge Â· ${h.conflicts_detected} Konflikte Â· ${h.status}`}
                  onPress={() => setViewRecord(h)}
                />
              ))
          )}

          <View style={s.sectionHead}>
            <Eyebrow>Planversionen</Eyebrow>
          </View>
          {versions.length === 0 ? (
            <Text style={s.dim}>Noch keine Versionen gespeichert.</Text>
          ) : (
            versions.slice(0, 15).map((v) => (
              <BlockRow
                key={v.id}
                glyph="ðŸ—‚ï¸"
                color={colors.project}
                title={v.name}
                subtitle={`${new Date(v.created_at).toLocaleDateString("de-DE")} Â· ${v.plan_type.replace("_plan", "")}`}
                onPress={() => {
                  setJson(v.raw);
                  setTab("import");
                }}
              />
            ))
          )}
          <Text style={s.dimSmall}>
            Tippen auf eine Version lädt sie in den Import – alte Versionen
            bleiben erhalten.
          </Text>
        </>
      )}

      {/* ============ GARMIN ============ */}
      <View style={s.sectionHead}>
        <Eyebrow>Garmin</Eyebrow>
      </View>
      <Text style={s.dimSmall}>
        Schritte, Ruhepuls & Schlaf importieren. Garmin OAuth braucht später ein
        Backend – bis dahin: Garmin-Daily-Summary-JSON hier einfügen (Format:{" "}
        {'{ "daily": [...] }'}).
      </Text>
      <TextInput
        style={[s.jsonBox, { minHeight: 90 }]}
        value={garminJson}
        onChangeText={setGarminJson}
        placeholder={`{\n  "daily": [\n    { "date": "2026-12-14", "steps": 12400, "restingHeartRate": 52, "sleep_hours": 7.6, "sleep_score": 82 }\n  ]\n}`}
        placeholderTextColor={colors.textFaint}
        multiline
      />
      {garminMsg && <Banner tone="info" title="Garmin" text={garminMsg} />}
      <Button label="Garmin-Daten übernehmen" onPress={importGarmin} />

      {/* Edit-Modal */}
      <Modal
        visible={!!editing}
        transparent
        animationType="slide"
        onRequestClose={() => setEditing(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setEditing(null)}>
          <Pressable style={s.modalSheet} onPress={() => {}}>
            <Text style={s.modalTitle}>Eintrag bearbeiten</Text>
            <TextInput
              style={s.input}
              value={editing?.title ?? ""}
              onChangeText={(t) =>
                setEditing((e) => (e ? { ...e, title: t } : e))
              }
              placeholder="Titel"
              placeholderTextColor={colors.textFaint}
            />
            <View style={{ flexDirection: "row", gap: spacing(2) }}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                value={editing?.startTime ?? ""}
                onChangeText={(t) =>
                  setEditing((e) => (e ? { ...e, startTime: t } : e))
                }
                placeholder="Start (HH:MM)"
                placeholderTextColor={colors.textFaint}
              />
              <TextInput
                style={[s.input, { flex: 1 }]}
                value={editing?.durMin ?? ""}
                onChangeText={(t) =>
                  setEditing((e) => (e ? { ...e, durMin: t } : e))
                }
                placeholder="Dauer (Min)"
                placeholderTextColor={colors.textFaint}
                keyboardType="number-pad"
              />
            </View>
            <Button label="Übernehmen" onPress={applyEdit} />
            <Button
              label="Abbrechen"
              variant="ghost"
              onPress={() => setEditing(null)}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Historie-Detail */}
      <Modal
        visible={!!viewRecord}
        transparent
        animationType="slide"
        onRequestClose={() => setViewRecord(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setViewRecord(null)}>
          <Pressable style={s.modalSheet} onPress={() => {}}>
            <Text style={s.modalTitle}>{viewRecord?.plan_name}</Text>
            {viewRecord && (
              <>
                <Text style={s.dim}>
                  Importiert:{" "}
                  {new Date(viewRecord.imported_at).toLocaleString("de-DE")}
                </Text>
                <Text style={s.dim}>Typ: {viewRecord.plan_type}</Text>
                <Text style={s.dim}>Einträge: {viewRecord.items_imported}</Text>
                <Text style={s.dim}>
                  Konflikte: {viewRecord.conflicts_detected}
                </Text>
                <Text style={s.dim}>Status: {viewRecord.status}</Text>
              </>
            )}
            <Button
              label="Schließen"
              variant="ghost"
              onPress={() => setViewRecord(null)}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Export-Share */}
      <Modal
        visible={!!shareText}
        transparent
        animationType="slide"
        onRequestClose={() => setShareText(null)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setShareText(null)}>
          <Pressable style={s.modalSheet} onPress={() => {}}>
            <Text style={s.modalTitle}>Export Vorschau</Text>
            <TextInput
              style={[s.jsonBox, { minHeight: 220 }]}
              value={shareText ?? ""}
              editable={false}
              multiline
            />
            <Button
              label="Teilen (Share Sheet)"
              onPress={() => share(shareText!)}
            />
            <Button
              label="Schließen"
              variant="ghost"
              onPress={() => setShareText(null)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

function fmtDateOnly(v: string): string {
  return v.slice(8, 10) + "." + v.slice(5, 7) + ".";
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
  dimSmall: { color: colors.textFaint, fontSize: 12, lineHeight: 17 },
  seg: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 2,
    marginTop: spacing(2),
  },
  segBtn: {
    flex: 1,
    paddingVertical: spacing(1.5),
    borderRadius: radius.full,
    alignItems: "center",
  },
  segBtnActive: { backgroundColor: colors.accent },
  segText: { color: colors.textDim, fontSize: 13, fontWeight: "700" },
  segTextActive: { color: "#fff" },
  exportRow: {
    flexDirection: "row",
    gap: spacing(3),
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3.5),
  },
  exportLabel: { color: colors.text, fontWeight: "600", fontSize: 14 },
  jsonBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    padding: spacing(3.5),
    fontFamily: "monospace",
    fontSize: 12,
    minHeight: 140,
    textAlignVertical: "top",
  },
  evRow: {
    flexDirection: "row",
    gap: spacing(3),
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3),
  },
  evBar: { width: 4, alignSelf: "stretch", borderRadius: 2 },
  evTitle: { color: colors.text, fontSize: 14, fontWeight: "600" },
  sectionHead: { marginTop: spacing(3), marginBottom: spacing(1) },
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
});
