import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { io, Socket } from "socket.io-client";
import { MotiView } from "moti";
import { api } from "../api/client";
import { getToken, getUser, clearToken, StoredUser } from "../store/auth";
import { SOCKET_URL } from "../config";
import { getPrediction, PredictionResult } from "../api/predictions";

type QueueSnapshot = {
  doctorId: number;
  date: string;
  currentServing: { queueNumber: number; status: string } | null;
  waitingCount: number;
  totalCount: number;
  lastUpdated: string;
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function confidenceColor(confidence: number) {
  if (confidence >= 0.75) return { bg: "#DCFCE7", fg: "#166534", label: "Usually accurate", dot: "🟢" };
  if (confidence >= 0.45) return { bg: "#FEF3C7", fg: "#92400E", label: "Limited data", dot: "🟡" };
  return { bg: "#FEE2E2", fg: "#991B1B", label: "Unpredictable", dot: "🔴" };
}

export default function HomeScreen({
  onLogout,
  onOpenCommunity,
}: {
  onLogout: () => void;
  onOpenCommunity: () => void;
}) {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [connected, setConnected] = useState(false);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const today = todayKey();

      const { data: appts } = await api.get("/api/appointments/my?page=1&limit=5");
      setAppointments(appts.data || []);

      const { data: snap } = await api.get(`/api/queue/status?doctorId=1&date=${today}`);
      setSnapshot(snap);

      const pred = await getPrediction(1, today);
      setPrediction(pred);
    } catch (err) {
      // silently ignore — user may not have an appointment today
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const u = await getUser();
      setUser(u);
      await refresh();
    })();
  }, [refresh]);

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
        // Re-fetch prediction on each queue change
        getPrediction(1, todayKey()).then(setPrediction).catch(() => {});
      });

      socket.on("disconnect", () => setConnected(false));
    })();
    return () => { socket?.disconnect(); };
  }, []);

  async function logout() {
    await clearToken();
    onLogout();
  }

  const conf = prediction?.prediction
    ? confidenceColor(prediction.prediction.confidence)
    : null;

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
        {/* Now serving card */}
        <View style={{ backgroundColor: "white", padding: 20, borderRadius: 12, marginBottom: 16 }}>
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>Now serving</Text>
          <Text style={{ fontSize: 48, fontWeight: "700", color: "#2563EB", marginVertical: 8 }}>
            {snapshot?.currentServing?.queueNumber ?? "—"}
          </Text>
          <Text style={{ color: "#6B7280" }}>{snapshot?.waitingCount ?? 0} waiting</Text>
        </View>

        {/* 🔥 Prediction card */}
        {loading ? (
          <ActivityIndicator style={{ marginVertical: 20 }} />
        ) : prediction?.prediction ? (
          <MotiView
            from={{ opacity: 0, translateY: 10 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 400 }}
            style={{
              backgroundColor: "white",
              padding: 20,
              borderRadius: 12,
              marginBottom: 16,
              borderLeftWidth: 4,
              borderLeftColor: conf?.fg ?? "#2563EB",
            }}
          >
            <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase", marginBottom: 6 }}>
              ⏱ Your estimated wait
            </Text>

            <View style={{ flexDirection: "row", alignItems: "baseline", marginVertical: 4 }}>
              <Text style={{ fontSize: 40, fontWeight: "700", color: "#111827" }}>
                ~{prediction.prediction.predictedMinutes}
              </Text>
              <Text style={{ fontSize: 18, color: "#6B7280", marginLeft: 6 }}>min</Text>
            </View>

            <Text style={{ fontSize: 13, color: "#6B7280", marginBottom: 12 }}>
              Range: {prediction.prediction.predictedRangeMinutes[0]}–
              {prediction.prediction.predictedRangeMinutes[1]} min
            </Text>

            {conf && (
              <View style={{
                backgroundColor: conf.bg,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 8,
                alignSelf: "flex-start",
              }}>
                <Text style={{ color: conf.fg, fontWeight: "600", fontSize: 12 }}>
                  {conf.dot} {Math.round(prediction.prediction.confidence * 100)}% confidence — {conf.label}
                </Text>
              </View>
            )}

            <Text style={{ fontSize: 11, color: "#9CA3AF", marginTop: 12 }}>
              Based on {prediction.prediction.basedOnSamples} recent visit
              {prediction.prediction.basedOnSamples === 1 ? "" : "s"} · Avg{" "}
              {prediction.prediction.avgServiceMinutes} min
            </Text>
          </MotiView>
        ) : (
          <View style={{
            backgroundColor: "white",
            padding: 20,
            borderRadius: 12,
            marginBottom: 16,
            borderLeftWidth: 4,
            borderLeftColor: "#D1D5DB",
          }}>
            <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>
              ⏱ Wait time prediction
            </Text>
            <Text style={{ color: "#6B7280", marginTop: 8 }}>
              No one is currently waiting for this doctor.
            </Text>
          </View>
        )}

        <Pressable
          onPress={onOpenCommunity}
          style={{
            backgroundColor: "#2563EB",
            padding: 14,
            borderRadius: 10,
            marginBottom: 16,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "white", fontWeight: "700" }}>💬 Open Community</Text>
        </Pressable>

        <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 8 }}>My appointments</Text>
        {appointments.length === 0 && (
          <Text style={{ color: "#6B7280" }}>No appointments yet</Text>
        )}
        {appointments.map((a) => (
          <View
            key={a.id}
            style={{ backgroundColor: "white", padding: 14, borderRadius: 10, marginBottom: 8 }}
          >
            <Text style={{ fontWeight: "600" }}>Token #{a.tokenNumber}</Text>
            <Text style={{ color: "#6B7280", fontSize: 12 }}>{a.appointmentDate}</Text>
          </View>
        ))}

        <Pressable onPress={logout} style={{ marginTop: 24, padding: 12, alignItems: "center" }}>
          <Text style={{ color: "#DC2626", fontWeight: "600" }}>Sign out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
