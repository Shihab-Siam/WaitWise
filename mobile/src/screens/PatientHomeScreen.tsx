import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Alert,
  Image,
  TextInput,
  Keyboard,
} from "react-native";
import { MotiView } from "moti";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Badge, Card, EmptyState, ThemeToggle } from "../components/ui";
import { BottomTabBar } from "../components/ui/BottomTabBar";
import { useTheme } from "../ThemeProvider";
import { api } from "../api/client";
import { getPredictionForAppointment, PredictionResult } from "../api/predictions";
import { getUser, StoredUser } from "../store/auth";
import AnnouncementBanner from "../components/common/AnnouncementBanner";
import { S, R } from "../theme";
import { useLanguage } from "../LanguageProvider";

type Appointment = any;

const ACTIVE_STATUSES = [
  "BOOKED",
  "CHECKED_IN",
  "WAITING",
  "SERVING",
  "NOW",
  "PAUSED",
  "DELAYED",
];

function getDhakaDateKey(value: string | Date): string | null {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    return null;
  }

  return `${year}-${month}-${day}`;
}

function formatMinutes(m: number) {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;

  return `${h12}:${mm.toString().padStart(2, "0")} ${ampm}`;
}

function appointmentCountdown(value: string | Date): string | null {
  const target = new Date(value);
  const now = new Date();
  if (Number.isNaN(target.getTime()) || target.getTime() <= now.getTime()) return null;
  const targetKey = getDhakaDateKey(target);
  const todayKey = getDhakaDateKey(now);
  if (targetKey && todayKey && targetKey !== todayKey) {
    const targetDay = Date.parse(`${targetKey}T00:00:00Z`);
    const todayDay = Date.parse(`${todayKey}T00:00:00Z`);
    const days = Math.max(1, Math.round((targetDay - todayDay) / 86400000));
    return `${days} ${days === 1 ? "day" : "days"} left`;
  }
  const minutes = Math.max(1, Math.ceil((target.getTime() - now.getTime()) / 60000));
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours ? `${hours}h ${remaining}m` : `${remaining}m`;
}

function fmtWait(m: number | null | undefined): string {
  if (m == null) return "—";
  if (m <= 0) return "Now";

  if (m >= 1440) {
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    return h ? `${d}d ${h}h` : `${d}d`;
  }

  if (m >= 60) {
    const h = Math.floor(m / 60);
    const mm = m % 60;
    return mm ? `${h}h ${mm}m` : `${h}h`;
  }

  return `${m}m`;
}

