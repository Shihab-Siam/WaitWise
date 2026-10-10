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

type Shift = "MORNING" | "NIGHT";

// ── Helpers ──────────────────────────────────────────────────

/** 540 → "09:00", 1200 → "20:00" */
function minuteToLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

/** 540 → "09:00" (24h, for slot keys) */
function minuteToKey(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

type Slot = { minute: number; key: string; label: string };

/** Build 30-min slots from a doctor's morning or night window. */
function buildSlots(doctor: any, shift: Shift): Slot[] {
  if (!doctor) return [];

  const start: number | null =
    shift === "NIGHT" ? doctor.nightStartMinute : doctor.visitStartMinute;
  const end: number | null =
    shift === "NIGHT" ? doctor.nightEndMinute : doctor.visitEndMinute;

  if (start == null || end == null || end <= start) return [];

  const out: Slot[] = [];
  const STEP = 30;
  for (let m = start; m < end; m += STEP) {
    out.push({ minute: m, key: minuteToKey(m), label: minuteToLabel(m) });
  }
  return out;
}

/** True if the slot's datetime is already in the past for the selected date. */
function isSlotPast(date: Date, minute: number): boolean {
  const slotDate = new Date(date);
  slotDate.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return slotDate.getTime() < Date.now();
}

/** True if today's date has been selected (so past-slot filtering applies). */
function isToday(date: Date): boolean {
  const d = new Date(date);
  const n = new Date();
  return (
    d.getFullYear() === n.getFullYear() &&
    d.getMonth() === n.getMonth() &&
    d.getDate() === n.getDate()
  );
}

// ── Component ────────────────────────────────────────────────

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
  const [shift, setShift] = useState<Shift>("MORNING");
  const [timeSlot, setTimeSlot] = useState<Slot | null>(null);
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

  // Reset slot when doctor or shift changes — the old slot may not exist in the new list
  useEffect(() => {
    setTimeSlot(null);
  }, [selectedDoctor?.id, shift]);

  // If the selected doctor has no night window, force back to MORNING
  useEffect(() => {
    if (
      selectedDoctor &&
      (selectedDoctor.nightStartMinute == null || selectedDoctor.nightEndMinute == null) &&
      shift === "NIGHT"
    ) {
      setShift("MORNING");
    }
  }, [selectedDoctor, shift]);

  const slots = buildSlots(selectedDoctor, shift);
  const doctorHasNight =
    selectedDoctor?.nightStartMinute != null &&
    selectedDoctor?.nightEndMinute != null;
  const dateIsToday = isToday(date);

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
      const apptDate = new Date(date);
      apptDate.setHours(
        Math.floor(timeSlot.minute / 60),
        timeSlot.minute % 60,
        0,
        0
      );

      const { data } = await api.post("/api/appointments", {
        doctorId: selectedDoctor.id,
        clinicId: clinic.id,
        appointmentDate: apptDate.toISOString(),
        shift,                                     // send the shift to the backend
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
                <Text style={{ color: "#9CA3AF", fontSize: 11, marginTop: 4 }}>
                  ☀️ {minuteToLabel(d.visitStartMinute)}–{minuteToLabel(d.visitEndMinute)}
                  {d.nightStartMinute != null && d.nightEndMinute != null && (
                    <> · 🌙 {minuteToLabel(d.nightStartMinute)}–{minuteToLabel(d.nightEndMinute)}</>
                  )}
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
                  if (selected) {
                    setDate(selected);
                    setTimeSlot(null);
                  }
                }}
              />
            )}

            {/* ── Shift toggle ── */}
            <Text style={{ fontWeight: "700", fontSize: 16, marginBottom: 8 }}>Shift</Text>
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
              <Pressable
                onPress={() => { setShift("MORNING"); setTimeSlot(null); }}
                style={{
                  flex: 1,
                  padding: 12,
                  borderRadius: 10,
                  backgroundColor: shift === "MORNING" ? "#F59E0B" : "white",
                  borderWidth: 1,
                  borderColor: shift === "MORNING" ? "#F59E0B" : "#E5E7EB",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: shift === "MORNING" ? "white" : "#374151",
                    fontWeight: "700",
                  }}
                >
                  ☀️ Morning
                </Text>
                <Text
                  style={{
                    color: shift === "MORNING" ? "#FEF3C7" : "#9CA3AF",
                    fontSize: 11,
                    marginTop: 2,
                  }}
                >
                  {minuteToLabel(selectedDoctor.visitStartMinute)}–{minuteToLabel(selectedDoctor.visitEndMinute)}
                </Text>
              </Pressable>

              {doctorHasNight && (
                <Pressable
                  onPress={() => { setShift("NIGHT"); setTimeSlot(null); }}
                  style={{
                    flex: 1,
                    padding: 12,
                    borderRadius: 10,
                    backgroundColor: shift === "NIGHT" ? "#7C3AED" : "white",
                    borderWidth: 1,
                    borderColor: shift === "NIGHT" ? "#7C3AED" : "#E5E7EB",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: shift === "NIGHT" ? "white" : "#374151",
                      fontWeight: "700",
                    }}
                  >
                    🌙 Night
                  </Text>
                  <Text
                    style={{
                      color: shift === "NIGHT" ? "#EDE9FE" : "#9CA3AF",
                      fontSize: 11,
                      marginTop: 2,
                    }}
                  >
                    {minuteToLabel(selectedDoctor.nightStartMinute)}–{minuteToLabel(selectedDoctor.nightEndMinute)}
                  </Text>
                </Pressable>
              )}
            </View>

            {/* ── Slot grid ── */}
            <Text style={{ fontWeight: "700", fontSize: 16, marginBottom: 8 }}>
              Pick a time slot
            </Text>

            {slots.length === 0 ? (
              <View style={{ backgroundColor: "white", padding: 16, borderRadius: 10, marginBottom: 16 }}>
                <Text style={{ color: "#6B7280", textAlign: "center" }}>
                  No slots available in this shift.
                </Text>
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                {slots.map((slot) => {
                  const selected = timeSlot?.minute === slot.minute;
                  const past = dateIsToday && isSlotPast(date, slot.minute);
                  const disabled = past || booking;

                  return (
                    <Pressable
                      key={`${slot.shift}-${slot.key}`}
                      onPress={() => !disabled && setTimeSlot(slot)}
                      disabled={disabled}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 20,
                        backgroundColor: selected
                          ? shift === "NIGHT" ? "#7C3AED" : "#2563EB"
                          : past
                            ? "#F3F4F6"
                            : "white",
                        borderWidth: 1,
                        borderColor: selected
                          ? shift === "NIGHT" ? "#7C3AED" : "#2563EB"
                          : "#E5E7EB",
                        opacity: past ? 0.45 : 1,
                      }}
                    >
                      <Text
                        style={{
                          color: selected
                            ? "white"
                            : past
                              ? "#9CA3AF"
                              : "#374151",
                          fontWeight: "600",
                          fontSize: 13,
                        }}
                      >
                        {slot.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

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
