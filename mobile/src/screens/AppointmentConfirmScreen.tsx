import { useEffect, useState } from "react";
import { View, Text, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MotiView } from "moti";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Button, Badge, Card, LoadingScreen } from "../components/ui";
import { useTheme } from "../ThemeProvider";
import { api } from "../api/client";
import { S, R } from "../theme";
import { LinearGradient } from "expo-linear-gradient";
import { useLanguage } from "../LanguageProvider";

function formatMinutes(m: number) {
  const h = Math.floor(m / 60), mm = m % 60, ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${mm.toString().padStart(2, "0")} ${ampm}`;
}
function formatDelay(sec: number | null | undefined) {
  if (sec == null) return "—";
  if (sec <= 0) return "Now";
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
function confMeta(c: number) {
  if (c >= 0.75) return { label: "Usually accurate", variant: "success" as const };
  if (c >= 0.45) return { label: "Limited data", variant: "warning" as const };
  return { label: "Early estimate", variant: "danger" as const };
}

export default function AppointmentConfirmScreen({
  appointmentId, onViewQueue, onDone, onOpenAi,
}: {
  appointmentId: number; onViewQueue: (doctorId: number) => void; onDone: () => void; onOpenAi: () => void;
}) {
  const { t } = useLanguage();
  const { C, T } = useTheme();
  const [appointment, setAppointment] = useState<any>(null);
  const [prediction, setPrediction] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const insets = useSafeAreaInsets();

  async function load() {
    try {
      const { data } = await api.get(`/api/appointments/my?limit=50`);
      const appt = (data.data || []).find((a: any) => a.id === appointmentId);
      if (appt) setAppointment(appt);
      const { data: pred } = await api.get(`/api/predictions/appointment/${appointmentId}`);
      setPrediction(pred);
    } catch {}
  }
  useEffect(() => { (async () => { await load(); setLoading(false); })(); }, [appointmentId]);
  useEffect(() => { const t = setInterval(load, 5000); return () => clearInterval(t); }, [appointmentId]);

  if (loading) return <LoadingScreen />;
  if (!appointment) return <Screen><View style={{ flex: 1, justifyContent: "center", padding: S.xxl }}><Text style={T.h2}>Appointment not found</Text></View></Screen>;

  const conf = prediction?.prediction ? confMeta(prediction.prediction.confidence) : null;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingTop: S.lg, paddingBottom: insets.bottom + S.xxl }}>
        <MotiView from={{ opacity: 0, translateY: 8 }} animate={{ opacity: 1, translateY: 0 }} transition={{ type: "timing", duration: 320 }} style={{ alignItems: "center", marginBottom: S.xl }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.successTint, alignItems: "center", justifyContent: "center", marginBottom: S.md }}>
            <Ionicons name="checkmark" size={26} color={C.success} />
          </View>
          <Text style={T.h1}>{t("appointmentConfirmed")}</Text>
          <Text style={[T.caption, { marginTop: 4 }]}>{appointment.clinic?.name}</Text>
        </MotiView>

        {/* Hero token card — solid brand blue, white numerals */}

	<LinearGradient
	  colors={["#00E5FF", "#0055FF"]} // The logo's exact colors
	  start={{ x: 0, y: 0 }}
	  end={{ x: 1, y: 1 }}
	  style={{
	    borderRadius: R.xl,
	    paddingVertical: S.xxl + 8,
	    paddingHorizontal: S.xl,
	    alignItems: "center",
	    marginBottom: S.md,
	  }}
	>
	  <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 11, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase" }}>
	    {t("yourToken")}
	  </Text>
	  <Text style={{
	    color: "#FFFFFF",
	    fontSize: 76, lineHeight: 84, fontWeight: "800",
	    letterSpacing: -2.4, fontVariant: ["tabular-nums"],
	    marginTop: 4,
	  }}>
	    #{appointment.tokenNumber}
	  </Text>
          <Text style={{ color: "rgba(255,255,255,0.94)", fontWeight: "600", fontSize: 16, marginTop: 4 }}>
            {appointment.doctor?.name}
          </Text>
          <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 12, marginTop: 2 }}>
            Room {appointment.doctor?.roomNumber} · ৳{appointment.doctor?.serviceCharge}
          </Text>
          {(() => {
            const isNight = appointment?.shift === "NIGHT";
            const start = isNight ? appointment?.doctor?.nightStartMinute : appointment?.doctor?.visitStartMinute;
            const end = isNight ? appointment?.doctor?.nightEndMinute : appointment?.doctor?.visitEndMinute;
            if (start == null || end == null) return null;
            return (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: S.md, backgroundColor: "rgba(255,255,255,0.14)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
                <Ionicons name={isNight ? "moon-outline" : "sunny-outline"} size={13} color={C.onPrimary} />
                <Text style={{ color: C.onPrimary, fontSize: 12, fontWeight: "600" }}>
                  {isNight ? "Night" : "Morning"} · {formatMinutes(start)} – {formatMinutes(end)}
                </Text>
              </View>
            );
          })()}
        </LinearGradient>

        <Card style={{ marginBottom: S.md }}>
          <Text style={T.micro}>{t("status")}</Text>
          <Text style={[T.h2, { color: C.primaryText, marginTop: 4 }]}>
            {appointment.liveStatus || appointment.status}
          </Text>
          <Text style={[T.caption, { marginTop: 4 }]}>{t("delay")} · {formatDelay(appointment.delaySeconds)}</Text>
          {appointment.position && appointment.totalForDay && (
            <Text style={[T.caption, { marginTop: 2 }]}>Position {appointment.position} of {appointment.totalForDay} today</Text>
          )}
        </Card>

        {prediction?.prediction && conf && (
          <Card style={{ marginBottom: S.md }}>
            <Text style={T.micro}>{t("estimatedWait")}</Text>
            <Text style={[T.display, { marginTop: 4 }]}>
              {prediction.prediction.predictedMinutes >= 60
                ? `${Math.floor(prediction.prediction.predictedMinutes / 60)}h ${prediction.prediction.predictedMinutes % 60}m`
                : `~${prediction.prediction.predictedMinutes} min`}
            </Text>
            <Text style={[T.caption, { marginTop: 4, marginBottom: S.md }]}>
              {t("range")}: {prediction.prediction.predictedRangeMinutes[0]}–{prediction.prediction.predictedRangeMinutes[1]} min
            </Text>
            <Badge label={`${Math.round(prediction.prediction.confidence * 100)}% ${t("confidence")} · ${conf.label}`} variant={conf.variant} dot />
          </Card>
        )}

        <Button title={t("viewLiveQueue")} icon="pulse" onPress={() => appointment?.doctor?.id && onViewQueue(appointment.doctor.id)} style={{ marginBottom: S.sm }} />
        <Button title="Ask should I go now?" icon="sparkles-outline" onPress={onOpenAi} style={{ marginBottom: S.sm }} />
        <Button title={t("backToHome")} variant="secondary" onPress={onDone} />
      </ScrollView>
    </Screen>
  );
}
