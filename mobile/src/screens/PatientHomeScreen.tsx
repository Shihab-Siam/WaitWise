import { useCallback, useEffect, useState } from "react";
import {
  View, Text, Pressable, ScrollView, ActivityIndicator, RefreshControl,
} from "react-native";
import { MotiView } from "moti";
import { api } from "../api/client";
import { getUser, StoredUser } from "../store/auth";
import AnnouncementBanner from "../components/common/AnnouncementBanner";

type Appointment = {
  id: number;
  tokenNumber: number;
  shift?: "MORNING" | "NIGHT";
  appointmentDate: string;
  status: string;
  liveStatus: string;
  delaySeconds: number | null;
  position: number | null;
  totalForDay: number | null;
  predictedMinutes?: number | null;
  predictionConfidence?: number | null;
  doctorStartsInMinutes?: number | null;
  doctor: {
    id: number;
    name: string;
    specialization: string | null;
    roomNumber: string | null;
    serviceCharge: number;
    experienceYears: number | null;
    education: string | null;
    visitStartMinute: number;
    visitEndMinute: number;
    nightStartMinute: number | null;
    nightEndMinute: number | null;
  } | null;
  clinic: { id: number; name: string; address: string } | null;
};

function formatMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

function estimateNightWait(a: Appointment): number | null {
  if (a.predictedMinutes != null) return a.predictedMinutes;
  if (a.shift !== "NIGHT") return null;
  if (a.doctor?.nightStartMinute == null) return null;

  const now = new Date();
  const shiftStart = new Date();
  shiftStart.setHours(
    Math.floor(a.doctor.nightStartMinute / 60),
    a.doctor.nightStartMinute % 60,
    0,
    0
  );
  const minutesToShift = Math.max(
    0,
    Math.round((shiftStart.getTime() - now.getTime()) / 60000)
  );

  const peopleAhead = Math.max(0, (a.position ?? 1) - 1);
  const queueDelay = peopleAhead * 12;

  return minutesToShift + queueDelay;
}

