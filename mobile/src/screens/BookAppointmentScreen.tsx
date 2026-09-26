import { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { api } from "../api/client";

export default function BookAppointmentScreen({
  onBack,
  onOpenClinic,
}: {
  onBack: () => void;
  onOpenClinic: (clinicId: number) => void;
}) {
  const [clinics, setClinics] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [selectedClinic, setSelectedClinic] = useState<any>(null);
  const [selectedDoctor, setSelectedDoctor] = useState<any>(null);
  const [date, setDate] = useState(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const [showPicker, setShowPicker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/api/clinics?page=1&limit=20");
        setClinics(data.data || []);
      } catch (err: any) {
        Alert.alert("Failed to load clinics", err?.response?.data?.error || err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function pickClinic(clinic: any) {
    setSelectedClinic(clinic);
    setSelectedDoctor(null);
    try {
      const { data } = await api.get(`/api/clinics/${clinic.id}/doctors`);
      setDoctors(data.data || []);
    } catch {
      setDoctors([]);
    }
  }

  async function confirm() {
    if (!selectedClinic || !selectedDoctor) {
      Alert.alert("Please select a clinic and doctor");
      return;
    }
    setBooking(true);
    try {
      await api.post("/api/appointments", {
        doctorId: selectedDoctor.id,
        clinicId: selectedClinic.id,
        appointmentDate: date.toISOString(),
      });
      Alert.alert("Booked!", "Your appointment is confirmed.");
      onBack();
    } catch (err: any) {
      Alert.alert("Booking failed", err?.response?.data?.error || err.message);
    } finally {
      setBooking(false);
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={{ padding: 16, backgroundColor: "#2563EB" }}>
        <Pressable onPress={onBack}>
          <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
        </Pressable>
        <Text style={{ color: "white", fontSize: 22, fontWeight: "700", marginTop: 8 }}>
          Book Appointment
        </Text>
      </View>

      <View style={{ padding: 16 }}>
        {loading ? (
          <ActivityIndicator />
        ) : (
          <>
            <Text style={{ fontSize: 16, fontWeight: "700", marginBottom: 8 }}>1. Choose a clinic</Text>
            {clinics.map((c) => (
              <Pressable
	        key={c.id}
	        onPress={() => pickClinic(c)}
	        style={{
	          backgroundColor: selectedClinic?.id === c.id ? "#DBEAFE" : "white",
	          borderWidth: selectedClinic?.id === c.id ? 2 : 1,
	          borderColor: selectedClinic?.id === c.id ? "#2563EB" : "#E5E7EB",
	          padding: 14, borderRadius: 10, marginBottom: 8,
	        }}
	      >
	       <Text style={{ fontWeight: "600" }}>{c.name}</Text>
	       <Text style={{ color: "#6B7280", fontSize: 12 }}>{c.address}</Text>
	       <Pressable onPress={() => onOpenClinic(c.id)} style={{ marginTop: 6 }}>
	         <Text style={{ color: "#2563EB", fontSize: 12, fontWeight: "600" }}>
	           View clinic details →
	         </Text>
	       </Pressable>
	     </Pressable>
            ))}

            {selectedClinic && (
              <>
                <Text style={{ fontSize: 16, fontWeight: "700", marginTop: 20, marginBottom: 8 }}>
                  2. Choose a doctor
                </Text>
                {doctors.map((d) => (
                  <Pressable
                    key={d.id}
                    onPress={() => setSelectedDoctor(d)}
                    style={{
                      backgroundColor: selectedDoctor?.id === d.id ? "#DBEAFE" : "white",
                      borderWidth: selectedDoctor?.id === d.id ? 2 : 1,
                      borderColor: selectedDoctor?.id === d.id ? "#2563EB" : "#E5E7EB",
                      padding: 14, borderRadius: 10, marginBottom: 8,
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
              <>
                <Text style={{ fontSize: 16, fontWeight: "700", marginTop: 20, marginBottom: 8 }}>
                  3. Pick a date
                </Text>
                <Pressable
                  onPress={() => setShowPicker(true)}
                  style={{
                    backgroundColor: "white",
                    borderWidth: 1,
                    borderColor: "#E5E7EB",
                    padding: 14, borderRadius: 10,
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

                <Pressable
                  onPress={confirm}
                  disabled={booking}
                  style={{
                    marginTop: 24,
                    backgroundColor: booking ? "#93C5FD" : "#2563EB",
                    padding: 16, borderRadius: 10, alignItems: "center",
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
          </>
        )}
      </View>
    </ScrollView>
  );
}
