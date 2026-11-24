import { useCallback, useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, Alert, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button, Badge, Section, ThemeToggle } from "../components/ui";
import { listAnnouncements, createAnnouncement, deleteAnnouncement, listClinics, Announcement } from "../api/announcements";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";

const SEVERITIES = ["INFO", "WARNING", "CRITICAL"] as const;
const DURATIONS = [
  { label: "15m", minutes: 15 }, { label: "1h", minutes: 60 },
  { label: "2h", minutes: 120 }, { label: "All day", minutes: 720 },
];

function sevMeta(s: string) {
  if (s === "CRITICAL") return { label: "Critical", variant: "danger" as const, tint: "dangerTint" as const, border: "danger" as const };
  if (s === "WARNING")  return { label: "Warning",  variant: "warning" as const, tint: "warningTint" as const, border: "warning" as const };
  return { label: "Info", variant: "primary" as const, tint: "primaryTint" as const, border: "primary" as const };
}

export default function StaffAnnouncementsScreen({ onBack }: { onBack: () => void }) {
  const { C, T } = useTheme();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [clinics, setClinics] = useState<{ id: number; name: string }[]>([]);
  const [selectedClinic, setSelectedClinic] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [severity, setSeverity] = useState<"INFO" | "WARNING" | "CRITICAL">("INFO");
  const [duration, setDuration] = useState(60);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    try {
      const [ann, clin] = await Promise.all([listAnnouncements(), listClinics()]);
      setAnnouncements(ann); setClinics(clin);
      if (!selectedClinic && clin.length) setSelectedClinic(clin[0].id);
    } catch {} finally { setLoading(false); }
  }, [selectedClinic]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  async function refresh() { setRefreshing(true); await load(); setRefreshing(false); }

  async function post() {
    if (!message.trim() || !selectedClinic) 
      return Alert.alert("Missing info", "Pick a clinic and type a message.");
      
    setPosting(true);
    try { 
      await createAnnouncement({ 
        clinicId: Number(selectedClinic), // Force number
        message: message.trim(), 
        severity, 
        activeMinutes: Number(duration) // Force number
      }); 
      setMessage(""); 
      await load(); 
    }
    catch (err: any) { 
      Alert.alert("Failed", err?.response?.data?.error || err.message); 
    }
    finally { 
      setPosting(false); 
    }
  }

  function remove(id: number) {
    Alert.alert("Delete announcement?", "It disappears from all patient phones.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        try { await deleteAnnouncement(id); await load(); }
        catch (err: any) { Alert.alert("Failed", err?.response?.data?.error || err.message); }
      } },
    ]);
  }

  if (loading) return <Screen><Header title="Announcements" onBack={onBack} /><ActivityIndicator color={C.primary} style={{ marginTop: S.xxxl }} /></Screen>;

  return (
    <Screen>
      <Header title="Announcements" subtitle="Message every patient in a clinic" onBack={onBack} right={<ThemeToggle />} />
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} />}>

        <Card style={{ marginBottom: S.xl }}>
          <Section title="Clinic" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: S.lg }}>
            {clinics.map((c) => {
              const active = c.id === selectedClinic;
              return (
                <Pressable key={c.id} onPress={() => setSelectedClinic(c.id)} style={{
                  paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, marginRight: S.sm,
                  backgroundColor: active ? C.primary : C.surfaceMuted,
                }}>
                  <Text style={{ color: active ? C.white : C.ink, fontSize: 12, fontWeight: "600" }}>
                    {c.name.length > 22 ? c.name.slice(0, 22) + "…" : c.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Section title="Message" />
          <TextInput
            value={message} onChangeText={setMessage}
            placeholder="e.g. Dr. Rahman will be 30 min late today"
            placeholderTextColor={C.ink3} multiline maxLength={280}
            style={{ backgroundColor: C.surfaceMuted, padding: S.md, borderRadius: R.md, minHeight: 80, textAlignVertical: "top", color: C.ink, fontSize: 15, marginBottom: S.lg }}
          />

          <Section title="Severity" />
          <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.lg }}>
            {SEVERITIES.map((s) => {
              const active = severity === s;
              return (
                <Pressable key={s} onPress={() => setSeverity(s)} style={{
                  flex: 1, paddingVertical: 10, borderRadius: R.md, alignItems: "center",
                  backgroundColor: active ? C.primaryTint : C.surfaceMuted,
                  borderWidth: 1, borderColor: active ? C.primary : C.border,
                }}>
                  <Text style={{ color: active ? C.primaryText : C.ink2, fontWeight: "700", fontSize: 12 }}>{s}</Text>
                </Pressable>
              );
            })}
          </View>

          <Section title="Active for" />
          <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.lg }}>
            {DURATIONS.map((d) => {
              const active = duration === d.minutes;
              return (
                <Pressable key={d.minutes} onPress={() => setDuration(d.minutes)} style={{
                  flex: 1, paddingVertical: 10, borderRadius: R.md, alignItems: "center",
                  backgroundColor: active ? C.primaryTint : C.surfaceMuted,
                  borderWidth: 1, borderColor: active ? C.primary : C.border,
                }}>
                  <Text style={{ color: active ? C.primaryText : C.ink2, fontWeight: "600", fontSize: 12 }}>{d.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <Button title="Broadcast to patients" icon="megaphone-outline" onPress={post} loading={posting} disabled={!message.trim()} />
        </Card>

        <Section title={`Active · ${announcements.length}`} />
        {announcements.length === 0 ? (
          <Text style={[T.caption, { textAlign: "center", marginTop: S.lg }]}>No active announcements.</Text>
        ) : announcements.map((a) => {
          const st = sevMeta(a.severity);
          return (
            <View
              key={a.id}
              style={{
                backgroundColor: C[st.tint],
                borderColor: C[st.border],
                borderWidth: 1,
                borderRadius: R.lg,
                padding: S.lg,
                marginBottom: S.sm,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: S.sm }}>
                <Badge label={st.label} variant={st.variant} dot />
                <Pressable onPress={() => remove(a.id)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={16} color={C[st.border]} />
                </Pressable>
              </View>
              <Text style={[T.body, { color: C.ink }]}>{a.message}</Text>
              <Text style={[T.caption, { fontSize: 11, marginTop: 6, color: C.ink2 }]}>
                {a.clinicName} · {a.authorName}
              </Text>
            </View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
