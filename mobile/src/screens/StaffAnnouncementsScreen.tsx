import { useCallback, useEffect, useState } from "react";
import {
  View, Text, TextInput, Pressable, ScrollView, ActivityIndicator,
  Alert, RefreshControl,
} from "react-native";
import { api } from "../api/client";
import {
  listAnnouncements, createAnnouncement, deleteAnnouncement, listClinics,
  Announcement,
} from "../api/announcements";

const SEVERITIES: ("INFO" | "WARNING" | "CRITICAL")[] = ["INFO", "WARNING", "CRITICAL"];

const DURATIONS = [
  { label: "15m", minutes: 15 },
  { label: "1h", minutes: 60 },
  { label: "2h", minutes: 120 },
  { label: "All day", minutes: 720 },
];

function severityStyle(s: string) {
  switch (s) {
    case "CRITICAL": return { bg: "#FEE2E2", fg: "#991B1B", dot: "🔴" };
    case "WARNING":  return { bg: "#FEF3C7", fg: "#92400E", dot: "🟡" };
    default:         return { bg: "#DBEAFE", fg: "#1E40AF", dot: "🔵" };
  }
}

export default function StaffAnnouncementsScreen({
  onBack,
}: {
  onBack: () => void;
}) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [clinics, setClinics] = useState<{ id: number; name: string }[]>([]);
  const [selectedClinic, setSelectedClinic] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [severity, setSeverity] = useState<"INFO" | "WARNING" | "CRITICAL">("INFO");
  const [duration, setDuration] = useState(60);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [ann, clin] = await Promise.all([
        listAnnouncements(),
        listClinics(),
      ]);
      setAnnouncements(ann);
      setClinics(clin);
      if (!selectedClinic && clin.length > 0) setSelectedClinic(clin[0].id);
    } catch (err: any) {
      console.log("load err", err?.response?.data || err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedClinic]);

  useEffect(() => { load(); }, [load]);

  // Auto-refresh every 10s
  useEffect(() => {
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function post() {
    if (!message.trim() || !selectedClinic) {
      Alert.alert("Missing info", "Please pick a clinic and type a message.");
      return;
    }
    setPosting(true);
    try {
      await createAnnouncement({
        clinicId: selectedClinic,
        message: message.trim(),
        severity,
        activeMinutes: duration,
      });
      setMessage("");
      await load();
    } catch (err: any) {
      Alert.alert("Failed", err?.response?.data?.error || err.message);
    } finally {
      setPosting(false);
    }
  }

  async function remove(id: number) {
    Alert.alert("Delete this announcement?", "It disappears from all patient phones.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteAnnouncement(id);
            await load();
          } catch (err: any) {
            Alert.alert("Failed", err?.response?.data?.error || err.message);
          }
        },
      },
    ]);
  }

  if (loading) {
    return <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}><ActivityIndicator /></View>;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#F9FAFB" }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ padding: 16, paddingTop: 50, backgroundColor: "#2563EB" }}>
        <Pressable onPress={onBack}>
          <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
        </Pressable>
        <Text style={{ color: "white", fontSize: 22, fontWeight: "700", marginTop: 8 }}>
          📢 Announcements
        </Text>
        <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
          Message every patient in a clinic
        </Text>
      </View>

      <View style={{ padding: 16 }}>
        {/* Compose card */}
        <View style={{ backgroundColor: "white", padding: 16, borderRadius: 12, marginBottom: 20 }}>
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase", marginBottom: 6 }}>
            Clinic
          </Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
            {clinics.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setSelectedClinic(c.id)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 20,
                  backgroundColor: c.id === selectedClinic ? "#2563EB" : "#F3F4F6",
                  marginRight: 8,
                }}
              >
                <Text style={{
                  color: c.id === selectedClinic ? "white" : "#374151",
                  fontSize: 12,
                  fontWeight: "600",
                }}>
                  {c.name.length > 24 ? c.name.slice(0, 24) + "…" : c.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase", marginBottom: 6 }}>
            Message
          </Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder="e.g. Dr. Rahman will be 30 min late today"
            placeholderTextColor="#9CA3AF"
            multiline
            maxLength={280}
            style={{
              backgroundColor: "#F9FAFB",
              padding: 12,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: "#E5E7EB",
              minHeight: 70,
              textAlignVertical: "top",
              marginBottom: 16,
            }}
          />

          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase", marginBottom: 6 }}>
            Severity
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
            {SEVERITIES.map((s) => {
              const st = severityStyle(s);
              const selected = severity === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => setSeverity(s)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 8,
                    alignItems: "center",
                    backgroundColor: selected ? st.bg : "#F3F4F6",
                    borderWidth: selected ? 2 : 0,
                    borderColor: selected ? st.fg : "transparent",
                  }}
                >
                  <Text style={{
                    color: selected ? st.fg : "#6B7280",
                    fontWeight: "700",
                    fontSize: 12,
                  }}>
                    {st.dot} {s}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase", marginBottom: 6 }}>
            Active for
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
            {DURATIONS.map((d) => (
              <Pressable
                key={d.minutes}
                onPress={() => setDuration(d.minutes)}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 8,
                  alignItems: "center",
                  backgroundColor: duration === d.minutes ? "#DBEAFE" : "#F3F4F6",
                  borderWidth: duration === d.minutes ? 2 : 0,
                  borderColor: duration === d.minutes ? "#2563EB" : "transparent",
                }}
              >
                <Text style={{
                  color: duration === d.minutes ? "#1E40AF" : "#6B7280",
                  fontWeight: "600",
                  fontSize: 12,
                }}>
                  {d.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={post}
            disabled={posting || !message.trim()}
            style={{
              backgroundColor: posting || !message.trim() ? "#93C5FD" : "#2563EB",
              padding: 14,
              borderRadius: 10,
              alignItems: "center",
            }}
          >
            {posting ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={{ color: "white", fontWeight: "700" }}>
                📢 Broadcast to Patients
              </Text>
            )}
          </Pressable>
        </View>

        {/* Active list */}
        <Text style={{ fontSize: 16, fontWeight: "700", marginBottom: 8 }}>
          Active ({announcements.length})
        </Text>

        {announcements.length === 0 && (
          <Text style={{ color: "#6B7280", marginBottom: 16 }}>
            No active announcements.
          </Text>
        )}

        {announcements.map((a) => {
          const st = severityStyle(a.severity);
          return (
            <View
              key={a.id}
              style={{
                backgroundColor: "white",
                padding: 14,
                borderRadius: 10,
                marginBottom: 10,
                borderLeftWidth: 4,
                borderLeftColor: st.fg,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <View style={{ backgroundColor: st.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                  <Text style={{ color: st.fg, fontSize: 11, fontWeight: "700" }}>
                    {st.dot} {a.severity}
                  </Text>
                </View>
                <Pressable onPress={() => remove(a.id)}>
                  <Text style={{ color: "#DC2626", fontSize: 12, fontWeight: "600" }}>
                    Delete
                  </Text>
                </Pressable>
              </View>

              <Text style={{ fontSize: 14, color: "#111827", marginBottom: 6 }}>
                {a.message}
              </Text>
              <Text style={{ fontSize: 11, color: "#9CA3AF" }}>
                {a.clinicName} · {a.authorName}
              </Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}
