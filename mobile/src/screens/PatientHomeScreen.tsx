import { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, RefreshControl, ActivityIndicator, Pressable, StyleSheet, Alert, Image } from "react-native";
import { MotiView } from "moti";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Badge, Card, EmptyState, ThemeToggle, Button  } from "../components/ui";
import { useTheme } from "../ThemeProvider";
import { api } from "../api/client";
import { getUser, StoredUser } from "../store/auth";
import AnnouncementBanner from "../components/common/AnnouncementBanner";
import { S, R } from "../theme";

type Appointment = any;

function formatMinutes(m: number) { 
  const h = Math.floor(m / 60), mm = m % 60, ampm = h < 12 ? "AM" : "PM"; 
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h; 
  return `${h12}:${mm.toString().padStart(2, "0")} ${ampm}`; 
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
    case "SERVING": return { label: "Serving now", variant: "primary" as const }; 
    case "WAITING": return { label: "Waiting", variant: "warning" as const }; 
    case "CHECKED_IN":return { label: "Checked in", variant: "warning" as const }; 
    case "BOOKED": return { label: "Booked", variant: "neutral" as const }; 
    case "CANCELLED": return { label: "Cancelled", variant: "danger" as const }; 
    default: return { label: s, variant: "neutral" as const }; 
  } 
}

