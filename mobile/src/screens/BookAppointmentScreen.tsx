import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, Alert, Platform, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Button, Card, Section } from "../components/ui";
import { api } from "../api/client";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";
import { useLanguage } from "../LanguageProvider";

export default function BookAppointmentScreen({
  onBack, onOpenClinic,
}: { onBack: () => void; onOpenClinic: (clinicId: number) => void }) {
  const { C, T } = useTheme();
  const { t } = useLanguage();
  const [clinics, setClinics] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [selectedClinic, setSelectedClinic] = useState<any>(null);
  const [selectedDoctor, setSelectedDoctor] = useState<any>(null);
  const [date, setDate] = useState(new Date(Date.now() + 86_400_000));
  const [showPicker, setShowPicker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/api/clinics?page=1&limit=20");
        setClinics(data.data || []);
      } catch (err: any) { Alert.alert("Failed to load clinics", err?.response?.data?.error || err.message); }
      finally { setLoading(false); }
    })();
  }, []);

  async function pickClinic(c: any) {
    setSelectedClinic(c); setSelectedDoctor(null);
    try { const { data } = await api.get(`/api/clinics/${c.id}/doctors`); setDoctors(data.data || []); }
    catch { setDoctors([]); }
  }

  async function confirm() {
    if (!selectedClinic || !selectedDoctor) return Alert.alert("Please select a clinic and doctor");
    setBooking(true);
    try {
      await api.post("/api/appointments", { doctorId: selectedDoctor.id, clinicId: selectedClinic.id, appointmentDate: date.toISOString() });
      Alert.alert("Booked", "Your appointment is confirmed.");
      onBack();
    } catch (err: any) { Alert.alert("Booking failed", err?.response?.data?.error || err.message); }
    finally { setBooking(false); }
  }

  const step = !selectedClinic ? 1 : !selectedDoctor ? 2 : 3;

  return (
    <Screen>
      <Header title={t("book")} subtitle="Choose a clinic, doctor, and date" onBack={onBack} />
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} keyboardShouldPersistTaps="handled">
        {loading ? <ActivityIndicator color={C.primary} /> : (
          <>
            <Section title="1 · Choose a clinic" />
            {clinics.map((c) => {
              const active = selectedClinic?.id === c.id;
              return (
                <Pressable key={c.id} onPress={() => pickClinic(c)} style={{ marginBottom: S.sm }}>
                  <Card style={{ borderColor: active ? C.primary : C.border, borderWidth: active ? 1.5 : 1, backgroundColor: active ? C.primaryTint : C.surface }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <View style={{ flex: 1 }}>
                        <Text style={T.bodyStrong}>{c.name}</Text>
                        <Text style={[T.caption, { marginTop: 2 }]}>{c.address}</Text>
                      </View>
                      <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={20} color={active ? C.primary : C.ink3} />
                    </View>
                    <Pressable onPress={() => onOpenClinic(c.id)} style={{ marginTop: S.sm }}>
                      <Text style={[T.captionStrong, { color: C.primary }]}>View clinic details</Text>
                    </Pressable>
                  </Card>
                </Pressable>
              );
            })}

            {selectedClinic && (
              <>
                <View style={{ height: S.lg }} />
                <Section title="2 · Choose a doctor" />
                {doctors.map((d) => {
                  const active = selectedDoctor?.id === d.id;
                  return (
                    <Pressable key={d.id} onPress={() => setSelectedDoctor(d)} style={{ marginBottom: S.sm }}>
                      <Card style={{ borderColor: active ? C.primary : C.border, borderWidth: active ? 1.5 : 1, backgroundColor: active ? C.primaryTint : C.surface }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                          <View style={{ flex: 1 }}>
                            <Text style={T.bodyStrong}>{d.name}</Text>
                            <Text style={[T.caption, { marginTop: 2 }]}>{d.specialization ?? "General"}</Text>
                          </View>
                          <Ionicons name={active ? "radio-button-on" : "radio-button-off"} size={20} color={active ? C.primary : C.ink3} />
                        </View>
                      </Card>
                    </Pressable>
                  );
                })}
              </>
            )}

            {selectedDoctor && (
              <>
                <View style={{ height: S.lg }} />
                <Section title="3 · Pick a date" />
                <Pressable onPress={() => setShowPicker(true)} style={{ marginBottom: S.lg }}>
                  <Card>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <Text style={T.bodyStrong}>{date.toDateString()}</Text>
                      <Ionicons name="calendar-outline" size={20} color={C.ink2} />
                    </View>
                  </Card>
                </Pressable>

                {showPicker && (
                  <DateTimePicker
                    value={date}
                    mode="date"
                    display={Platform.OS === "ios" ? "spinner" : "default"}
                    minimumDate={new Date()}
                    onChange={(_, sel) => { setShowPicker(Platform.OS === "ios"); if (sel) setDate(sel); }}
                  />
                )}

                <Button title={t("confirmBooking")} onPress={confirm} loading={booking} />
              </>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
