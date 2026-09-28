import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Alert, RefreshControl } from "react-native";
import { MotiView } from "moti";
import { api } from "../api/client";
import { getUser, StoredUser } from "../store/auth";

type QueueEntry = {
  id: number;
  queueNumber: number;
  status: string;
  patientName: string;
  patientId: number | null;
  appointmentId: number;
};

type StaffQueue = {
  doctorId: number;
  date: string;
  currentServing: QueueEntry | null;
  waiting: QueueEntry[];
  completed: QueueEntry[];
  skipped: QueueEntry[];
  stats: { total: number; completed: number; waiting: number; skipped: number };
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export default function StaffHomeScreen({ onLogout }: { onLogout: () => void }) {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [queue, setQueue] = useState<StaffQueue | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/staff/queue?doctorId=1&date=${todayKey()}`);
      setQueue(data);
    } catch (err: any) {
      // Silent — staff screen may have no data yet
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setUser(await getUser());
      await load();
    })();
  }, [load]);

  useEffect(() => {
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  async function action(name: string, endpoint: string) {
    setActionLoading(name);
    try {
      await api.post(`/api/staff/${endpoint}?doctorId=1&date=${todayKey()}`);
      await load();
    } catch (err: any) {
      Alert.alert("Action failed", err?.response?.data?.error || err.message);
    } finally {
      setActionLoading(null);
    }
  }

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  const current = queue?.currentServing ?? null;
  const canComplete = current && current.status === "IN_PROGRESS";
  const canCallNext = current && current.status === "CALLED";

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#F9FAFB" }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
    >
      <View style={{ padding: 24, backgroundColor: "#16A34A" }}>
        <Text style={{ color: "white", fontSize: 20, fontWeight: "700" }}>
          👋 Hi, {user?.name}
        </Text>
        <Text style={{ color: "#DCFCE7", marginTop: 4 }}>
          Staff Dashboard · {todayKey()}
        </Text>
      </View>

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

          {current ? (
            <>
              <Text style={{ fontSize: 56, fontWeight: "700", color: "#16A34A", marginVertical: 8 }}>
                #{current.queueNumber}
              </Text>
              <Text style={{ color: "#374151", fontWeight: "600", marginBottom: 4 }}>
                {current.patientName}
              </Text>
              <View
                style={{
                  backgroundColor: "#FEF3C7",
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 6,
                }}
              >
                <Text style={{ color: "#92400E", fontSize: 11, fontWeight: "600" }}>
                  {current.status}
                </Text>
              </View>
            </>
          ) : (
            <Text style={{ fontSize: 20, color: "#9CA3AF", marginVertical: 16 }}>
              No one being served
            </Text>
          )}

          <View style={{ width: "100%", marginTop: 16 }}>
            {canCallNext && (
              <Pressable
                onPress={() => action("start", "queue/start")}
                disabled={actionLoading !== null}
                style={{
                  backgroundColor: "#3B82F6",
                  padding: 16,
                  borderRadius: 12,
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                {actionLoading === "start" ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={{ color: "white", fontWeight: "700", fontSize: 15 }}>
                    ▶ Start Service
                  </Text>
                )}
              </Pressable>
            )}

            {(canCallNext || canComplete) && (
              <Pressable
                onPress={() => action("call-next", "queue/call-next")}
                disabled={actionLoading !== null}
                style={{
                  backgroundColor: "#16A34A",
                  padding: 16,
                  borderRadius: 12,
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                {actionLoading === "call-next" ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={{ color: "white", fontWeight: "700", fontSize: 15 }}>
                    ✅ Complete & Call Next
                  </Text>
                )}
              </Pressable>
            )}

            {current && (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => action("complete", "queue/complete")}
                  disabled={actionLoading !== null}
                  style={{
                    flex: 1,
                    backgroundColor: "white",
                    borderWidth: 1,
                    borderColor: "#E5E7EB",
                    padding: 12,
                    borderRadius: 10,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: "#374151", fontWeight: "600", fontSize: 13 }}>
                    Complete Only
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => action("skip", "queue/skip")}
                  disabled={actionLoading !== null}
                  style={{
                    flex: 1,
                    backgroundColor: "white",
                    borderWidth: 1,
                    borderColor: "#FCA5A5",
                    padding: 12,
                    borderRadius: 10,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: "#DC2626", fontWeight: "600", fontSize: 13 }}>
                    Skip / No-Show
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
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
                {queue.stats.waiting}
              </Text>
              <Text style={{ fontSize: 11, color: "#6B7280" }}>Waiting</Text>
            </View>
          </View>
        )}

        <Text style={{ fontSize: 16, fontWeight: "700", marginBottom: 8 }}>
          Waiting ({queue?.waiting.length ?? 0})
        </Text>
        {queue?.waiting.length === 0 && (
          <Text style={{ color: "#6B7280", marginBottom: 16 }}>No one waiting.</Text>
        )}
        {queue?.waiting.map((w) => (
          <View
            key={w.id}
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
            <View>
              <Text style={{ fontWeight: "700", fontSize: 16 }}>#{w.queueNumber}</Text>
              <Text style={{ color: "#6B7280", fontSize: 12 }}>{w.patientName}</Text>
            </View>
            <View style={{ backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
              <Text style={{ color: "#92400E", fontSize: 11, fontWeight: "600" }}>WAITING</Text>
            </View>
          </View>
        ))}

        {queue && queue.completed.length > 0 && (
          <>
            <Text style={{ fontSize: 16, fontWeight: "700", marginTop: 16, marginBottom: 8 }}>
              Completed ({queue.completed.length})
            </Text>
            {queue.completed.slice(0, 5).map((c) => (
              <View
                key={c.id}
                style={{
                  backgroundColor: "#F0FDF4",
                  padding: 12,
                  borderRadius: 10,
                  marginBottom: 6,
                  flexDirection: "row",
                  justifyContent: "space-between",
                }}
              >
                <Text style={{ color: "#166534", fontWeight: "600" }}>
                  #{c.queueNumber} · {c.patientName}
                </Text>
                <Text style={{ color: "#16A34A", fontSize: 12 }}>✓</Text>
              </View>
            ))}
          </>
        )}

        <Pressable
          onPress={onLogout}
          style={{ marginTop: 32, padding: 12, alignItems: "center" }}
        >
          <Text style={{ color: "#DC2626", fontWeight: "600" }}>Sign out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
