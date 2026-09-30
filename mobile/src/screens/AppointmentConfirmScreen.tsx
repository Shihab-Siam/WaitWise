import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { MotiView } from "moti";
import { api } from "../api/client";

export default function AppointmentConfirmScreen({
  appointmentId,
  onViewQueue,
  onDone,
}: {
  appointmentId: number;
  onViewQueue: (doctorId: number) => void;
  onDone: () => void;
}) {
  const [appointment, setAppointment] = useState<any>(null);
  const [prediction, setPrediction] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/api/appointments/${appointmentId}`);
        setAppointment(data.appointment);

        const { data: pred } = await api.get(
          `/api/predictions/appointment/${appointmentId}`
        );
        setPrediction(pred);
      } catch (err) {
        console.log("Failed to load appointment:", err);
      }
      setLoading(false);
    })();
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

  const conf = prediction?.prediction
    ? (() => {
        const c = prediction.prediction.confidence;
        if (c >= 0.75) return { bg: "#DCFCE7", fg: "#166534", label: "Usually accurate", dot: "🟢" };
        if (c >= 0.45) return { bg: "#FEF3C7", fg: "#92400E", label: "Limited data", dot: "🟡" };
        return { bg: "#FEE2E2", fg: "#991B1B", label: "Early estimate", dot: "🔴" };
      })()
    : null;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={{ padding: 24, backgroundColor: "#16A34A", alignItems: "center" }}>
        <Text style={{ fontSize: 48 }}>✅</Text>
        <Text style={{ color: "white", fontSize: 20, fontWeight: "700", marginTop: 8 }}>
          Appointment Confirmed
        </Text>
      </View>

      <View style={{ padding: 16 }}>
        {/* Token card */}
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
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase" }}>
            Your Token
          </Text>
          <Text style={{ fontSize: 64, fontWeight: "700", color: "#2563EB", marginVertical: 8 }}>
            #{appointment.tokenNumber}
          </Text>
          <Text style={{ color: "#6B7280", fontSize: 13 }}>
            {new Date(appointment.appointmentDate).toLocaleString()}
          </Text>
        </MotiView>

        {/* Prediction card */}
        {prediction?.prediction && conf ? (
          <MotiView
            from={{ opacity: 0, translateY: 20 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 400, delay: 150 }}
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
              ⏱ Your estimated wait
            </Text>

            <View style={{ flexDirection: "row", alignItems: "baseline", marginTop: 4 }}>
              <Text style={{ fontSize: 40, fontWeight: "700", color: "#111827" }}>
                ~{prediction.prediction.predictedMinutes}
              </Text>
              <Text style={{ fontSize: 18, color: "#6B7280", marginLeft: 6 }}>min</Text>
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

            <Text style={{ fontSize: 11, color: "#9CA3AF", marginTop: 12 }}>
              You are #{prediction.position} of {prediction.totalForDay} today ·{" "}
              {prediction.prediction.peopleAhead} ahead of you
            </Text>

            {prediction.prediction.basedOnSamples > 0 && (
              <Text style={{ fontSize: 11, color: "#9CA3AF", marginTop: 4 }}>
                Based on {prediction.prediction.basedOnSamples} recent visits · Avg{" "}
                {prediction.prediction.avgServiceMinutes} min
              </Text>
            )}
          </MotiView>
        ) : (
          <View
            style={{
              backgroundColor: "white",
              padding: 20,
              borderRadius: 12,
              marginBottom: 16,
            }}
          >
            <Text style={{ color: "#6B7280" }}>
              Prediction will appear once you're added to the queue.
            </Text>
          </View>
        )}

        <Pressable
          onPress={() => appointment?.doctor && onViewQueue(appointment.doctor.id)}
          style={{
            backgroundColor: "#2563EB",
            padding: 16,
            borderRadius: 12,
            alignItems: "center",
            marginBottom: 10,
          }}
        >
          <Text style={{ color: "white", fontWeight: "700", fontSize: 16 }}>
            📊 View Live Queue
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
