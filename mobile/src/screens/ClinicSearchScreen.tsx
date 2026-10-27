import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Picker } from "@react-native-picker/picker";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Input, EmptyState, Badge } from "../components/ui";
import { api } from "../api/client";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";

type Tab = "clinic" | "doctor";

export default function ClinicSearchScreen({
  onBack, onSelectClinic, onSelectDoctor, onViewClinic, onOpenMap,
}: {
  onBack: () => void; onSelectClinic: (id: number) => void; onSelectDoctor: (id: number) => void;
  onViewClinic: (id: number) => void; onOpenMap: () => void;
}) {
  const { C, T } = useTheme();
  const [tab, setTab] = useState<Tab>("clinic");
  const [q, setQ] = useState("");
  const [clinics, setClinics] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [selectedSpec, setSelectedSpec] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    (async () => {
      try { const { data } = await api.get("/api/search/specializations"); setSpecializations(data.data ?? []); } catch {}
    })();
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        if (tab === "clinic") {
          const { data } = await api.get(`/api/search/clinics?q=${encodeURIComponent(q)}`);
          setClinics(data.data || []);
        } else {
          const spec = selectedSpec ? `&specialization=${encodeURIComponent(selectedSpec)}` : "";
          const { data } = await api.get(`/api/search/doctors?q=${encodeURIComponent(q)}${spec}`);
          setDoctors(data.data || []);
        }
      } catch {} finally { setLoading(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [q, tab, selectedSpec]);

  return (
    <Screen>
      <Header title="Find clinic or doctor" onBack={onBack} />
      <View style={{ backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.border }}>
        <View style={{ flexDirection: "row", paddingHorizontal: S.lg }}>
          {(["clinic", "doctor"] as Tab[]).map((t) => (
            <Pressable key={t} onPress={() => setTab(t)} style={{
              flex: 1, paddingVertical: S.md, alignItems: "center",
              borderBottomWidth: 2, borderBottomColor: tab === t ? C.primary : "transparent",
            }}>
              <Text style={{ fontWeight: "600", color: tab === t ? C.primary : C.ink2, fontSize: 14 }}>
                By {t}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} keyboardShouldPersistTaps="handled">
        <View style={{ marginBottom: S.md }}>
          <Pressable onPress={onOpenMap} style={{
            flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8,
            backgroundColor: C.primaryBg, padding: 12, borderRadius: R.md,
          }}>
            <Ionicons name="map-outline" size={18} color={C.primary} />
            <Text style={{ color: C.primary, fontWeight: "600" }}>Show on map</Text>
          </Pressable>
        </View>

        <Input
          value={q}
          onChangeText={setQ}
          placeholder={tab === "clinic" ? "Search clinic or area…" : "Search doctor name…"}
        />

        {tab === "doctor" && specializations.length > 0 && (
          <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: R.md, overflow: "hidden", marginBottom: S.lg }}>
            <Picker 
              selectedValue={selectedSpec} 
              onValueChange={(v) => setSelectedSpec(String(v))}
              style={{ color: C.ink, backgroundColor: C.surface }}
              dropdownIconColor={C.ink}
            >
              <Picker.Item label="All specialties" value="" color={C.ink} />
              {specializations.map((s) => <Picker.Item key={s} label={s} value={s} color={C.ink} />)}
            </Picker>
          </View>
        )}

        {loading && <ActivityIndicator color={C.primary} style={{ marginTop: S.lg }} />}

        {!loading && tab === "clinic" && clinics.length === 0 && (
          <EmptyState icon="business-outline" title="No clinics found" description="Try a different name or area." />
        )}
        {!loading && tab === "clinic" && clinics.map((c) => (
          <Pressable key={c.id} onPress={() => onSelectClinic(c.id)} style={{ marginBottom: S.sm }}>
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: S.sm }}>
                <Text style={[T.bodyStrong, { flex: 1 }]}>{c.name}</Text>
                {c.waitingCount > 0 && <Badge label={`${c.waitingCount} waiting`} variant="warning" dot />}
              </View>
              <Text style={[T.caption, { marginTop: 4 }]}>{c.address}</Text>
              <Pressable onPress={() => onViewClinic(c.id)} style={{ marginTop: S.sm }}>
                <Text style={[T.captionStrong, { color: C.primary }]}>View details</Text>
              </Pressable>
            </Card>
          </Pressable>
        ))}

        {!loading && tab === "doctor" && doctors.length === 0 && (
          <EmptyState icon="medkit-outline" title="No doctors found" description="Try a different name or specialty." />
        )}
        {!loading && tab === "doctor" && doctors.map((d) => (
          <Pressable key={d.id} onPress={() => onSelectDoctor(d.id)} style={{ marginBottom: S.sm }}>
            <Card>
              <Text style={T.bodyStrong}>{d.name}</Text>
              <Text style={[T.captionStrong, { color: C.primary, marginTop: 2 }]}>{d.specialization || "General"}</Text>
              <Text style={[T.caption, { marginTop: 4 }]}>{d.clinicName}</Text>
            </Card>
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}