function formatWait(minutes: number | null | undefined): string {
  if (minutes == null) return "—";
  if (minutes <= 0) return "Now";
  if (minutes >= 1440) {
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${minutes}m`;
}

function statusColor(status: string): { bg: string; fg: string; label: string } {
  switch (status) {
    case "COMPLETED": return { bg: "#DCFCE7", fg: "#166534", label: "✅ Completed" };
    case "SERVING":   return { bg: "#DBEAFE", fg: "#1E40AF", label: "🩺 Serving" };
    case "WAITING":   return { bg: "#FEF3C7", fg: "#92400E", label: "⏳ Waiting" };
    case "CHECKED_IN":return { bg: "#FEF3C7", fg: "#92400E", label: "✅ Checked in" };
    case "BOOKED":    return { bg: "#F3F4F6", fg: "#374151", label: "📅 Booked" };
    case "CANCELLED": return { bg: "#FEE2E2", fg: "#991B1B", label: "❌ Cancelled" };
    default:          return { bg: "#F3F4F6", fg: "#374151", label: status };
  }
}

const PAGE_SIZE = 5;

export default function PatientHomeScreen({
  onLogout,
  onBook,
  onOpenCommunity,
  onOpenAppointment,
}: {
  onLogout: () => void;
  onBook: () => void;
  onOpenCommunity: () => void;
  onOpenAppointment: (id: number) => void;
}) {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(
        `/api/appointments/my?page=${page}&limit=${PAGE_SIZE}`
      );

      // Update total pages from the API (page count for the current patient)
      setTotalPages(data.totalPages ?? 1);

      const active = (data.data || []).filter((a: Appointment) =>
        ["BOOKED", "CHECKED_IN", "WAITING", "SERVING"].includes(a.liveStatus)
      );

      const withPred = await Promise.all(
        active.map(async (a: Appointment) => {
          try {
            const { data: pred } = await api.get(
              `/api/predictions/appointment/${a.id}`
            );
            return {
              ...a,
              predictedMinutes: pred.prediction?.predictedMinutes ?? null,
              predictionConfidence: pred.prediction?.confidence ?? null,
              doctorStartsInMinutes: pred.doctorStartsInMinutes ?? null,
            };
          } catch {
            return {
              ...a,
              predictedMinutes: null,
              predictionConfidence: null,
              doctorStartsInMinutes: null,
            };
          }
        })
      );

      setAppointments(withPred);
    } catch {}
  }, [page]);

  useEffect(() => {
    (async () => {
      setUser(await getUser());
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

  async function cancelAppointment(id: number) {
    try {
      await api.post(`/api/appointments/${id}/cancel`);
      await load();
    } catch (err: any) {
      alert(err?.response?.data?.error || "Cancel failed");
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#F9FAFB" }}
      contentContainerStyle={{ paddingBottom: 80 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ padding: 24, paddingTop: 50, backgroundColor: "#2563EB" }}>
        <Text style={{ color: "white", fontSize: 24, fontWeight: "700" }}>
          Hi, {user?.name}
        </Text>
        <Text style={{ color: "#DBEAFE", marginTop: 4 }}>Your live appointments</Text>
      </View>

      <View style={{ padding: 16 }}>
        <AnnouncementBanner />

        <Pressable
          onPress={onBook}
          style={{
            backgroundColor: "#16A34A",
            padding: 18,
            borderRadius: 12,
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <Text style={{ color: "white", fontWeight: "700", fontSize: 16 }}>
            📅 Book New Appointment
          </Text>
        </Pressable>

        {loading ? (
          <ActivityIndicator />
        ) : appointments.length === 0 ? (
          <View style={{ backgroundColor: "white", padding: 24, borderRadius: 12, alignItems: "center" }}>
            <Text style={{ fontSize: 32 }}>💤</Text>
            <Text style={{ color: "#6B7280", marginTop: 8, textAlign: "center" }}>
              No active appointments
            </Text>
          </View>
        ) : (
          appointments.map((a) => {
            const st = statusColor(a.liveStatus);
            const cancellable = ["BOOKED", "CHECKED_IN"].includes(a.liveStatus);
            return (
              <MotiView
                key={a.id}
                from={{ opacity: 0, translateY: 10 }}
                animate={{ opacity: 1, translateY: 0 }}
                style={{
                  backgroundColor: "white",
                  padding: 16,
                  borderRadius: 12,
                  marginBottom: 12,
                  borderLeftWidth: 4,
                  borderLeftColor: st.fg,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 8,
                  }}
                >
                  <Text
                    style={{ flex: 1, fontSize: 13, color: "#6B7280", fontWeight: "600" }}
                    numberOfLines={2}
                  >
                    {a.clinic?.name}
                  </Text>
                  <View
                    style={{
                      backgroundColor: st.bg,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 6,
                      flexShrink: 0,
                    }}
                  >
                    <Text style={{ color: st.fg, fontSize: 11, fontWeight: "600" }}>
                      {st.label}
                    </Text>
                  </View>
                </View>

                <Text style={{ fontSize: 17, fontWeight: "700", marginTop: 6 }}>
                  {a.doctor?.name}
                </Text>
                <Text style={{ color: "#2563EB", fontSize: 12 }}>
                  {a.doctor?.specialization} · Room {a.doctor?.roomNumber} · ৳
                  {a.doctor?.serviceCharge}
                </Text>

                {(() => {
                  const isNight = a.shift === "NIGHT";
                  const start = isNight
                    ? a.doctor?.nightStartMinute
                    : a.doctor?.visitStartMinute;
                  const end = isNight
                    ? a.doctor?.nightEndMinute
                    : a.doctor?.visitEndMinute;
                  if (start == null || end == null) return null;
                  return (
                    <Text style={{ color: "#6B7280", fontSize: 11, marginTop: 4 }}>
                      {isNight ? "🌙 Night shift" : "☀️ Morning shift"} ·{" "}
                      {formatMinutes(start)} – {formatMinutes(end)}
                    </Text>
                  );
                })()}

                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginTop: 12,
                  }}
                >
                  <View>
                    <Text style={{ fontSize: 12, color: "#6B7280" }}>Token</Text>
                    <Text style={{ fontSize: 28, fontWeight: "700", color: "#2563EB" }}>
                      #{a.tokenNumber}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ fontSize: 12, color: "#6B7280" }}>
                      {a.liveStatus === "SERVING" ? "Your turn" : "Estimated wait"}
                    </Text>
                    <Text style={{ fontSize: 24, fontWeight: "700", color: st.fg }}>
                      {a.liveStatus === "SERVING"
                        ? "Now"
                        : (() => {
                            const minutes = estimateNightWait(a);
                            if (minutes != null) return formatWait(minutes);
                            if (a.position === 1) return "You're first";
                            return "—";
                          })()}
                    </Text>
                    {a.position && a.totalForDay && (
                      <Text style={{ fontSize: 11, color: "#9CA3AF", marginTop: 2 }}>
                        Position {a.position} of {a.totalForDay}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                  <Pressable
                    onPress={() => onOpenAppointment(a.id)}
                    style={{
                      flex: 1,
                      backgroundColor: "#EFF6FF",
                      padding: 10,
                      borderRadius: 8,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ color: "#2563EB", fontWeight: "600", fontSize: 13 }}>
                      View details
                    </Text>
                  </Pressable>
                  {cancellable && (
                    <Pressable
                      onPress={() => cancelAppointment(a.id)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: "#FCA5A5",
                      }}
                    >
                      <Text style={{ color: "#DC2626", fontWeight: "600", fontSize: 13 }}>
                        Cancel
                      </Text>
                    </Pressable>
                  )}
                </View>
              </MotiView>
            );
          })
        )}

        {/* ── Pagination controls ── */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 12,
            marginBottom: 4,
            backgroundColor: "white",
            padding: 12,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: "#E5E7EB",
          }}
        >
          <Pressable
            onPress={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            style={{
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 8,
              backgroundColor: page <= 1 ? "#F3F4F6" : "#2563EB",
            }}
          >
            <Text style={{ color: page <= 1 ? "#9CA3AF" : "white", fontWeight: "600" }}>
              ← Prev
            </Text>
          </Pressable>

          <Text style={{ fontWeight: "700", color: "#374151" }}>
            Page {page} of {totalPages}
          </Text>

          <Pressable
            onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            style={{
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 8,
              backgroundColor: page >= totalPages ? "#F3F4F6" : "#2563EB",
            }}
          >
            <Text
              style={{
                color: page >= totalPages ? "#9CA3AF" : "white",
                fontWeight: "600",
              }}
            >
              Next →
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={onOpenCommunity}
          style={{
            backgroundColor: "white",
            borderWidth: 1,
            borderColor: "#E5E7EB",
            padding: 14,
            borderRadius: 10,
            alignItems: "center",
            marginTop: 12,
          }}
        >
          <Text style={{ fontWeight: "600", color: "#374151" }}>💬 Open Community</Text>
        </Pressable>

        <Pressable
          onPress={onLogout}
          style={{
            marginTop: 32,
            paddingVertical: 16,
            paddingBottom: 40,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#DC2626", fontWeight: "600" }}>Sign out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
