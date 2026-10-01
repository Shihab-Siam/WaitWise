import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, RefreshControl } from "react-native";
import { MotiView } from "moti";
import { api } from "../api/client";
import { getUser, StoredUser } from "../store/auth";

type Token = {
  appointmentId: number;
  tokenNumber: number;
  patientName: string;
  patientPhone: string | null;
  appointmentTime: string;
  status: string;
  liveStatus: string;
  delaySeconds: number;
  position: number;
};

type StaffQueue = {
  doctorId: number;
  doctorName: string;
  specialization: string | null;
  roomNumber: string | null;
  clinicName: string;
  visitStartMinute: number;
  visitEndMinute: number;
  date: string;
  tokens: Token[];
  stats: {
    total: number;
    completed: number;
    serving: number | null;
    waiting: number;
    booked: number;
  };
};

type DoctorOption = {
  id: number;
  name: string;
  specialization: string | null;
};

function formatDelay(seconds: number): string {
  if (seconds <= 0) return "Now";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function timeString(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

export default function StaffHomeScreen({ onLogout }: { onLogout: () => void }) {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [doctors, setDoctors] = useState<DoctorOption[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<number | null>(null);
  const [queue, setQueue] = useState<StaffQueue | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Load doctor list once
  useEffect(() => {
    (async () => {
      setUser(await getUser());
      try {
        const { data } = await api.get("/api/search/doctors?q=");
        const list = data.data || [];
        setDoctors(list);
        if (list.length > 0) setSelectedDoctorId(list[0].id);
      } catch (err: any) {
        console.log("doctors load error:", err?.response?.data || err.message);
      }
    })();
  }, []);

  const load = useCallback(async () => {
    if (!selectedDoctorId) return;
    try {
      const { data } = await api.get(
        `/api/staff/queue-v2?doctorId=${selectedDoctorId}`
      );
      setQueue(data);
    } catch (err: any) {
      console.log("queue-v2 error:", err?.response?.data || err.message);
      setQueue(null);
    } finally {
      setLoading(false);
    }
  }, [selectedDoctorId]);

  useEffect(() => {
    if (selectedDoctorId) {
      setLoading(true);
      load();
    }
  }, [selectedDoctorId, load]);

  useEffect(() => {
    if (!selectedDoctorId) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [selectedDoctorId, load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (loading && !queue) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  const servingToken = queue?.tokens.find((t) => t.liveStatus === "SERVING");

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#F9FAFB" }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ padding: 24, paddingTop: 50, backgroundColor: "#16A34A" }}>
        <Text style={{ color: "white", fontSize: 20, fontWeight: "700" }}>
          👋 Hi, {user?.name}
        </Text>
        <Text style={{ color: "#DCFCE7", marginTop: 4 }}>Staff Dashboard</Text>
        {queue && (
          <>
            <Text style={{ color: "#DCFCE7", fontSize: 12, marginTop: 2 }}>
              {queue.doctorName} · {queue.clinicName}
            </Text>
            <Text style={{ color: "#DCFCE7", fontSize: 12, marginTop: 2 }}>
              {timeString(queue.visitStartMinute)} – {timeString(queue.visitEndMinute)}
            </Text>
          </>
        )}
      </View>

      {/* Doctor selector */}
      {doctors.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ maxHeight: 50, backgroundColor: "white", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}
        >
          {doctors.map((d) => (
            <Pressable
              key={d.id}
              onPress={() => setSelectedDoctorId(d.id)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 20,
                backgroundColor: d.id === selectedDoctorId ? "#16A34A" : "#F3F4F6",
              }}
            >
              <Text
                style={{
                  color: d.id === selectedDoctorId ? "white" : "#374151",
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {d.name.length > 20 ? d.name.slice(0, 20) + "…" : d.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View style={{ padding: 16 }}>
        <MotiView
          from={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "timing", duration: 300 }}
          style={{
            backgroundColor: "white",
            padding: 20,
            borderRadius: 16,
            marginBottom: 16,
            alignItems: "center",
          }}
        >
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>
            Now Serving
          </Text>

          {servingToken ? (
            <>
              <Text style={{ fontSize: 56, fontWeight: "700", color: "#16A34A", marginVertical: 8 }}>
                #{servingToken.tokenNumber}
              </Text>
              <Text style={{ color: "#374151", fontWeight: "600", marginBottom: 4 }}>
                {servingToken.patientName}
              </Text>
              <Text style={{ color: "#6B7280", fontSize: 12 }}>
                Position {servingToken.position} of {queue?.stats.total}
              </Text>
            </>
          ) : (
            <Text style={{ fontSize: 18, color: "#9CA3AF", marginVertical: 16 }}>
              No one being served
            </Text>
          )}
        </MotiView>

        {queue && (
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
            <View style={{ flex: 1, backgroundColor: "white", padding: 12, borderRadius: 10, alignItems: "center" }}>
              <Text style={{ fontSize: 20, fontWeight: "700", color: "#2563EB" }}>
                {queue.stats.total}
              </Text>
              <Text style={{ fontSize: 11, color: "#6B7280" }}>Total</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: "white", padding: 12, borderRadius: 10, alignItems: "center" }}>
              <Text style={{ fontSize: 20, fontWeight: "700", color: "#16A34A" }}>
                {queue.stats.completed}
              </Text>
              <Text style={{ fontSize: 11, color: "#6B7280" }}>Done</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: "white", padding: 12, borderRadius: 10, alignItems: "center" }}>
              <Text style={{ fontSize: 20, fontWeight: "700", color: "#F59E0B" }}>
                {queue.stats.booked + queue.stats.waiting}
              </Text>
              <Text style={{ fontSize: 11, color: "#6B7280" }}>Pending</Text>
            </View>
          </View>
        )}

        <Text style={{ fontSize: 16, fontWeight: "700", marginBottom: 8 }}>
          Today's Queue
        </Text>

        {queue?.tokens.length === 0 && (
          <Text style={{ color: "#6B7280", marginBottom: 12 }}>
            No appointments for this doctor today.
          </Text>
        )}

        {queue?.tokens.map((t) => {
          const st =
            t.liveStatus === "SERVING"
              ? { bg: "#DBEAFE", fg: "#1E40AF" }
              : t.liveStatus === "COMPLETED"
              ? { bg: "#F0FDF4", fg: "#166534" }
              : t.liveStatus === "WAITING" || t.liveStatus === "CHECKED_IN"
              ? { bg: "#FEF3C7", fg: "#92400E" }
              : { bg: "#F3F4F6", fg: "#6B7280" };

          return (
            <View
              key={t.appointmentId}
              style={{
                backgroundColor: "white",
                padding: 14,
                borderRadius: 10,
                marginBottom: 8,
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontSize: 20, fontWeight: "700", color: "#2563EB" }}>
                    #{t.tokenNumber}
                  </Text>
                  <Text style={{ color: "#374151", fontWeight: "600", fontSize: 14 }}>
                    {t.patientName}
                  </Text>
                </View>
                <Text style={{ color: "#9CA3AF", fontSize: 11, marginTop: 2 }}>
                  {new Date(t.appointmentTime).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                  {" · "}
                  {formatDelay(t.delaySeconds)} wait
                </Text>
              </View>
              <View style={{ backgroundColor: st.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 }}>
                <Text style={{ color: st.fg, fontSize: 11, fontWeight: "600" }}>{t.liveStatus}</Text>
              </View>
            </View>
          );
        })}

        <Pressable onPress={onLogout} style={{ marginTop: 24, padding: 12, alignItems: "center" }}>
          <Text style={{ color: "#DC2626", fontWeight: "600" }}>Sign out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
