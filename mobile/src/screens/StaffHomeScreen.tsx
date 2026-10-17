import { useCallback, useEffect, useState } from "react";
import {
  View, Text, Pressable, ScrollView, ActivityIndicator, RefreshControl,
  Modal, TextInput, Alert, KeyboardAvoidingView, Platform,
} from "react-native";
import { api } from "../api/client";
import { getUser, StoredUser } from "../store/auth";

type Token = { appointmentId: number; tokenNumber: number; patientName: string; appointmentTime: string; liveStatus: string; delaySeconds: number; position: number; };
type StaffQueue = { doctorId: number; doctorName: string; clinicName: string; tokens: Token[]; stats: any; };
type Assignment = { doctorId: number; clinicId: number; doctorName: string | null; clinicName: string | null; };

function formatDelay(sec: number): string {
  if (sec <= 0) return "Now";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function StaffHomeScreen({ onLogout, onOpenAnnouncements }: { onLogout: () => void; onOpenAnnouncements: () => void; }) {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [queue, setQueue] = useState<StaffQueue | null>(null);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [walkInModal, setWalkInModal] = useState(false);
  const [walkInName, setWalkInName] = useState("");
  const [delayModal, setDelayModal] = useState(false);
  const [delayMins, setDelayMins] = useState("30");

  useEffect(() => {
    (async () => {
      setUser(await getUser());
      try {
        const { data } = await api.get("/api/staff/me/assignments");
        if (data.assignments?.length > 0) setDoctorId(data.assignments[0].doctorId);
        else setLoading(false);
      } catch { setLoading(false); }
    })();
  }, []);

  const load = useCallback(async () => {
    if (!doctorId) return;
    try {
      const [{ data: q }, { data: p }] = await Promise.all([
        api.get(`/api/staff/queue-v2?doctorId=${doctorId}`),
        api.get(`/api/staff/pause-status?doctorId=${doctorId}`),
      ]);
      setQueue(q);
      setPaused(p.paused);
    } catch (err) { console.log(err); } finally { setLoading(false); }
  }, [doctorId]);

  useEffect(() => { if (doctorId) load(); }, [doctorId, load]);
  useEffect(() => { const t = setInterval(() => { if (doctorId) load(); }, 5000); return () => clearInterval(t); }, [doctorId, load]);

  async function post(url: string, body?: any) {
    try { await api.post(url, body ?? {}); await load(); }
    catch (err: any) { Alert.alert("Action failed", err?.response?.data?.error || err.message); }
  }

  const serving = queue?.tokens.find((t) => t.liveStatus === "SERVING") ?? null;
  const next = queue?.tokens.find((t) => ["WAITING", "CHECKED_IN", "BOOKED"].includes(t.liveStatus)) ?? null;

  if (loading) return <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator /></View>;
  if (!doctorId) return <View style={{ flex: 1, padding: 24, justifyContent: "center" }}><Text>No assignment found.</Text><Pressable onPress={onLogout}><Text>Sign out</Text></Pressable></View>;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#F9FAFB" }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <View style={{ padding: 24, paddingTop: 50, backgroundColor: paused ? "#DC2626" : "#16A34A" }}>
        <Text style={{ color: "white", fontSize: 20, fontWeight: "700" }}>👋 {user?.name}</Text>
        <Text style={{ color: "white", marginTop: 4 }}>{queue?.doctorName} · {queue?.clinicName}</Text>
      </View>
      <View style={{ padding: 16 }}>
        <View style={{ backgroundColor: "white", padding: 20, borderRadius: 16, marginBottom: 16, alignItems: "center" }}>
          <Text style={{ fontSize: 12, color: "#6B7280" }}>Now Serving</Text>
          {serving ? <Text style={{ fontSize: 40, fontWeight: "700", color: "#16A34A" }}>#{serving.tokenNumber}</Text> : <Text style={{ color: "#9CA3AF" }}>None</Text>}
        </View>
        <Pressable onPress={() => post("/api/staff/broadcast", { doctorId, title: "Doctor has arrived", body: "Please be ready." })} style={{ backgroundColor: "#7C3AED", padding: 14, borderRadius: 12, alignItems: "center", marginBottom: 8 }}><Text style={{ color: "white", fontWeight: "700" }}>📢 Notify Arrival</Text></Pressable>
        <Pressable onPress={() => post(`/api/staff/queue/call-next?doctorId=${doctorId}`)} style={{ backgroundColor: "#16A34A", padding: 14, borderRadius: 12, alignItems: "center", marginBottom: 8 }}><Text style={{ color: "white", fontWeight: "700" }}>✅ Complete & Call Next</Text></Pressable>
        
        {queue?.tokens.map(t => (
          <View key={t.appointmentId} style={{ backgroundColor: "white", padding: 14, borderRadius: 10, marginBottom: 8 }}>
            <Text style={{ fontWeight: "700" }}>#{t.tokenNumber} {t.patientName}</Text>
            <Text style={{ color: "#6B7280", fontSize: 12 }}>{t.liveStatus}</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <Pressable onPress={() => post(`/api/staff/queue/complete?doctorId=${doctorId}`, { appointmentId: t.appointmentId })} style={{ flex: 1, backgroundColor: "#DCFCE7", padding: 8, alignItems: "center", borderRadius: 6 }}><Text style={{ color: "#166534" }}>Complete</Text></Pressable>
              <Pressable onPress={() => post(`/api/staff/queue/skip?doctorId=${doctorId}`, { appointmentId: t.appointmentId })} style={{ flex: 1, backgroundColor: "#FEE2E2", padding: 8, alignItems: "center", borderRadius: 6 }}><Text style={{ color: "#991B1B" }}>Skip</Text></Pressable>
            </View>
          </View>
        ))}
        <Pressable onPress={onLogout} style={{ marginTop: 20, alignItems: "center" }}><Text style={{ color: "red" }}>Sign out</Text></Pressable>
      </View>
    </ScrollView>
  );
}
