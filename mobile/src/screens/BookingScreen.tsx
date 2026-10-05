import { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  TextInput,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { api } from "../api/client";

const TIME_SLOTS = [
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "12:00", "12:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00",
];

export default function BookingScreen({
  clinicId,
  doctorId,
  onBack,
  onBooked,
}: {
  clinicId?: number;
  doctorId?: number;
  onBack: () => void;
  onBooked: (appointmentId: number) => void;
}) {
  const [symptoms, setSymptoms] = useState("");
  const [notes, setNotes] = useState("");
  const [clinic, setClinic] = useState<any>(null);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [selectedDoctor, setSelectedDoctor] = useState<any>(null);
  const [date, setDate] = useState(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const [timeSlot, setTimeSlot] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        let resolvedClinicId = clinicId;
        let resolvedDoctor: any = null;

        if (doctorId && !clinicId) {
          const { data: docData } = await api.get(`/api/search/doctors?q=`);
          resolvedDoctor = (docData.data || []).find((d: any) => d.id === doctorId);
          if (resolvedDoctor) resolvedClinicId = resolvedDoctor.clinicId;
          setSelectedDoctor(resolvedDoctor);
        }

        if (resolvedClinicId) {
          const { data: clinicData } = await api.get(`/api/clinics/${resolvedClinicId}`);
          setClinic(clinicData.clinic);

          const { data: docs } = await api.get(`/api/clinics/${resolvedClinicId}/doctors`);
          setDoctors(docs.data || []);

          if (doctorId && !resolvedDoctor) {
            const d = (docs.data || []).find((x: any) => x.id === doctorId);
            if (d) setSelectedDoctor(d);
          }
        }
      } catch (err: any) {
        Alert.alert("Load failed", err?.response?.data?.error || err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [clinicId, doctorId]);

  async function confirm() {
    if (!clinic || !selectedDoctor) {
      Alert.alert("Please select a doctor");
      return;
    }
    if (!timeSlot) {
      Alert.alert("Please pick a time slot");
      return;
    }

    setBooking(true);
    try {
      const [h, m] = timeSlot.split(":").map(Number);
      const apptDate = new Date(date);
      apptDate.setHours(h, m, 0, 0);

      const { data } = await api.post("/api/appointments", {
        doctorId: selectedDoctor.id,
        clinicId: clinic.id,
        appointmentDate: apptDate.toISOString(),
      });
      onBooked(data.appointment.id);
    } catch (err: any) {
      Alert.alert("Booking failed", err?.response?.data?.error || err.message);
    } finally {
      setBooking(false);
    }
  }

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#F9FAFB" }}
      contentContainerStyle={{ paddingBottom: 80 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ padding: 16, paddingTop: 50, backgroundColor: "#2563EB" }}>
        <Pressable onPress={onBack}>
          <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
        </Pressable>
        <Text style={{ color: "white", fontSize: 22, fontWeight: "700", marginTop: 8 }}>
          Confirm Booking
        </Text>
      </View>

      <View style={{ padding: 16 }}>
        {clinic && (
          <View style={{ backgroundColor: "white", padding: 16, borderRadius: 12, marginBottom: 16 }}>
            <Text style={{ color: "#6B7280", fontSize: 12 }}>CLINIC</Text>
            <Text style={{ fontWeight: "700", fontSize: 16, marginTop: 2 }}>{clinic.name}</Text>
            <Text style={{ color: "#6B7280", fontSize: 13, marginTop: 2 }}>{clinic.address}</Text>
          </View>
        )}

        {!selectedDoctor && (
          <>
            <Text style={{ fontWeight: "700", fontSize: 16, marginBottom: 8 }}>Choose a doctor</Text>
            {doctors.map((d) => (
              <Pressable
                key={d.id}
                onPress={() => setSelectedDoctor(d)}
                style={{
                  backgroundColor: "white",
                  padding: 14,
                  borderRadius: 10,
                  marginBottom: 8,
                  borderWidth: 1,
                  borderColor: "#E5E7EB",
                }}
              >
                <Text style={{ fontWeight: "600" }}>{d.name}</Text>
                <Text style={{ color: "#6B7280", fontSize: 12 }}>
                  {d.specialization ?? "General"}
                </Text>
              </Pressable>
            ))}
          </>
        )}

        {selectedDoctor && (
          <View style={{ backgroundColor: "white", padding: 16, borderRadius: 12, marginBottom: 16 }}>
            <Text style={{ color: "#6B7280", fontSize: 12 }}>DOCTOR</Text>
            <Text style={{ fontWeight: "700", fontSize: 16, marginTop: 2 }}>
              {selectedDoctor.name}
            </Text>
            <Text style={{ color: "#2563EB", fontSize: 13, marginTop: 2 }}>
              {selectedDoctor.specialization ?? "General"}
            </Text>
          </View>
        )}

        {selectedDoctor && (
          <>
            <Text style={{ fontWeight: "700", fontSize: 16, marginBottom: 8 }}>Pick a date</Text>
            <Pressable
              onPress={() => setShowPicker(true)}
              style={{
                backgroundColor: "white",
                borderWidth: 1,
                borderColor: "#E5E7EB",
                padding: 14,
                borderRadius: 10,
                marginBottom: 16,
              }}
            >
              <Text style={{ fontWeight: "600" }}>📅 {date.toDateString()}</Text>
            </Pressable>

            {showPicker && (
              <DateTimePicker
                value={date}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                minimumDate={new Date()}
                onChange={(_, selected) => {
                  setShowPicker(Platform.OS === "ios");
                  if (selected) setDate(selected);
                }}
              />
            )}

            <Text style={{ fontWeight: "700", fontSize: 16, marginBottom: 8 }}>Pick a time slot</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
              {TIME_SLOTS.map((slot) => {
                const selected = timeSlot === slot;
                return (
                  <Pressable
                    key={slot}
                    onPress={() => setTimeSlot(slot)}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                      borderRadius: 20,
                      backgroundColor: selected ? "#2563EB" : "white",
                      borderWidth: 1,
                      borderColor: selected ? "#2563EB" : "#E5E7EB",
                    }}
                  >
                    <Text
                      style={{
                        color: selected ? "white" : "#374151",
                        fontWeight: "600",
                        fontSize: 13,
                      }}
                    >
                      {slot}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={{ fontWeight: "700", fontSize: 16, marginBottom: 8, marginTop: 4 }}>
              Symptoms
            </Text>
            <TextInput
              value={symptoms}
              onChangeText={setSymptoms}
              placeholder="e.g. fever, headache, cough"
              placeholderTextColor="#9CA3AF"
              multiline
              style={{
                backgroundColor: "white",
                borderWidth: 1,
                borderColor: "#E5E7EB",
                borderRadius: 10,
                padding: 12,
                minHeight: 60,
                textAlignVertical: "top",
                marginBottom: 16,
                color: "#111827",
              }}
            />

            <Text style={{ fontWeight: "700", fontSize: 16, marginBottom: 8 }}>
              Notes for doctor
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Anything the doctor should know (optional)"
              placeholderTextColor="#9CA3AF"
              style={{
                backgroundColor: "white",
                borderWidth: 1,
                borderColor: "#E5E7EB",
                borderRadius: 10,
                padding: 12,
                marginBottom: 16,
                color: "#111827",
              }}
            />

            <Pressable
              onPress={confirm}
              disabled={booking || !timeSlot}
              style={{
                marginTop: 12,
                marginBottom: 20,
                backgroundColor: booking || !timeSlot ? "#93C5FD" : "#16A34A",
                padding: 16,
                borderRadius: 10,
                alignItems: "center",
              }}
            >
              {booking ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={{ color: "white", fontWeight: "700", fontSize: 16 }}>
                  Confirm Booking
                </Text>
              )}
            </Pressable>
          </>
        )}
      </View>
    </ScrollView>
  );
}
