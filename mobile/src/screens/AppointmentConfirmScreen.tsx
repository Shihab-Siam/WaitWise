import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { MotiView } from "moti";
import { api } from "../api/client";

function formatMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

function formatDelay(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  if (seconds <= 0) return "Now";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function confColor(c: number) {
  if (c >= 0.75) return { bg: "#DCFCE7", fg: "#166534", label: "Usually accurate", dot: "🟢" };
  if (c >= 0.45) return { bg: "#FEF3C7", fg: "#92400E", label: "Limited data", dot: "🟡" };
  return { bg: "#FEE2E2", fg: "#991B1B", label: "Early estimate", dot: "🔴" };
}

export default function AppointmentConfirmScreen({
  appointmentId,
  onViewQueue,
  onDone,
  onOpenAi,
}: {
  appointmentId: number;
  onViewQueue: (doctorId: number) => void;
  onDone: () => void;
  onOpenAi: () => void;
}) {
  const [appointment, setAppointment] = useState<any>(null);
  const [prediction, setPrediction] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const { data } = await api.get(`/api/appointments/my?limit=50`);
      const appt = (data.data || []).find((a: any) => a.id === appointmentId);
      if (appt) setAppointment(appt);

      const { data: pred } = await api.get(`/api/predictions/appointment/${appointmentId}`);
      setPrediction(pred);
    } catch (err) {
      console.log("[confirm] load err", err);
    }
  }

  useEffect(() => {
    (async () => {
      await load();
      setLoading(false);
    })();
  }, [appointmentId]);

  useEffect(() => {
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [appointmentId]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!appointment) {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
        <Text>Appointment not found.</Text>
      </View>
    );
  }

  const conf = prediction?.prediction ? confColor(prediction.prediction.confidence) : null;

  return (
    <ScrollView
       style={{ flex: 1, backgroundColor: "#F9FAFB" }}
       contentContainerStyle={{ paddingBottom: 60 }}
    >
      <View style={{ padding: 24, paddingTop: 60, backgroundColor: "#16A34A", alignItems: "center" }}>
        <Text style={{ fontSize: 48 }}>✅</Text>
        <Text style={{ color: "white", fontSize: 20, fontWeight: "700", marginTop: 8 }}>
          Appointment Confirmed
        </Text>
      </View>

      <View style={{ padding: 16 }}>
        <MotiView
          from={{ opacity: 0, translateY: 20 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: "timing", duration: 400 }}
          style={{
            backgroundColor: "white",
            padding: 24,
            borderRadius: 16,
            alignItems: "center",
            marginBottom: 16,
          }}
        >
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>Your Token</Text>
          <Text style={{ fontSize: 64, fontWeight: "700", color: "#2563EB", marginVertical: 8 }}>
            #{appointment.tokenNumber}
          </Text>
          <Text style={{ color: "#6B7280", fontSize: 13, marginBottom: 4 }}>
            {appointment.clinic?.name}
          </Text>
          <Text style={{ fontWeight: "700", fontSize: 15 }}>{appointment.doctor?.name}</Text>
          <Text style={{ color: "#2563EB", fontSize: 12 }}>
            Room {appointment.doctor?.roomNumber} · ৳{appointment.doctor?.serviceCharge}
          </Text>
	{(() => {
	  const isNight = appointment?.shift === "NIGHT";
	  const start = isNight
	    ? appointment?.doctor?.nightStartMinute ?? null
	    : appointment?.doctor?.visitStartMinute ?? null;
	  const end = isNight
	    ? appointment?.doctor?.nightEndMinute ?? null
	    : appointment?.doctor?.visitEndMinute ?? null;
	
	  if (start == null || end == null) return null;

	  return (
	    <Text style={{ color: "#6B7280", fontSize: 13, marginTop: 4 }}>
	      {isNight ? "🌙 Night shift" : "☀️ Morning shift"} ·{" "}
	      {formatMinutes(start)} – {formatMinutes(end)}
	    </Text>
	  );
	})()}
        </MotiView>

        {/* Live status */}
        <View style={{ backgroundColor: "white", padding: 20, borderRadius: 12, marginBottom: 16 }}>
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>Status</Text>
          <Text style={{ fontSize: 24, fontWeight: "700", color: "#2563EB", marginVertical: 4 }}>
            {appointment.liveStatus || appointment.status}
          </Text>
          <Text style={{ fontSize: 12, color: "#6B7280" }}>
            Delay: {formatDelay(appointment.delaySeconds)}
          </Text>
          {appointment.position && appointment.totalForDay && (
            <Text style={{ fontSize: 12, color: "#6B7280", marginTop: 4 }}>
              Position {appointment.position} of {appointment.totalForDay} today
            </Text>
          )}
        </View>

        {/* Prediction */}
        {prediction?.prediction && conf && (
          <View
            style={{
              backgroundColor: "white",
              padding: 20,
              borderRadius: 12,
              marginBottom: 16,
              borderLeftWidth: 4,
              borderLeftColor: conf.fg,
            }}
          >
            <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>
              ⏱ Estimated wait
            </Text>
            <View style={{ flexDirection: "row", alignItems: "baseline", marginTop: 4 }}>
	    <Text style={{ fontSize: 40, fontWeight: "700", color: "#111827" }}>
	       {prediction.prediction.predictedMinutes >= 60
	          ? `${Math.floor(prediction.prediction.predictedMinutes / 60)}h ${prediction.prediction.predictedMinutes % 60}m`
	          : `~${prediction.prediction.predictedMinutes} min`}
	    </Text>
            </View>
            <Text style={{ fontSize: 13, color: "#6B7280", marginBottom: 12 }}>
              Range: {prediction.prediction.predictedRangeMinutes[0]}–
              {prediction.prediction.predictedRangeMinutes[1]} min
            </Text>
            <View
              style={{
                backgroundColor: conf.bg,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 8,
                alignSelf: "flex-start",
              }}
            >
              <Text style={{ color: conf.fg, fontWeight: "600", fontSize: 12 }}>
                {conf.dot} {Math.round(prediction.prediction.confidence * 100)}% confidence — {conf.label}
              </Text>
            </View>
          </View>
        )}

        <Pressable
          onPress={() => {
            console.log("[queue] tap", JSON.stringify({
              hasAppt: !!appointment,
              hasDoctor: !!appointment?.doctor,
              doctorId: appointment?.doctor?.id,
            }));
            if (appointment?.doctor?.id) {
              onViewQueue(appointment.doctor.id);
            } else {
              alert("Doctor info missing — try reloading");
            }
          }}
          style={{
            backgroundColor: "#2563EB",
            padding: 16,
            borderRadius: 12,
            alignItems: "center",
            marginBottom: 10,
          }}
        >
          <Text style={{ color: "white", fontWeight: "700", fontSize: 16 }}>📊 View Live Queue</Text>
        </Pressable>

	<Pressable
	  onPress={onOpenAi}
	  style={{
	    backgroundColor: "#7C3AED",
	    padding: 16,
	    borderRadius: 12,
	    alignItems: "center",
	    marginBottom: 10,
	  }}
	>
	  <Text style={{ color: "white", fontWeight: "700", fontSize: 16 }}>
	    🤖 Ask Should I Go Now?
	  </Text>
	</Pressable>

        <Pressable
          onPress={onDone}
          style={{
            backgroundColor: "white",
            borderWidth: 1,
            borderColor: "#E5E7EB",
            padding: 16,
            borderRadius: 12,
            alignItems: "center",
          }}
        >
          <Text style={{ fontWeight: "600", color: "#374151" }}>Back to Home</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