export default function PatientHomeScreen({
  navigation,
  onLogout,
  onBook,
  onOpenCommunity,
  onOpenAppointment,
  onOpenSearch,
  onOpenMap,
  onOpenAi,
}: any) {
  const { t } = useLanguage();
  const { C, T } = useTheme();

  const [user, setUser] = useState<StoredUser | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mlPredictions, setMlPredictions] = useState<Record<number, PredictionResult["prediction"]>>({});
  const predictionRequestedAt = useRef<Record<number, number>>({});
  const insets = useSafeAreaInsets();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{
    doctors: any[];
    clinics: any[];
  }>({ doctors: [], clinics: [] });
  const [isSearching, setIsSearching] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(
        `/api/appointments/my?page=1&limit=50`
      );

      // Compare appointment dates using Bangladesh calendar dates.
      const todayKey = getDhakaDateKey(new Date());

      if (!todayKey) {
        console.error("Could not determine today's Bangladesh date.");
        return;
      }

      // Keep active appointments scheduled for today or a future date.
      // Past appointments and inactive statuses are excluded.
      const active = (data.data || []).filter((a: Appointment) => {
        const appointmentDateKey = getDhakaDateKey(a.appointmentDate);

        if (!appointmentDateKey) {
          return false;
        }

        if (appointmentDateKey < todayKey) {
          return false;
        }

        return ACTIVE_STATUSES.includes(a.liveStatus);
      });

      // Queue estimates come from the live queue engine. Before the selected
      // appointment time, the card shows a countdown to that slot instead.
      setAppointments(active.map((a: Appointment) => ({
        ...a, predictedMinutes: a.estimatedWaitMinutes ?? null,
      })));

      // Request experimental ML estimates only for today's active appointments.
      // A 30-second per-appointment cooldown prevents the 5-second queue refresh
      // from repeatedly calling the inference service.
      const nowMs = Date.now();
      const todayAppointments = active.filter((a: Appointment) =>
        getDhakaDateKey(a.appointmentDate) === todayKey
      );
      for (const appointment of todayAppointments) {
        const lastRequested = predictionRequestedAt.current[appointment.id] ?? 0;
        if (nowMs - lastRequested < 30000) continue;
        predictionRequestedAt.current[appointment.id] = nowMs;
        getPredictionForAppointment(Number(appointment.id))
          .then((result) => {
            setMlPredictions((previous) => ({
              ...previous,
              [appointment.id]: result.prediction,
            }));
          })
          .catch((error) => {
            console.warn("Could not load experimental wait prediction:", error?.message ?? error);
          });
      }
    } catch (error) {
      console.error("Failed to load patient appointments:", error);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setUser(await getUser());
      await load();
      setLoading(false);
    })();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults({ doctors: [], clinics: [] });
      return;
    }

    const delay = setTimeout(async () => {
      setIsSearching(true);

      try {
        const [docRes, clinRes] = await Promise.all([
          api.get(
            `/api/search/doctors?q=${encodeURIComponent(searchQuery)}`
          ),
          api.get(
            `/api/search/clinics?q=${encodeURIComponent(searchQuery)}`
          ),
        ]);

        setSearchResults({
          doctors: docRes.data.data || [],
          clinics: clinRes.data.data || [],
        });
      } catch (err) {
        console.log("Search error", err);
      } finally {
        setIsSearching(false);
      }
    }, 400);

    return () => clearTimeout(delay);
  }, [searchQuery]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function confirmCancelAppointment(id: number) {
    Alert.alert(
      "Cancel this appointment?",
      "Your time slot will be released and may become available to another patient.",
      [
        { text: "Keep appointment", style: "cancel" },
        { text: "Cancel appointment", style: "destructive", onPress: async () => {
          try { await api.post(`/api/appointments/${id}/cancel`); await load(); }
          catch (e: any) { Alert.alert("Cancellation failed", e?.response?.data?.error || "Please try again."); }
        } },
      ]
    );
  }

  function handleLogout() {
    Alert.alert(
      t("signOut"),
      t("signOutConfirm"),
      [
        { text: t("no"), style: "cancel" },
        {
          text: t("yes"),
          style: "destructive",
          onPress: onLogout,
        },
      ]
    );
  }

  const getStatusMeta = (s: string) => {
    switch (s) {
      case "COMPLETED":
        return { label: t("completed"), variant: "success" as const };
      case "SERVING":
        return { label: "Being served", variant: "primary" as const };
      case "NOW":
        return { label: "NOW", variant: "success" as const };
      case "PAUSED":
        return { label: "Paused", variant: "danger" as const };
      case "DELAYED":
        return { label: "Delayed", variant: "warning" as const };
      case "WAITING":
        return { label: t("waiting"), variant: "warning" as const };
      case "CHECKED_IN":
        return { label: t("checkedIn"), variant: "warning" as const };
      case "BOOKED":
        return { label: t("booked"), variant: "neutral" as const };
      case "CANCELLED":
        return { label: t("cancelled"), variant: "danger" as const };
      default:
        return { label: s, variant: "neutral" as const };
    }
  };

  return (
    <Screen>
      {/* HEADER */}
      <View
        style={{
          backgroundColor: C.surface,
          paddingTop: S.sm,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: C.border,
          zIndex: 50,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: S.lg,
            minHeight: 44,
            paddingBottom: S.sm,
          }}
        >
          <Text
            style={{
              fontSize: 26,
              fontWeight: "800",
              letterSpacing: -0.8,
              color: C.ink,
            }}
          >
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
        <View
          style={{
            paddingHorizontal: S.lg,
            paddingBottom: S.md,
            zIndex: 60,
          }}
        >
          <View
            style={{
              backgroundColor: C.surfaceMuted,
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: S.md,
              height: 44,
              borderRadius: R.full,
            }}
          >
            <Ionicons name="search" size={20} color={C.ink3} />

            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t("search") + " doctors, clinics..."}
              placeholderTextColor={C.ink3}
              style={{
                flex: 1,
                marginLeft: S.sm,
                color: C.ink,
                fontSize: 15,
              }}
              returnKeyType="search"
            />

            {searchQuery.length > 0 && (
              <Pressable
                onPress={() => {
                  setSearchQuery("");
                  Keyboard.dismiss();
                }}
              >
                <Ionicons name="close-circle" size={20} color={C.ink3} />
              </Pressable>
            )}
          </View>
        </View>

        {/* LIVE SEARCH DROPDOWN RESULTS */}
        {searchQuery.trim().length > 0 && (
          <View
            style={{
              position: "absolute",
              top: 100,
              left: S.lg,
              right: S.lg,
              backgroundColor: C.surface,
              borderRadius: R.lg,
              borderWidth: 1,
              borderColor: C.border,
              elevation: 10,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.1,
              shadowRadius: 8,
              maxHeight: 300,
              zIndex: 100,
            }}
          >
            {isSearching ? (
              <ActivityIndicator color={C.primary} style={{ padding: S.lg }} />
            ) : searchResults.doctors.length === 0 &&
              searchResults.clinics.length === 0 ? (
              <Text
                style={[
                  T.caption,
                  { padding: S.lg, textAlign: "center" },
                ]}
              >
                {t("noResults")}
              </Text>
            ) : (
              <ScrollView keyboardShouldPersistTaps="handled">
                {searchResults.doctors.map((d) => (
                  <Pressable
                    key={`doc-${d.id}`}
                    onPress={() => {
                      Keyboard.dismiss();
                      setSearchQuery("");
                      onOpenSearch();
                    }}
                    style={{
                      padding: S.md,
                      borderBottomWidth: 1,
                      borderBottomColor: C.border,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: S.sm,
                    }}
                  >
                    <Ionicons
                      name="medkit-outline"
                      size={20}
                      color={C.primary}
                    />

                    <View>
                      <Text style={T.bodyStrong}>{d.name}</Text>
                      <Text style={T.caption}>{d.specialization}</Text>
                    </View>
                  </Pressable>
                ))}

                {searchResults.clinics.map((c) => (
                  <Pressable
                    key={`clin-${c.id}`}
                    onPress={() => {
                      Keyboard.dismiss();
                      setSearchQuery("");
                      onOpenSearch();
                    }}
                    style={{
                      padding: S.md,
                      borderBottomWidth: 1,
                      borderBottomColor: C.border,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: S.sm,
                    }}
                  >
                    <Ionicons
                      name="business-outline"
                      size={20}
                      color="#F59E0B"
                    />

                    <View>
                      <Text style={T.bodyStrong}>{c.name}</Text>
                      <Text style={T.caption}>{c.address}</Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        )}
      </View>

      <ScrollView
        contentContainerStyle={{
          padding: S.lg,
          paddingBottom: 120 + insets.bottom,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={C.primary}
          />
        }
      >
        <AnnouncementBanner />

        {/* PROFILE AVATAR & GREETING */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: S.lg,
            gap: S.md,
          }}
        >
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: C.primaryTint,
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            {(user as any)?.profilePicUrl ? (
              <Image
                source={{ uri: (user as any).profilePicUrl }}
                style={{ width: "100%", height: "100%" }}
              />
            ) : (
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "700",
                  color: C.primaryText,
                }}
              >
                {user?.name?.charAt(0).toUpperCase() ?? "U"}
              </Text>
            )}
          </View>

          <Text style={[T.h2]}>
            {t("greeting", {
              name: user?.name?.split(" ")[0] ?? "there",
            })}
          </Text>
        </View>

        {/* QUICK ACTIONS */}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: S.sm,
            marginBottom: S.xl,
          }}
        >
          <QuickAction
            icon="add-circle"
            label={t("book")}
            color={C.primary}
            onPress={onBook}
          />
          <QuickAction
            icon="map"
            label={t("map")}
            color="#F59E0B"
            onPress={onOpenMap}
          />
          <QuickAction
            icon="chatbubbles"
            label={t("community")}
            color="#8B5CF6"
            onPress={onOpenCommunity}
          />
          <QuickAction
            icon="sparkles"
            label={t("askAI")}
            color="#10B981"
            onPress={onOpenAi}
          />
        </View>

        <Text style={[T.micro, { marginBottom: S.md }]}>
          {t("upcoming")}
        </Text>

        {loading ? (
          <ActivityIndicator color={C.primary} style={{ marginTop: S.xl }} />
        ) : appointments.length === 0 ? (
          <Card>
            <EmptyState
              icon="calendar-outline"
              title={t("noAppts")}
              description={t("book")}
            />
          </Card>
        ) : (
          appointments.map((a) => {
            const st = getStatusMeta(a.liveStatus);
            const cancellable = ["BOOKED", "CHECKED_IN", "WAITING"].includes(a.status);
            const countdown = appointmentCountdown(a.appointmentDate);
            const isNight = a.shift === "NIGHT";

            return (
              <MotiView
                key={a.id}
                from={{ opacity: 0, translateY: 8 }}
                animate={{ opacity: 1, translateY: 0 }}
                transition={{ type: "timing", duration: 240 }}
                style={{ marginBottom: S.md }}
              >
                <View>
                  <Pressable onPress={() => onOpenAppointment(a.id)}>
                  <Card style={{ padding: S.md }}>
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: S.sm,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[T.bodyStrong, { fontSize: 15 }]}
                          numberOfLines={1}
                        >
                          {a.doctor?.name}
                        </Text>

                        <Text
                          style={[T.caption, { marginTop: 2 }]}
                          numberOfLines={1}
                        >
                          {a.clinic?.name}
                        </Text>
                      </View>

                      <Badge label={st.label} variant={st.variant} dot />
                    </View>

                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        marginTop: 6,
                      }}
                    >
                      <Ionicons
                        name={isNight ? "moon-outline" : "sunny-outline"}
                        size={13}
                        color={C.ink3}
                      />

                      <Text style={{ color: C.ink3, fontSize: 11 }}>
                        {isNight ? t("nightShift") : t("morningShift")} ·{" "}
                        {formatMinutes(
                          isNight
                            ? a.doctor?.nightStartMinute
                            : a.doctor?.visitStartMinute
                        )}{" "}
                        –{" "}
                        {formatMinutes(
                          isNight
                            ? a.doctor?.nightEndMinute
                            : a.doctor?.visitEndMinute
                        )}
                      </Text>
                    </View>

                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "flex-end",
                        marginTop: S.md,
                        backgroundColor: C.surfaceMuted,
                        padding: S.sm,
                        borderRadius: R.md,
                      }}
                    >
                      <View>
                        <Text style={[T.micro, { fontSize: 10 }]}>
                          {t("token")}
                        </Text>

                        <Text
                          style={{
                            fontSize: 22,
                            fontWeight: "800",
                            color: C.primaryText,
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          #{a.tokenNumber}
                        </Text>
                      </View>

                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={[T.micro, { fontSize: 10 }]}>
                          {countdown ? "APPOINTMENT IN" : (["SERVING", "NOW"].includes(a.liveStatus) ? t("yourTurn") : t("wait"))}
                        </Text>

                        <Text style={[T.bodyStrong, { fontSize: 16 }]}>
                          {countdown ?? (["SERVING", "NOW"].includes(a.liveStatus) ? t("now") : fmtWait(mlPredictions[a.id]?.predictedMinutes ?? a.estimatedWaitMinutes ?? a.predictedMinutes))}
                        </Text>
                        {!countdown && mlPredictions[a.id] && (
                          <Text style={[T.caption, { color: C.ink3, fontSize: 10, maxWidth: 190, textAlign: "right" }]}>
                            {mlPredictions[a.id]?.source === "TENSORFLOW_LITE_SIMULATED"
                              ? "Experimental ML estimate · simulated data"
                              : "Queue-engine estimate"}
                          </Text>
                        )}
                      </View>
                    </View>

                  </Card>
                  </Pressable>
                  {cancellable && (
                    <Pressable
                      onPress={() => confirmCancelAppointment(a.id)}
                      accessibilityRole="button"
                      accessibilityLabel="Cancel appointment"
                      style={({ pressed }) => ({
                        marginTop: S.sm, minHeight: 44, borderRadius: R.md,
                        borderWidth: 1, borderColor: C.danger + "66",
                        backgroundColor: pressed ? C.danger + "20" : C.danger + "0D",
                        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: S.sm,
                      })}
                    >
                      <Ionicons name="close-circle-outline" size={17} color={C.danger} />
                      <Text style={[T.captionStrong, { color: C.danger, fontWeight: "700" }]}>Cancel appointment</Text>
                    </Pressable>
                  )}
                </View>
              </MotiView>
            );
          })
        )}
      </ScrollView>

      <BottomTabBar currentTab="Home" navigation={navigation} />
    </Screen>
  );
}

function QuickAction({
  icon,
  label,
  color,
  onPress,
}: {
  icon: any;
  label: string;
  color: string;
  onPress: () => void;
}) {
  const { C } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={{
        width: "48.5%",
        backgroundColor: C.surface,
        borderWidth: 1,
        borderColor: C.border,
        borderRadius: R.lg,
        padding: S.md,
        alignItems: "flex-start",
      }}
    >
      <View
        style={{
          backgroundColor: color + "15",
          padding: 8,
          borderRadius: 12,
          marginBottom: 8,
        }}
      >
        <Ionicons name={icon} size={22} color={color} />
      </View>

      <Text style={{ fontSize: 13, fontWeight: "600", color: C.ink }}>
        {label}
      </Text>
    </Pressable>
  );
}