export default function PatientHomeScreen({
  onLogout, onBook, onOpenCommunity, onOpenAppointment, onOpenSearch, onOpenMap, onOpenAi
}: {
  onLogout: () => void; 
  onBook: () => void; 
  onOpenCommunity: () => void; 
  onOpenAppointment: (id: number) => void;
  onOpenSearch: () => void;
  onOpenMap: () => void;
  onOpenAi: () => void;
}) {
  const { C, T } = useTheme();
  const [user, setUser] = useState<StoredUser | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/appointments/my?page=1&limit=50`);
      const active = (data.data || []).filter((a: Appointment) => ["BOOKED", "CHECKED_IN", "WAITING", "SERVING"].includes(a.liveStatus));
      
      const withPred = await Promise.all(active.map(async (a: Appointment) => {
        try {
          const { data: pred } = await api.get(`/api/predictions/appointment/${a.id}`);
          return { ...a, predictedMinutes: pred.prediction?.predictedMinutes ?? null };
        } catch { return { ...a, predictedMinutes: null }; }
      }));
      setAppointments(withPred);
    } catch {}
  }, []);

  useEffect(() => { (async () => { setUser(await getUser()); await load(); setLoading(false); })(); }, [load]);
  useEffect(() => { const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);

  async function refresh() { setRefreshing(true); await load(); setRefreshing(false); }
  async function cancelAppointment(id: number) { try { await api.post(`/api/appointments/${id}/cancel`); await load(); } catch (e: any) { alert(e?.response?.data?.error || "Cancel failed"); } }
  function handleLogout() { Alert.alert("Sign Out", "Are you sure you want to sign out?", [{ text: "Cancel", style: "cancel" }, { text: "Sign Out", style: "destructive", onPress: onLogout }]); }

  return (
    <Screen>
      {/* HEADER */}
      <View style={{ backgroundColor: C.surface, paddingTop: S.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: S.lg, minHeight: 44, paddingBottom: S.sm }}>
          <Text style={{ fontSize: 26, fontWeight: "800", letterSpacing: -0.8, color: C.ink }}>
            Wait<Text style={{ color: "#079CFF" }}>Wise</Text>
          </Text>
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: "row", gap: S.md }}>
            <ThemeToggle />
            <Pressable onPress={handleLogout} hitSlop={8}>
              <Ionicons name="log-out-outline" size={26} color={C.ink} />
            </Pressable>
          </View>
        </View>
        
        {/* SEARCH BAR */}
        <Pressable onPress={onOpenSearch} style={{ paddingHorizontal: S.lg, paddingBottom: S.md }}>
          <View style={{ backgroundColor: C.surfaceMuted, flexDirection: "row", alignItems: "center", paddingHorizontal: S.md, height: 40, borderRadius: R.full }}>
            <Ionicons name="search" size={18} color={C.ink3} />
            <Text style={{ color: C.ink3, fontSize: 14, marginLeft: S.sm }}>Search doctors, clinics, or specialties</Text>
          </View>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: S.lg, paddingBottom: 120 + insets.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} />}
      >
        <AnnouncementBanner />
        
        {/* PROFILE AVATAR & GREETING */}
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: S.lg, gap: S.md }}>
          <View style={{ 
            width: 48, height: 48, borderRadius: 24, 
            backgroundColor: C.primaryTint, 
            alignItems: "center", justifyContent: "center",
            overflow: "hidden" 
          }}>
            {(user as any)?.profilePicUrl ? (
              <Image 
                source={{ uri: (user as any).profilePicUrl }} 
                style={{ width: "100%", height: "100%" }} 
              />
            ) : (
              <Text style={{ fontSize: 20, fontWeight: "700", color: C.primaryText }}>
                {user?.name?.charAt(0).toUpperCase() ?? "U"}
              </Text>
            )}
          </View>
          <Text style={[T.h2]}>Hi, {user?.name?.split(" ")[0] ?? "there"}</Text>
        </View>

        {/* QUICK ACTIONS */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: S.sm, marginBottom: S.xl }}>
          <QuickAction icon="add-circle" label="Book Appointment" color={C.primary} onPress={onBook} />
          <QuickAction icon="map" label="Clinic Map" color="#F59E0B" onPress={onOpenMap} />
          <QuickAction icon="chatbubbles" label="Community" color="#8B5CF6" onPress={onOpenCommunity} />
          <QuickAction icon="sparkles" label="Ask AI" color="#10B981" onPress={onOpenAi} />
        </View>

        <Text style={[T.micro, { marginBottom: S.md }]}>Upcoming appointments</Text>

        {loading ? (
          <ActivityIndicator color={C.primary} style={{ marginTop: S.xl }} />
        ) : appointments.length === 0 ? (
          <Card><EmptyState icon="calendar-outline" title="No active appointments" description="Tap Book Appointment to get started." /></Card>
        ) : (
          appointments.map((a) => {
            const st = statusMeta(a.liveStatus);
            const cancellable = ["BOOKED", "CHECKED_IN"].includes(a.liveStatus);
            const isNight = a.shift === "NIGHT";
            
            return (
              <MotiView key={a.id} from={{ opacity: 0, translateY: 8 }} animate={{ opacity: 1, translateY: 0 }} transition={{ type: "timing", duration: 240 }} style={{ marginBottom: S.md }}>
                <Pressable onPress={() => onOpenAppointment(a.id)}>
                  <Card style={{ padding: S.md }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: S.sm }}>
                      <View style={{ flex: 1 }}>
                        <Text style={[T.bodyStrong, { fontSize: 15 }]} numberOfLines={1}>{a.doctor?.name}</Text>
                        <Text style={[T.caption, { marginTop: 2 }]} numberOfLines={1}>{a.clinic?.name}</Text>
                      </View>
                      <Badge label={st.label} variant={st.variant} dot />
                    </View>

                    {/* PROFESSIONAL SHIFT LABEL - Using Icons instead of Emojis */}
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 }}>
                      <Ionicons name={isNight ? "moon-outline" : "sunny-outline"} size={13} color={C.ink3} />
                      <Text style={{ color: C.ink3, fontSize: 11 }}>
                        {isNight ? "Night shift" : "Morning shift"} · {formatMinutes(isNight ? a.doctor?.nightStartMinute : a.doctor?.visitStartMinute)} – {formatMinutes(isNight ? a.doctor?.nightEndMinute : a.doctor?.visitEndMinute)}
                      </Text>
                    </View>

                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: S.md, backgroundColor: C.surfaceMuted, padding: S.sm, borderRadius: R.md }}>
                      <View>
                        <Text style={[T.micro, { fontSize: 10 }]}>Token</Text>
                        <Text style={{ fontSize: 22, fontWeight: "800", color: C.primaryText, fontVariant: ["tabular-nums"] }}>#{a.tokenNumber}</Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={[T.micro, { fontSize: 10 }]}>{a.liveStatus === "SERVING" ? "Your turn" : "Wait"}</Text>
                        <Text style={[T.bodyStrong, { fontSize: 16 }]}>
                          {a.liveStatus === "SERVING" ? "Now" : fmtWait(a.predictedMinutes)}
                        </Text>
                      </View>
                    </View>

                    {cancellable && (
                      <Pressable onPress={() => cancelAppointment(a.id)} style={{ alignSelf: "flex-start", marginTop: S.md }}>
                        <Text style={[T.captionStrong, { color: C.danger }]}>Cancel appointment</Text>
                      </Pressable>
                    )}
                  </Card>
                </Pressable>
              </MotiView>
            );
          })
        )}
      </ScrollView>

      {/* FLOATING AI BUTTON */}
      <Pressable
        onPress={onOpenAi}
        style={({ pressed }) => [{
          position: "absolute", bottom: 80 + insets.bottom, right: S.lg,
          width: 60, height: 60, borderRadius: 30, 
          backgroundColor: C.primary, alignItems: "center", justifyContent: "center",
          shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 5,
          opacity: pressed ? 0.8 : 1,
        }]}
      >
        <Ionicons name="sparkles" size={28} color={C.white} />
      </Pressable>

      {/* BOTTOM TAB BAR */}
      <View style={{
        position: "absolute", bottom: 0, left: 0, right: 0,
        backgroundColor: C.surface, flexDirection: "row",
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border,
        paddingBottom: insets.bottom, height: 60 + insets.bottom,
      }}>
        <TabItem icon="home" label="Home" active={true} onPress={() => {}} />
        <TabItem icon="search" label="Search" active={false} onPress={onOpenSearch} />
        <TabItem icon="chatbubbles" label="Community" active={false} onPress={onOpenCommunity} />
        <TabItem icon="person" label="Profile" active={false} onPress={() => Alert.alert("Profile", "Coming soon!")} />
      </View>
    </Screen>
  );
}

function QuickAction({ icon, label, color, onPress }: { icon: any; label: string; color: string; onPress: () => void }) {
  const { C } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ width: "48.5%", backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: R.lg, padding: S.md, alignItems: "flex-start" }}>
      <View style={{ backgroundColor: color + "15", padding: 8, borderRadius: 12, marginBottom: 8 }}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <Text style={{ fontSize: 13, fontWeight: "600", color: C.ink }}>{label}</Text>
    </Pressable>
  );
}

function TabItem({ icon, label, active, onPress }: { icon: any, label: string, active: boolean, onPress: () => void }) {
  const { C } = useTheme();
  const color = active ? C.primary : C.ink3;
  return (
    <Pressable onPress={onPress} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 4 }}>
      <Ionicons name={icon} size={24} color={color} />
      <Text style={{ fontSize: 11, fontWeight: active ? "700" : "500", color }}>{label}</Text>
    </Pressable>
  );
}

<Button title="Verify Account" onPress={() => navigation.navigate("Verify")} />
