import { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, RefreshControl, ActivityIndicator } from "react-native";
import { MotiView } from "moti";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Button, Badge, Card, EmptyState, ThemeToggle } from "../components/ui";
import { useTheme } from "../ThemeProvider";
import { api } from "../api/client";
import { getUser, StoredUser } from "../store/auth";
import AnnouncementBanner from "../components/common/AnnouncementBanner";
import { S } from "../theme";

type Appointment = any;

function formatMinutes(m: number) {
  const h = Math.floor(m / 60), mm = m % 60, ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${mm.toString().padStart(2, "0")} ${ampm}`;
}
function estimateWait(a: Appointment): number | null {
  if (a.predictedMinutes != null) return a.predictedMinutes;
  if (a.shift !== "NIGHT" || a.doctor?.nightStartMinute == null) return null;
  const now = new Date(); const s = new Date();
  s.setHours(Math.floor(a.doctor.nightStartMinute / 60), a.doctor.nightStartMinute % 60, 0, 0);
  const toShift = Math.max(0, Math.round((s.getTime() - now.getTime()) / 60000));
  return toShift + Math.max(0, (a.position ?? 1) - 1) * 12;
}
function fmtWait(m: number | null | undefined): string {
  if (m == null) return "—";
  if (m <= 0) return "Now";
  if (m >= 1440) { const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return h ? `${d}d ${h}h` : `${d}d`; }
  if (m >= 60) { const h = Math.floor(m / 60), mm = m % 60; return mm ? `${h}h ${mm}m` : `${h}h`; }
  return `${m}m`;
}
function statusMeta(s: string) {
  switch (s) {
    case "COMPLETED": return { label: "Completed", variant: "success" as const };
    case "SERVING":   return { label: "Serving now", variant: "primary" as const };
    case "WAITING":   return { label: "Waiting", variant: "warning" as const };
    case "CHECKED_IN":return { label: "Checked in", variant: "warning" as const };
    case "BOOKED":    return { label: "Booked", variant: "neutral" as const };
    case "CANCELLED": return { label: "Cancelled", variant: "danger" as const };
    default:          return { label: s, variant: "neutral" as const };
  }
}

const PAGE_SIZE = 5;

export default function PatientHomeScreen({
  onLogout, onBook, onOpenCommunity, onOpenAppointment,
}: {
  onLogout: () => void; onBook: () => void; onOpenCommunity: () => void; onOpenAppointment: (id: number) => void;
}) {
  const { C, T } = useTheme();
  const [user, setUser] = useState<StoredUser | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/appointments/my?page=${page}&limit=${PAGE_SIZE}`);
      setTotalPages(data.totalPages ?? 1);
      const active = (data.data || []).filter((a: Appointment) => ["BOOKED", "CHECKED_IN", "WAITING", "SERVING"].includes(a.liveStatus));
      const withPred = await Promise.all(active.map(async (a: Appointment) => {
        try {
          const { data: pred } = await api.get(`/api/predictions/appointment/${a.id}`);
          return { ...a, predictedMinutes: pred.prediction?.predictedMinutes ?? null };
        } catch { return { ...a, predictedMinutes: null }; }
      }));
      setAppointments(withPred);
    } catch {}
  }, [page]);

  useEffect(() => { (async () => { setUser(await getUser()); await load(); setLoading(false); })(); }, [load]);
  useEffect(() => { const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);

  async function refresh() { setRefreshing(true); await load(); setRefreshing(false); }
  async function cancelAppointment(id: number) {
    try { await api.post(`/api/appointments/${id}/cancel`); await load(); }
    catch (e: any) { alert(e?.response?.data?.error || "Cancel failed"); }
  }

  return (
    <Screen>
      <Header
        brand="WaitWise"
        title={`Hi, ${user?.name ?? "there"}`}
        subtitle="Your live appointments"
        right={<ThemeToggle />}
      />
      <ScrollView
        contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} />}
      >
        <AnnouncementBanner />

        <Button title="Book new appointment" icon="add" onPress={onBook} style={{ marginBottom: S.xl }} />

        {loading ? (
          <ActivityIndicator color={C.primary} style={{ marginTop: S.xl }} />
        ) : appointments.length === 0 ? (
          <Card><EmptyState icon="calendar-outline" title="No active appointments" description="When you book, your live token will appear here." /></Card>
        ) : (
          appointments.map((a) => {
            const st = statusMeta(a.liveStatus);
            const cancellable = ["BOOKED", "CHECKED_IN"].includes(a.liveStatus);
            const isNight = a.shift === "NIGHT";
            const start = isNight ? a.doctor?.nightStartMinute : a.doctor?.visitStartMinute;
            const end = isNight ? a.doctor?.nightEndMinute : a.doctor?.visitEndMinute;
            return (
              <MotiView key={a.id} from={{ opacity: 0, translateY: 8 }} animate={{ opacity: 1, translateY: 0 }} transition={{ type: "timing", duration: 240 }} style={{ marginBottom: S.md }}>
                <Card>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: S.sm }}>
                    <Text style={[T.captionStrong, { flex: 1 }]} numberOfLines={2}>{a.clinic?.name}</Text>
                    <Badge label={st.label} variant={st.variant} dot />
                  </View>
                  <Text style={[T.h3, { marginTop: S.sm }]}>{a.doctor?.name}</Text>
                  <Text style={[T.caption, { marginTop: 2 }]}>
                    {a.doctor?.specialization} · Room {a.doctor?.roomNumber} · ৳{a.doctor?.serviceCharge}
                  </Text>
                  {start != null && end != null && (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: S.sm }}>
                      <Ionicons name={isNight ? "moon-outline" : "sunny-outline"} size={14} color={C.ink3} />
                      <Text style={[T.caption, { fontSize: 12 }]}>
                        {isNight ? "Night shift" : "Morning shift"} · {formatMinutes(start)} – {formatMinutes(end)}
                      </Text>
                    </View>
                  )}

                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: S.lg }}>
                    <View>
                      <Text style={T.micro}>Token</Text>
                      <Text style={{ fontSize: 30, lineHeight: 34, fontWeight: "800", color: C.primaryText, marginTop: 2, fontVariant: ["tabular-nums"] }}>
                        #{a.tokenNumber}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={T.micro}>{a.liveStatus === "SERVING" ? "Your turn" : "Estimated wait"}</Text>
                      <Text style={[T.h2, { marginTop: 2 }]}>
                        {a.liveStatus === "SERVING" ? "Now"
                          : (() => { const m = estimateWait(a); return m != null ? fmtWait(m) : a.position === 1 ? "You're first" : "—"; })()}
                      </Text>
                      {a.position && a.totalForDay && (
                        <Text style={[T.caption, { fontSize: 11, marginTop: 2 }]}>Position {a.position} of {a.totalForDay}</Text>
                      )}
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.lg }}>
                    <Button title="View details" variant="secondary" onPress={() => onOpenAppointment(a.id)} style={{ flex: 1, height: 44 }} />
                    {cancellable && (
                      <Button title="Cancel" variant="ghost" onPress={() => cancelAppointment(a.id)} style={{ height: 44, paddingHorizontal: S.md }} />
                    )}
                  </View>
                </Card>
              </MotiView>
            );
          })
        )}

        {!loading && totalPages > 1 && (
          <Card style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: S.sm }}>
            <Button title="Prev" variant="secondary" disabled={page <= 1} onPress={() => setPage((p) => Math.max(1, p - 1))} style={{ height: 40, paddingHorizontal: S.md }} />
            <Text style={T.captionStrong}>Page {page} of {totalPages}</Text>
            <Button title="Next" variant="secondary" disabled={page >= totalPages} onPress={() => setPage((p) => Math.min(totalPages, p + 1))} style={{ height: 40, paddingHorizontal: S.md }} />
          </Card>
        )}

        <Button title="Open community" icon="chatbubbles-outline" variant="secondary" onPress={onOpenCommunity} style={{ marginTop: S.lg }} />
        <Button title="Sign out" variant="ghost" onPress={onLogout} style={{ marginTop: S.xl, height: 44 }} />
      </ScrollView>
    </Screen>
  );
}
