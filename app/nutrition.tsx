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
  addRecipe,
  deleteRecipe,
  addShoppingItem,
  toggleShoppingItem,
  deleteShoppingItem,
  clearDoneShopping,
  recipeToShopping,
} from "../src/lib/store";
import { Recipe } from "../src/lib/types";

const SLOTS = [
  { key: "any", label: "Beliebig", glyph: "ðŸ½ï¸" },
  { key: "breakfast", label: "Frühstück", glyph: "ðŸŒ…" },
  { key: "lunch", label: "Mittag", glyph: "â˜€ï¸" },
  { key: "dinner", label: "Abend", glyph: "ðŸŒ™" },
  { key: "snack", label: "Snack", glyph: "ðŸ¥œ" },
] as const;

/** Ernährung v2: Rezepte & Einkaufsliste – Energieversorgung ohne Defizitlogik. */
export default function NutritionScreen() {
  const db = useDB();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"recipes" | "shopping">("recipes");

  // Rezept-Formular
  const [rOpen, setROpen] = useState(false);
  const [rTitle, setRTitle] = useState("");
  const [rSlot, setRSlot] = useState<Recipe["slot"]>("any");
  const [rIngredients, setRIngredients] = useState("");

  // Einkaufsliste
  const [sTitle, setSTitle] = useState("");

  const recipes = db.recipes ?? [];
  const shopping = db.shopping ?? [];
  const openCount = shopping.filter((s) => !s.done).length;

  function createRecipe() {
    if (!rTitle.trim() || !rIngredients.trim()) return;
    addRecipe({
      title: rTitle.trim(),
      ingredients: rIngredients
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      slot: rSlot,
    });
    setRTitle("");
    setRIngredients("");
    setROpen(false);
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
      <Text style={s.title}>Ernährung</Text>
      <Text style={s.dim}>
        Rezepte & Einkaufsliste. Ausreichende Energie fürs Training – keine
        Kalorien-Defizitlogik.
      </Text>

      <View style={s.seg}>
        <TouchableOpacity
          onPress={() => setTab("recipes")}
          style={[s.segBtn, tab === "recipes" && s.segBtnActive]}
        >
          <Text style={[s.segText, tab === "recipes" && s.segTextActive]}>
            Rezepte ({recipes.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setTab("shopping")}
          style={[s.segBtn, tab === "shopping" && s.segBtnActive]}
        >
          <Text style={[s.segText, tab === "shopping" && s.segTextActive]}>
            Einkauf ({openCount})
          </Text>
        </TouchableOpacity>
      </View>

      {tab === "recipes" && (
        <>
          <Button label="ï¼‹ Rezept erstellen" onPress={() => setROpen(true)} />
          {recipes.length === 0 ? (
            <Card>
              <Text style={s.dim}>
                Noch keine Rezepte. Beispiel: „5 einfache Mittagessen für die
                Schule“ als KI-Plan importieren.
              </Text>
            </Card>
          ) : (
            recipes.map((r) => (
              <Card key={r.id}>
                <BlockRow
                  glyph="ðŸ³"
                  color={colors.nutrition}
                  title={r.title}
                  subtitle={`${r.ingredients.length} Zutaten Â· ${SLOTS.find((x) => x.key === r.slot)?.label ?? r.slot}`}
                  right={
                    <TouchableOpacity onPress={() => recipeToShopping(r.id)}>
                      <Text
                        style={{
                          color: colors.accent,
                          fontWeight: "700",
                          fontSize: 12,
                        }}
                      >
                        → Liste
                      </Text>
                    </TouchableOpacity>
                  }
                />
                {r.ingredients.map((i, k) => (
                  <Text key={k} style={s.ing}>
                    â€¢ {i}
                  </Text>
                ))}
                <Button
                  label="Löschen"
                  variant="ghost"
                  onPress={() => deleteRecipe(r.id)}
                />
              </Card>
            ))
          )}
        </>
      )}

      {tab === "shopping" && (
        <>
          <View style={s.newRow}>
            <TextInput
              style={s.input}
              value={sTitle}
              onChangeText={setSTitle}
              placeholder="Was brauchen wir?"
              placeholderTextColor={colors.textFaint}
            />
            <TouchableOpacity
              style={s.addBtn}
              onPress={() => {
                if (!sTitle.trim()) return;
                addShoppingItem({ title: sTitle.trim() });
                setSTitle("");
              }}
            >
              <Text
                style={{
                  color: colors.accent,
                  fontWeight: "800",
                  fontSize: 16,
                }}
              >
                ï¼‹
              </Text>
            </TouchableOpacity>
          </View>
          {shopping.length === 0 ? (
            <Card>
              <Text style={s.dim}>Liste leer.</Text>
            </Card>
          ) : (
            <Card>
              {shopping.map((i) => (
                <TouchableOpacity
                  key={i.id}
                  style={s.shopRow}
                  onPress={() => toggleShoppingItem(i.id)}
                >
                  <Text
                    style={{
                      color: i.done ? colors.success : colors.textFaint,
                      fontSize: 16,
                    }}
                  >
                    {i.done ? "âœ“" : "â—‹"}
                  </Text>
                  <Text
                    style={[
                      s.shopTitle,
                      i.done && {
                        textDecorationLine: "line-through",
                        color: colors.textFaint,
                      },
                    ]}
                  >
                    {i.title}
                  </Text>
                  <TouchableOpacity onPress={() => deleteShoppingItem(i.id)}>
                    <Text style={{ color: colors.danger }}>âœ•</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
              {shopping.some((i) => i.done) && (
                <Button
                  label="Erledigte entfernen"
                  variant="ghost"
                  onPress={clearDoneShopping}
                />
              )}
            </Card>
          )}
        </>
      )}

      {/* Rezept-Formular */}
      <Modal
        visible={rOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setROpen(false)}
      >
        <Pressable style={s.modalBackdrop} onPress={() => setROpen(false)}>
          <Pressable style={s.modalSheet} onPress={() => {}}>
            <Text style={s.modalTitle}>Neues Rezept</Text>
            <TextInput
              style={s.input}
              value={rTitle}
              onChangeText={setRTitle}
              placeholder="Titel"
              placeholderTextColor={colors.textFaint}
            />
            <View style={s.slotRow}>
              {SLOTS.map((sl) => (
                <TouchableOpacity
                  key={sl.key}
                  onPress={() => setRSlot(sl.key)}
                  style={[
                    s.slotChip,
                    {
                      borderColor:
                        rSlot === sl.key ? colors.accent : colors.border,
                      backgroundColor:
                        rSlot === sl.key
                          ? colors.accentSoft
                          : colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: rSlot === sl.key ? colors.accent : colors.textDim,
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
              style={[s.input, s.multiline]}
              value={rIngredients}
              onChangeText={setRIngredients}
              placeholder="Zutaten – eine pro Zeile:&#10;200g Haferflocken&#10;300ml Milch"
              placeholderTextColor={colors.textFaint}
              multiline
            />
            <Button label="Speichern" onPress={createRecipe} />
            <Button
              label="Abbrechen"
              variant="ghost"
              onPress={() => setROpen(false)}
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
  title: { ...typography.display, color: colors.text },
  dim: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  seg: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 2,
  },
  segBtn: {
    flex: 1,
    paddingVertical: spacing(1.5),
    borderRadius: radius.full,
    alignItems: "center",
  },
  segBtnActive: { backgroundColor: colors.accent },
  segText: { color: colors.textDim, fontSize: 12, fontWeight: "700" },
  segTextActive: { color: "#fff" },
  ing: {
    color: colors.textDim,
    fontSize: 12,
    marginLeft: spacing(5),
    marginTop: 2,
  },
  newRow: { flexDirection: "row", gap: spacing(2) },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(3),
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
  shopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(2),
  },
  shopTitle: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "500" },
  slotRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  slotChip: {
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1.5),
  },
  multiline: { minHeight: 110, textAlignVertical: "top" },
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
