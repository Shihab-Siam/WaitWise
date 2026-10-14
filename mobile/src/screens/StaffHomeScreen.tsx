import { useCallback, useEffect, useState } from "react";
import {
  View, Text, Pressable, ScrollView, ActivityIndicator, RefreshControl,
  Modal, TextInput, Alert, KeyboardAvoidingView, Platform,
} from "react-native";
import { api } from "../api/client";
import { getUser, StoredUser } from "../store/auth";

type Token = {
  appointmentId: number;
  tokenNumber: number;
  patientName: string;
  appointmentTime: string;
  liveStatus: string;
  delaySeconds: number;
  position: number;
};

type StaffQueue = {
  doctorId: number;
  doctorName: string;
  clinicName: string;
  visitStartMinute: number;
  visitEndMinute: number;
  tokens: Token[];
  stats: { total: number; completed: number; serving: number | null; waiting: number; booked: number };
};

type Assignment = {
  doctorId: number;
  clinicId: number;
  doctorName: string | null;
  clinicName: string | null;
};

function formatDelay(sec: number): string {
  if (sec <= 0) return "Now";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function StaffHomeScreen({
  onLogout,
  onOpenAnnouncements,
}: {
  onLogout: () => void;
  onOpenAnnouncements: () => void;
}) {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [queue, setQueue] = useState<StaffQueue | null>(null);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [walkInModal, setWalkInModal] = useState(false);
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [delayModal, setDelayModal] = useState(false);
  const [delayMins, setDelayMins] = useState("30");

  useEffect(() => {
    (async () => {
      setUser(await getUser());
      try {
        const { data } = await api.get("/api/staff/me/assignments");
        const list: Assignment[] = data.assignments ?? [];
        setAssignments(list);
        if (list.length > 0) setDoctorId(list[0].doctorId);
        else setLoading(false);
      } catch (err: any) {
        console.log("[staff] assignments error", err?.response?.data || err.message);
        setLoading(false);
      }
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
    } catch (err: any) {
      console.log("[staff] queue load error", err?.response?.status, err?.response?.data);
    } finally {
      setLoading(false);
    }
  }, [doctorId]);

  useEffect(() => { if (doctorId) load(); }, [doctorId, load]);
  useEffect(() => {
    if (!doctorId) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [doctorId, load]);

  async function post(url: string, body?: any) {
    try {
      await api.post(url, body ?? {});
      await load();
    } catch (err: any) {
      console.log("action error", err?.response?.status, err?.response?.data);
      Alert.alert("Action failed", err?.response?.data?.error || err.message);
    }
  }

  async function callNext() {
    if (!doctorId) return;
    await post(`/api/staff/queue/call-next?doctorId=${doctorId}`);
  }

  async function completeOnly(appointmentId: number) {
    if (!doctorId) return;
    await post(`/api/staff/queue/complete?doctorId=${doctorId}`, { appointmentId });
  }

  async function skipToken(appointmentId: number) {
    if (!doctorId) return;
    await post(`/api/staff/queue/skip?doctorId=${doctorId}`, { appointmentId });
  }

  async function reissueToken(appointmentId: number) {
    if (!doctorId) return;
    await post("/api/staff/reissue-token", { doctorId, appointmentId });
  }

  async function callSpecific(tokenNumber: number) {
    if (!doctorId) return;
    await post("/api/staff/call-specific", { doctorId, tokenNumber });
  }

  async function broadcastArrival() {
    if (!doctorId) return;
    await post("/api/staff/broadcast", {
      doctorId,
      title: "Doctor has arrived",
      body: "The doctor is in. Please be ready for your turn.",
    });
  }

  async function submitWalkIn() {
    if (!walkInName.trim() || !doctorId) return;
    await post("/api/staff/walk-in", {
      doctorId,
      patientName: walkInName.trim(),
      patientPhone: walkInPhone.trim() || undefined,
    });
    setWalkInModal(false);
    setWalkInName("");
    setWalkInPhone("");
  }

async function submitDelay() {
  const mins = Number(delayMins);
  if (!mins || !doctorId) return;
  if (!queue?.tokens?.length) {
    Alert.alert("No queue", "There is no appointment to attach the delay to.");
    return;
  }

  // Prefer the currently serving token; fall back to the first active one
  const serving = queue.tokens.find((t) => t.liveStatus === "SERVING");
  const waiting = queue.tokens.find((t) =>
    ["WAITING", "BOOKED", "CHECKED_IN"].includes(t.liveStatus)
  );
  const target = serving ?? waiting ?? queue.tokens[0];

  await post("/api/staff/report-delay", {
    appointmentId: target.appointmentId,
    delayMinutes: mins,
    reason: "Doctor running late",
  });
  setDelayModal(false);
}

  if (loading) return <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator /></View>;

  if (!doctorId) {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24 }}>
        <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 8 }}>No assignment yet</Text>
        <Text style={{ color: "#6B7280", marginBottom: 24 }}>
          This staff account is not assigned to any doctor.
        </Text>
        <Pressable onPress={onLogout} style={{ padding: 14, borderRadius: 8, backgroundColor: "#DC2626", alignItems: "center" }}>
          <Text style={{ color: "white", fontWeight: "700" }}>Sign out</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: "#F9FAFB" }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
      >
        <View style={{ padding: 24, paddingTop: 50, backgroundColor: paused ? "#DC2626" : "#16A34A" }}>
          <Text style={{ color: "white", fontSize: 20, fontWeight: "700" }}>👋 {user?.name}</Text>
          <Text style={{ color: "white", marginTop: 4 }}>{queue?.doctorName} · {queue?.clinicName}</Text>
          {paused && <Text style={{ color: "white", fontWeight: "700", marginTop: 8 }}>⏸ PAUSED</Text>}
        </View>

        <View style={{ padding: 16 }}>
          <View style={{ backgroundColor: "white", padding: 20, borderRadius: 16, marginBottom: 16, alignItems: "center" }}>
            <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>Now Serving</Text>
            {serving ? (
              <>
                <Text style={{ fontSize: 56, fontWeight: "700", color: "#16A34A" }}>#{serving.tokenNumber}</Text>
                <Text style={{ color: "#374151", fontWeight: "600" }}>{serving.patientName}</Text>
              </>
            ) : (
              <Text style={{ fontSize: 18, color: "#9CA3AF", marginVertical: 16 }}>No one being served</Text>
            )}
            {next && (
              <Text style={{ color: "#6B7280", fontSize: 12, marginTop: 8 }}>
                Next: #{next.tokenNumber} {next.patientName}
              </Text>
            )}
          </View>

          <Text style={{ fontWeight: "700", marginBottom: 8, color: "#374151" }}>ACTIONS</Text>

          <Pressable
            onPress={broadcastArrival}
            style={{ backgroundColor: "#7C3AED", padding: 14, borderRadius: 12, alignItems: "center", marginBottom: 8 }}
          >
            <Text style={{ color: "white", fontWeight: "700" }}>📢 Notify: Doctor Has Arrived</Text>
          </Pressable>

          <Pressable
            onPress={callNext}
            style={{ backgroundColor: "#16A34A", padding: 16, borderRadius: 12, alignItems: "center", marginBottom: 8 }}
          >
            <Text style={{ color: "white", fontWeight: "700", fontSize: 16 }}>✅ Complete & Call Next</Text>
          </Pressable>

          <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
            <Pressable
              onPress={() => post(paused ? "/api/staff/resume" : "/api/staff/pause", { doctorId })}
              style={{ flex: 1, backgroundColor: paused ? "#16A34A" : "#F59E0B", padding: 14, borderRadius: 12, alignItems: "center" }}
            >
              <Text style={{ color: "white", fontWeight: "700" }}>{paused ? "▶ Resume" : "⏸ Pause"}</Text>
            </Pressable>
            <Pressable
              onPress={() => setDelayModal(true)}
              style={{ flex: 1, backgroundColor: "#F59E0B", padding: 14, borderRadius: 12, alignItems: "center" }}
            >
              <Text style={{ color: "white", fontWeight: "700" }}>🕒 Report Late</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => setWalkInModal(true)}
            style={{ backgroundColor: "#2563EB", padding: 14, borderRadius: 12, alignItems: "center", marginBottom: 8 }}
          >
            <Text style={{ color: "white", fontWeight: "700" }}>+ Add Walk-in Patient</Text>
          </Pressable>

          <Pressable
            onPress={onOpenAnnouncements}
            style={{ backgroundColor: "#7C3AED", padding: 14, borderRadius: 12, alignItems: "center", marginBottom: 20 }}
          >
            <Text style={{ color: "white", fontWeight: "700" }}>📢 Manage Announcements</Text>
          </Pressable>

          {queue && (
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
              <View style={{ flex: 1, backgroundColor: "white", padding: 12, borderRadius: 10, alignItems: "center" }}>
                <Text style={{ fontSize: 20, fontWeight: "700", color: "#2563EB" }}>{queue.stats.total}</Text>
                <Text style={{ fontSize: 11, color: "#6B7280" }}>Total</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: "white", padding: 12, borderRadius: 10, alignItems: "center" }}>
                <Text style={{ fontSize: 20, fontWeight: "700", color: "#16A34A" }}>{queue.stats.completed}</Text>
                <Text style={{ fontSize: 11, color: "#6B7280" }}>Done</Text>
              </View>
            </View>
          )}

          <Text style={{ fontWeight: "700", marginBottom: 8 }}>
            Today's Queue ({queue?.tokens.length ?? 0})
          </Text>

          {queue?.tokens.map((t) => {
            const isServing = t.liveStatus === "SERVING";
            const isDone = t.liveStatus === "COMPLETED";
            const isNoShow = t.liveStatus === "NO_SHOW";

            return (
              <View
                key={t.appointmentId}
                style={{
                  backgroundColor: isServing ? "#DBEAFE" : "white",
                  padding: 14,
                  borderRadius: 10,
                  marginBottom: 8,
                  borderWidth: isServing ? 2 : 0,
                  borderColor: isServing ? "#2563EB" : "transparent",
                  opacity: isDone ? 0.5 : 1,
                }}
              >
                <Pressable onPress={() => callSpecific(t.tokenNumber)}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 18, fontWeight: "700", color: "#2563EB" }}>#{t.tokenNumber}</Text>
                      <Text style={{ color: "#374151", fontWeight: "600", fontSize: 13 }}>{t.patientName}</Text>
                      <Text style={{ color: "#9CA3AF", fontSize: 11, marginTop: 2 }}>
                        {formatDelay(t.delaySeconds)} wait
                      </Text>
                    </View>
                    <View style={{
                      backgroundColor: isServing ? "#2563EB" : isDone ? "#D1D5DB" : isNoShow ? "#FCA5A5" : "#FEF3C7",
                      paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6,
                    }}>
                      <Text style={{
                        color: isServing ? "white" : isDone ? "#374151" : isNoShow ? "white" : "#92400E",
                        fontSize: 11, fontWeight: "600",
                      }}>{t.liveStatus}</Text>
                    </View>
                  </View>
                </Pressable>

                {!isDone && !isNoShow && (
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                    <Pressable
                      onPress={() => completeOnly(t.appointmentId)}
                      style={{ flex: 1, backgroundColor: "#F0FDF4", borderWidth: 1, borderColor: "#86EFAC", padding: 8, borderRadius: 8, alignItems: "center" }}
                    >
                      <Text style={{ color: "#166534", fontWeight: "600", fontSize: 12 }}>✅ Complete</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => skipToken(t.appointmentId)}
                      style={{ flex: 1, backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FCA5A5", padding: 8, borderRadius: 8, alignItems: "center" }}
                    >
                      <Text style={{ color: "#DC2626", fontWeight: "600", fontSize: 12 }}>❌ Skip / No-Show</Text>
                    </Pressable>
                  </View>
                )}

                {isNoShow && (
                  <Pressable
                    onPress={() => reissueToken(t.appointmentId)}
                    style={{ marginTop: 10, backgroundColor: "#F59E0B", padding: 8, borderRadius: 8, alignItems: "center" }}
                  >
                    <Text style={{ color: "white", fontWeight: "700", fontSize: 12 }}>
                      🔄 Reissue Token (patient arrived)
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })}

          <Pressable onPress={onLogout} style={{ marginTop: 24, paddingVertical: 16, paddingBottom: 40, alignItems: "center" }}>
            <Text style={{ color: "#DC2626", fontWeight: "600" }}>Sign out</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal visible={walkInModal} transparent animationType="slide">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" }}>
          <View style={{ backgroundColor: "white", padding: 24, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
            <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 16 }}>Add Walk-in Patient</Text>
            <Text style={{ color: "#6B7280", marginBottom: 4 }}>Name</Text>
            <TextInput value={walkInName} onChangeText={setWalkInName} placeholder="Patient name" style={{ borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 12, marginBottom: 12 }} />
            <Text style={{ color: "#6B7280", marginBottom: 4 }}>Phone (optional)</Text>
            <TextInput value={walkInPhone} onChangeText={setWalkInPhone} placeholder="+880..." keyboardType="phone-pad" style={{ borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 12, marginBottom: 20 }} />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable onPress={() => setWalkInModal(false)} style={{ flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", alignItems: "center" }}>
                <Text>Cancel</Text>
              </Pressable>
              <Pressable onPress={submitWalkIn} style={{ flex: 1, padding: 14, borderRadius: 10, backgroundColor: "#2563EB", alignItems: "center" }}>
                <Text style={{ color: "white", fontWeight: "700" }}>Add to Queue</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={delayModal} transparent animationType="slide">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" }}>
          <View style={{ backgroundColor: "white", padding: 24, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
            <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 16 }}>Report Doctor Late</Text>
            <Text style={{ color: "#6B7280", marginBottom: 4 }}>Delay (minutes)</Text>
            <TextInput value={delayMins} onChangeText={setDelayMins} keyboardType="numeric" style={{ borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 12, marginBottom: 20 }} />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable onPress={() => setDelayModal(false)} style={{ flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", alignItems: "center" }}>
                <Text>Cancel</Text>
              </Pressable>
              <Pressable onPress={submitDelay} style={{ flex: 1, padding: 14, borderRadius: 10, backgroundColor: "#F59E0B", alignItems: "center" }}>
                <Text style={{ color: "white", fontWeight: "700" }}>Report</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
