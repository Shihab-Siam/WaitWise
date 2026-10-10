import { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, RefreshControl } from "react-native";
import { api } from "../api/client";

type Token = {
  appointmentId: number;
  tokenNumber: number;
  liveStatus: string;
  isMe: boolean;
  shift: "MORNING" | "NIGHT";
  delaySeconds?: number;
  position?: number;
  totalForDay?: number;
};

type QueueData = {
  doctorId: number;
  doctorName: string;
  specialization: string | null;
  roomNumber: string | null;
  clinicName: string;
  date: string;
  tokens: Token[];
  totalTokens: number;
};

function formatDelay(seconds: number | undefined): string {
  if (seconds === undefined || seconds === null) return "";
  if (seconds <= 0) return "Now";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function statusStyle(status: string, isMe: boolean): { bg: string; fg: string; label: string } {
  if (isMe) {
    return { bg: "#DBEAFE", fg: "#1E40AF", label: `👉 ${status}` };
  }
  switch (status) {
    case "SERVING":   return { bg: "#FEF3C7", fg: "#92400E", label: "Serving" };
    case "WAITING":   return { bg: "#FEF3C7", fg: "#92400E", label: "Waiting" };
    case "CHECKED_IN":return { bg: "#E0F2FE", fg: "#0369A1", label: "Checked in" };
    case "BOOKED":    return { bg: "#F3F4F6", fg: "#6B7280", label: "Booked" };
    default:          return { bg: "#F9FAFB", fg: "#9CA3AF", label: status };
  }
}

export default function DoctorQueueScreen({
  doctorId,
  onBack,
}: {
  doctorId: number;
  onBack: () => void;
}) {
  const [data, setData] = useState<QueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/api/queue/doctor/${doctorId}/today`);
      console.log("[queue] got", res.data?.tokens?.length, "tokens");
      setData(res.data);
    } catch (err: any) {
      console.log("[queue] error", err?.response?.status, err?.response?.data);
    }
  }, [doctorId]);

  useEffect(() => {
    (async () => {
      await load();
      setLoading(false);
    })();
  }, [load]);

  useEffect(() => {
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!data) {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
        <Text>Queue not available.</Text>
      </View>
    );
  }

  const myToken = data.tokens.find((t) => t.isMe);
  const myShift = (myToken as any)?.shift;

  const DONE_STATUSES = ["COMPLETED", "CANCELLED", "NO_SHOW", "SKIPPED"];

  const visibleTokens = data.tokens.filter((t) => {
    if (myToken && myShift && (t as any).shift !== myShift) return false;
    if (myToken && t.tokenNumber > myToken.tokenNumber) return false;
    if (DONE_STATUSES.includes(t.liveStatus)) return false;
    if (!myToken) {
      return ["SERVING", "WAITING", "CHECKED_IN", "BOOKED"].includes(
        t.liveStatus
      );
    }
    return true;
  });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#F9FAFB" }}
      contentContainerStyle={{ paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ padding: 16, paddingTop: 50, backgroundColor: "#2563EB" }}>
        <Pressable onPress={onBack}>
          <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
        </Pressable>
        <Text style={{ color: "white", fontSize: 20, fontWeight: "700", marginTop: 8 }}>
          {data.doctorName}
        </Text>
        <Text style={{ color: "#DBEAFE", fontSize: 13 }}>
          {data.specialization} · Room {data.roomNumber}
        </Text>
        <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
          {data.clinicName}
        </Text>
      </View>

      {myToken && myToken.delaySeconds !== undefined && (
        <View
          style={{
            margin: 16,
            padding: 16,
            backgroundColor: "white",
            borderRadius: 12,
            borderLeftWidth: 4,
            borderLeftColor: "#2563EB",
          }}
        >
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>
            Your token
          </Text>
          <Text style={{ fontSize: 32, fontWeight: "700", color: "#2563EB" }}>
            #{myToken.tokenNumber}
          </Text>
          <Text style={{ fontSize: 24, fontWeight: "700", color: "#111827", marginTop: 4 }}>
            {formatDelay(myToken.delaySeconds)}
          </Text>
          <Text style={{ color: "#6B7280", fontSize: 12, marginTop: 2 }}>
            Position {myToken.position} of {myToken.totalForDay}
          </Text>
        </View>
      )}

      <View style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <Text style={{ fontSize: 14, color: "#6B7280", marginBottom: 8 }}>
          Ahead of you · {Math.max(0, visibleTokens.length - 1)}{" "}
          {visibleTokens.length - 1 === 1 ? "token" : "tokens"}
        </Text>

        {visibleTokens.map((t) => {
          const st = statusStyle(t.liveStatus, t.isMe);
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
                borderWidth: t.isMe ? 2 : 0,
                borderColor: t.isMe ? "#2563EB" : "transparent",
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Text style={{ fontSize: 20, fontWeight: "700", color: t.isMe ? "#2563EB" : "#374151" }}>
                  #{t.tokenNumber}
                </Text>
                {t.isMe && (
                  <Text style={{ fontSize: 11, color: "#2563EB", fontWeight: "600" }}>YOU</Text>
                )}
              </View>
              <View style={{ backgroundColor: st.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 }}>
                <Text style={{ color: st.fg, fontSize: 11, fontWeight: "600" }}>{st.label}</Text>
              </View>
            </View>
          );
        })}

        <Text style={{ fontSize: 13, color: "#2563EB", marginTop: 20, textAlign: "center", fontWeight: "600", fontStyle: "italic" }}>
          Wait wisely, not blindly.
        </Text>
      </View>
    </ScrollView>
  );
}
