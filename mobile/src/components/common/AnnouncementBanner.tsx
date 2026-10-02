import { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { MotiView } from "moti";
import { io, Socket } from "socket.io-client";
import { api } from "../../api/client";
import { getToken } from "../../store/auth";
import { SOCKET_URL } from "../../config";

type Announcement = {
  id: number;
  clinicId: number;
  message: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  clinicName: string;
  authorName: string;
};

function severityStyle(s: string) {
  switch (s) {
    case "CRITICAL": return { bg: "#991B1B", fg: "white" };
    case "WARNING":  return { bg: "#F59E0B", fg: "white" };
    default:         return { bg: "#2563EB", fg: "white" };
  }
}

export default function AnnouncementBanner() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [myClinicIds, setMyClinicIds] = useState<Set<number>>(new Set());
  const [dismissed, setDismissed] = useState<Set<number>>(new Set());

  // Load patient's clinic IDs
  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/api/appointments/my?limit=50");
        const activeStatuses = ["BOOKED", "CHECKED_IN", "WAITING", "IN_PROGRESS"];
        const ids = new Set<number>(
          (data.data || [])
            .filter((a: any) => activeStatuses.includes(a.status))
            .map((a: any) => a.clinic?.id)
            .filter((id: any): id is number => typeof id === "number")
        );
        setMyClinicIds(ids);
      } catch (err) {
        console.log("[banner] clinic fetch err", err);
      }
    })();
  }, []);

  // Load announcements
  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/api/announcements");
        setAnnouncements(data.data || []);
      } catch {}
    })();
  }, []);

  // Socket for live announcements
  useEffect(() => {
    let socket: Socket | null = null;
    (async () => {
      const token = await getToken();
      if (!token) return;

      socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket"] });

      socket.on("announcement:new", (payload: Announcement) => {
        setAnnouncements((prev) => {
          if (prev.some((a) => a.id === payload.id)) return prev;
          return [payload, ...prev];
        });
      });

      socket.on("announcement:deleted", ({ id }: { id: number }) => {
        setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      });
    })();

    return () => { socket?.disconnect(); };
  }, []);

  // Show only announcements from clinics where the patient has an active appointment
  const visible = announcements.filter(
    (a) => myClinicIds.has(a.clinicId) && !dismissed.has(a.id)
  );

  if (visible.length === 0) return null;

  return (
    <View style={{ marginBottom: 12 }}>
      {visible.map((a) => {
        const st = severityStyle(a.severity);
        return (
          <MotiView
            key={a.id}
            from={{ opacity: 0, translateY: -10 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 300 }}
            style={{
              backgroundColor: st.bg,
              padding: 14,
              borderRadius: 10,
              marginBottom: 8,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: st.fg, fontWeight: "700", fontSize: 13 }}>
                📢 {a.clinicName}
              </Text>
              <Text style={{ color: st.fg, marginTop: 4, fontSize: 14 }}>
                {a.message}
              </Text>
              <Text style={{ color: st.fg, opacity: 0.8, fontSize: 11, marginTop: 4 }}>
                — {a.authorName}
              </Text>
            </View>
            <Pressable
              onPress={() => setDismissed((s) => new Set(s).add(a.id))}
              style={{ padding: 8 }}
            >
              <Text style={{ color: st.fg, fontSize: 18, fontWeight: "700" }}>✕</Text>
            </Pressable>
          </MotiView>
        );
      })}
    </View>
  );
}
