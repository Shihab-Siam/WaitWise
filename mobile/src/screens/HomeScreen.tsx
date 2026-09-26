import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { io, Socket } from "socket.io-client";
import { api } from "../api/client";
import { clearToken, getToken, getUser, StoredUser } from "../store/auth";
import { SOCKET_URL } from "../config";

type QueueSnapshot = {
  doctorId: number;
  date: string;
  currentServing: { queueNumber: number; status: string } | null;
  waitingCount: number;
  totalCount: number;
  lastUpdated: string;
};

type Prediction = {
  predictedMinutes: number;
  predictedRangeMinutes: [number, number];
  confidence: number;
  basedOnSamples: number;
  avgServiceMinutes: number;
};

export default function HomeScreen({
  onLogout,
  onOpenCommunity,
  onOpenBooking,
}: {
  onLogout: () => void;
  onOpenCommunity: () => void;
  onOpenBooking: () => void;
}) {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [connected, setConnected] = useState(false);
  const [appointments, setAppointments] = useState<any[]>([]);

  function todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  async function refreshPrediction() {
    try {
      const { data } = await api.get(
        `/api/predictions?doctorId=1&date=${todayKey()}`
      );
      setPrediction(data.prediction || null);
    } catch {}
  }

  useEffect(() => {
    (async () => {
      const u = await getUser();
      setUser(u);

      try {
        const { data } = await api.get("/api/appointments/my?page=1&limit=5");
        setAppointments(data.data || []);
      } catch {}

      try {
        const { data } = await api.get(
          `/api/queue/status?doctorId=1&date=${todayKey()}`
        );
        setSnapshot(data);
      } catch {}

      await refreshPrediction();
    })();
  }, []);

  useEffect(() => {
    let socket: Socket | null = null;
    (async () => {
      const token = await getToken();
      if (!token) return;

      socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket"] });

      const onConnect = () => {
        setConnected(true);
        socket?.emit("queue:join", { doctorId: 1, date: todayKey() });
      };
      socket.on("connect", onConnect);
      if (socket.connected) onConnect();

      socket.on("queue:update", (payload: QueueSnapshot) => {
        setSnapshot(payload);
        refreshPrediction();
      });

      socket.on("disconnect", () => setConnected(false));
    })();
    return () => { socket?.disconnect(); };
  }, []);

  async function logout() {
    await clearToken();
    onLogout();
  }

  function confColor(c: number) {
    if (c >= 0.75) return { bg: "#DCFCE7", fg: "#166534", label: "Usually accurate", dot: "🟢" };
    if (c >= 0.45) return { bg: "#FEF3C7", fg: "#92400E", label: "Limited data", dot: "🟡" };
    return { bg: "#FEE2E2", fg: "#991B1B", label: "Unpredictable", dot: "🔴" };
  }
  const conf = prediction ? confColor(prediction.confidence) : null;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={{ padding: 24, backgroundColor: "#2563EB" }}>
        <Text style={{ color: "white", fontSize: 24, fontWeight: "700" }}>
          Hi, {user?.name}
        </Text>
        <Text style={{ color: "#DBEAFE", marginTop: 4 }}>
          {connected ? "🟢 Live" : "🔴 Offline"}
        </Text>
      </View>

      <View style={{ padding: 16 }}>
        {/* Now serving */}
        <View style={{ backgroundColor: "white", padding: 20, borderRadius: 12, marginBottom: 16 }}>
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>Now serving</Text>
          <Text style={{ fontSize: 48, fontWeight: "700", color: "#2563EB", marginVertical: 8 }}>
            {snapshot?.currentServing?.queueNumber ?? "—"}
          </Text>
          <Text style={{ color: "#6B7280" }}>{snapshot?.waitingCount ?? 0} waiting</Text>
        </View>

        {/* Prediction card */}
        {prediction && conf ? (
          <View
            style={{
              backgroundColor: "white",
              padding: 20,
              borderRadius: 12,
              marginBottom: 16,
              borderLeftWidth: 4,
              borderLeftColor: conf.fg,
            }}
          >
            <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>
              ⏱ Your estimated wait
            </Text>
            <View style={{ flexDirection: "row", alignItems: "baseline", marginTop: 4 }}>
              <Text style={{ fontSize: 40, fontWeight: "700", color: "#111827" }}>
                ~{prediction.predictedMinutes}
              </Text>
              <Text style={{ fontSize: 18, color: "#6B7280", marginLeft: 6 }}>min</Text>
            </View>
            <Text style={{ fontSize: 13, color: "#6B7280", marginBottom: 12 }}>
              Range: {prediction.predictedRangeMinutes[0]}–{prediction.predictedRangeMinutes[1]} min
            </Text>
            <View style={{ backgroundColor: conf.bg, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, alignSelf: "flex-start" }}>
              <Text style={{ color: conf.fg, fontWeight: "600", fontSize: 12 }}>
                {conf.dot} {Math.round(prediction.confidence * 100)}% confidence — {conf.label}
              </Text>
            </View>
            <Text style={{ fontSize: 11, color: "#9CA3AF", marginTop: 12 }}>
              Based on {prediction.basedOnSamples} recent visits · Avg {prediction.avgServiceMinutes} min
            </Text>
          </View>
        ) : (
          <View style={{ backgroundColor: "white", padding: 20, borderRadius: 12, marginBottom: 16 }}>
            <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>⏱ Wait time prediction</Text>
            <Text style={{ color: "#6B7280", marginTop: 8 }}>No one is waiting for this doctor right now.</Text>
          </View>
        )}

        {/* Book Appointment button */}
        <Pressable
          onPress={onOpenBooking}
          style={{ backgroundColor: "#16A34A", padding: 14, borderRadius: 10, marginBottom: 12, alignItems: "center" }}
        >
          <Text style={{ color: "white", fontWeight: "700" }}>📅 Book Appointment</Text>
        </Pressable>

        {/* Community button */}
        <Pressable
          onPress={onOpenCommunity}
          style={{ backgroundColor: "#2563EB", padding: 14, borderRadius: 10, marginBottom: 16, alignItems: "center" }}
        >
          <Text style={{ color: "white", fontWeight: "700" }}>💬 Open Community</Text>
        </Pressable>

        {/* Appointments list */}
        <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 8 }}>My appointments</Text>
        {appointments.length === 0 && (
          <Text style={{ color: "#6B7280" }}>No appointments yet</Text>
        )}
        {appointments.map((a) => (
          <View key={a.id} style={{ backgroundColor: "white", padding: 14, borderRadius: 10, marginBottom: 8 }}>
            <Text style={{ fontWeight: "600" }}>Token #{a.tokenNumber}</Text>
            <Text style={{ color: "#6B7280", fontSize: 12 }}>{a.appointmentDate} · {a.status}</Text>
          </View>
        ))}

        <Pressable onPress={logout} style={{ marginTop: 24, padding: 12, alignItems: "center" }}>
          <Text style={{ color: "#DC2626", fontWeight: "600" }}>Sign out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
