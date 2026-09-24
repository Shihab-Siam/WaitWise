import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { io, Socket } from "socket.io-client";
import { api } from "../api/client";
import { clearToken, getToken, getUser, StoredUser } from "../store/auth";
import { SOCKET_URL } from "../config";

type QueueSnapshot = {
  doctorId: number;
  date: string;
  currentServing: { queueNumber: number; status: string; patientId: number } | null;
  waitingCount: number;
  totalCount: number;
  lastUpdated: string;
};

export default function HomeScreen({
  onLogout,
  onOpenCommunity,
}: {
  onLogout: () => void;
  onOpenCommunity: () => void;
}) {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [appointments, setAppointments] = useState<any[]>([]);

  useEffect(() => {
    (async () => {
      const u = await getUser();
      setUser(u);

      try {
        const { data } = await api.get("/api/appointments/my?page=1&limit=5");
        setAppointments(data.data || []);
      } catch {}

      try {
        const today = new Date().toISOString().slice(0, 10);
        const { data } = await api.get(`/api/queue/status?doctorId=1&date=${today}`);
        setSnapshot(data);
      } catch {}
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
	  const today = new Date().toISOString().slice(0, 10);
	  socket?.emit("queue:join", { doctorId: 1, date: today });
      };

      socket.on("connect", onConnect);
      if (socket.connected) onConnect();		

      socket.on("queue:update", (payload: QueueSnapshot) => setSnapshot(payload));
      socket.on("disconnect", () => setConnected(false));
    })();
    return () => { socket?.disconnect(); };
  }, []);

  async function logout() {
    await clearToken();
    onLogout();
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={{ padding: 24, backgroundColor: "#2563EB" }}>
        <Text style={{ color: "white", fontSize: 24, fontWeight: "700" }}>Hi, {user?.name}</Text>
        <Text style={{ color: "#DBEAFE", marginTop: 4 }}>{connected ? "🟢 Live" : "🔴 Offline"}</Text>
      </View>

      <View style={{ padding: 16 }}>
        <View style={{ backgroundColor: "white", padding: 20, borderRadius: 12, marginBottom: 16 }}>
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>Now serving</Text>
          <Text style={{ fontSize: 48, fontWeight: "700", color: "#2563EB", marginVertical: 8 }}>
            {snapshot?.currentServing?.queueNumber ?? "—"}
          </Text>
          <Text style={{ color: "#6B7280" }}>{snapshot?.waitingCount ?? 0} waiting</Text>
        </View>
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
        {appointments.length === 0 && <Text style={{ color: "#6B7280" }}>No appointments yet</Text>}
        {appointments.map((a) => (
          <View key={a.id} style={{ backgroundColor: "white", padding: 14, borderRadius: 10, marginBottom: 8 }}>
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
