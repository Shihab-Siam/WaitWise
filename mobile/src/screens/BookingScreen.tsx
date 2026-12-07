import { useEffect, useMemo, useState } from "react";
import { View, Text, Pressable, Alert, Platform, ActivityIndicator, Keyboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view"; // <-- IMPORTED
import { Screen, Header, Button, Card, Section, Input, Avatar } from "../components/ui";
import { useTheme } from "../ThemeProvider";
import { api } from "../api/client";
import { S, R } from "../theme";
import * as Haptics from "expo-haptics";
import { useLanguage } from "../LanguageProvider";

type Shift = "MORNING" | "NIGHT";
type Slot = { minute: number; key: string; label: string };

function minuteToLabel(m: number) {
  const h = Math.floor(m / 60), mm = m % 60, ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${mm.toString().padStart(2, "0")} ${ampm}`;
}
function minuteToKey(m: number) {
  const h = Math.floor(m / 60), mm = m % 60;
  return `${h.toString().padStart(2, "0")}:${mm.toString().padStart(2, "0")}`;
}
function buildSlots(doc: any, shift: Shift): Slot[] {
  if (!doc) return [];
  const start = shift === "NIGHT" ? doc.nightStartMinute : doc.visitStartMinute;
  const end = shift === "NIGHT" ? doc.nightEndMinute : doc.visitEndMinute;
  if (start == null || end == null || end <= start) return [];
  const out: Slot[] = [];
  for (let m = start; m < end; m += 30) out.push({ minute: m, key: minuteToKey(m), label: minuteToLabel(m) });
  return out;
}
function isSlotPast(d: Date, minute: number) {
  const s = new Date(d); s.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return s.getTime() < Date.now();
}
function isToday(d: Date) { const n = new Date(); return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate(); }

export default function BookingScreen({
  clinicId, doctorId, onBack, onBooked,
}: { clinicId?: number; doctorId?: number; onBack: () => void; onBooked: (id: number) => void }) {
  const { C, T, mode } = useTheme();
  const { t } = useLanguage();
  const [symptoms, setSymptoms] = useState("");
  const [notes, setNotes] = useState("");
  const [clinic, setClinic] = useState<any>(null);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [selectedDoctor, setSelectedDoctor] = useState<any>(null);
  const [date, setDate] = useState(new Date(Date.now() + 86_400_000));
  const [shift, setShift] = useState<Shift>("MORNING");
  const [timeSlot, setTimeSlot] = useState<Slot | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [slotCounts, setSlotCounts] = useState<Record<string, number>>({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState(false);
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);

  const insets = useSafeAreaInsets();

  useEffect(() => {
    const showSubscription = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hideSubscription = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        let rcid = clinicId; let rdoc: any = null;
        if (doctorId && !clinicId) {
          const { data } = await api.get(`/api/search/doctors?q=`);
          rdoc = (data.data || []).find((d: any) => d.id === doctorId);
          if (rdoc) rcid = rdoc.clinicId;
          setSelectedDoctor(rdoc);
        }
        if (rcid) {
          const { data: cd } = await api.get(`/api/clinics/${rcid}`); setClinic(cd.clinic);
          const { data: docs } = await api.get(`/api/clinics/${rcid}/doctors`); setDoctors(docs.data || []);
          if (doctorId && !rdoc) {
            const d = (docs.data || []).find((x: any) => x.id === doctorId);
            if (d) setSelectedDoctor(d);
          }
        }
      } catch (e: any) { Alert.alert("Load failed", e?.response?.data?.error || e.message); }
      finally { setLoading(false); }
    })();
  }, [clinicId, doctorId]);

  useEffect(() => { setTimeSlot(null); }, [selectedDoctor?.id, shift]);
  useEffect(() => {
    if (selectedDoctor && (selectedDoctor.nightStartMinute == null || selectedDoctor.nightEndMinute == null) && shift === "NIGHT") setShift("MORNING");
  }, [selectedDoctor, shift]);

  const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  useEffect(() => {
    let active = true;
    if (!selectedDoctor) { setSlotCounts({}); setAvailabilityError(false); setAvailabilityLoading(false); return; }
    setAvailabilityLoading(true);
    setAvailabilityError(false);
    setTimeSlot(null);
    const refreshAvailability = async (initial = false) => {
      try {
        const { data } = await api.get("/api/appointments/availability", { params: { doctorId: selectedDoctor.id, date: dateKey, shift } });
        if (!active) return;
        const counts = data.counts || {};
        setSlotCounts(counts);
        setTimeSlot((current) => current && Number(counts[String(current.minute)] || 0) >= 2 ? null : current);
        setAvailabilityError(false);
      } catch (error: any) {
        if (!active) return;
        setAvailabilityError(true);
        if (initial) Alert.alert("Couldn't check available slots", error?.response?.data?.error || "Please check your connection and reopen booking.");
      } finally { if (active) setAvailabilityLoading(false); }
    };
    void refreshAvailability(true);
    // Keep open booking screens in sync so a filled slot disappears for everyone.
    const timer = setInterval(() => { void refreshAvailability(false); }, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [selectedDoctor?.id, dateKey, shift]);

  const slots = useMemo(() => buildSlots(selectedDoctor, shift).filter((slot) => Number(slotCounts[String(slot.minute)] || 0) < 2), [selectedDoctor, shift, slotCounts]);
  const doctorHasNight = selectedDoctor?.nightStartMinute != null && selectedDoctor?.nightEndMinute != null;
  const dateIsToday = isToday(date);

  async function confirm() {
    if (!clinic || !selectedDoctor) return Alert.alert("Please select a doctor");
    if (!timeSlot) return Alert.alert("Please pick a time slot");
    setBooking(true);
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const d = new Date(date);
      d.setHours(Math.floor(timeSlot.minute / 60), timeSlot.minute % 60, 0, 0);
      const { data } = await api.post("/api/appointments", {
        doctorId: selectedDoctor.id, clinicId: clinic.id, appointmentDate: d.toISOString(), shift,
      });
      onBooked(data.appointment.id);
    } catch (e: any) {
      if (e?.response?.status === 409) { setSlotCounts((current) => ({ ...current, [String(timeSlot.minute)]: 2 })); setTimeSlot(null); }
      Alert.alert("Booking failed", e?.response?.data?.error || e.message);
    }
    finally { setBooking(false); }
  }

  const next7Days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });

  if (loading) return <Screen><Header title={t("confirmBooking")} onBack={onBack} /><ActivityIndicator color={C.primary} style={{ marginTop: S.xxxl }} /></Screen>;

  const showStickyButton = selectedDoctor && timeSlot;

  return (
    <Screen>
      <Header title={t("confirmBooking")} subtitle={t("pickShiftAndSlot")} onBack={onBack} />
      
      {/* REPLACED WITH KEYBOARD AWARE SCROLL VIEW */}
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: S.lg, paddingBottom: showStickyButton ? 140 : insets.bottom + S.xxl }}
        keyboardShouldPersistTaps="handled"
        enableOnAndroid={true}
        extraScrollHeight={150} 
      >
        {clinic && (
          <Card style={{ marginBottom: S.lg }}>
            <Text style={T.micro}>{t("clinic")}</Text>
            <Text style={[T.bodyStrong, { marginTop: 4 }]}>{clinic.name}</Text>
            <Text style={[T.caption, { marginTop: 2 }]}>{clinic.address}</Text>
          </Card>
        )}

        {!selectedDoctor ? (
          <>
            <Section title={t("doctor")} />
            {doctors.map((d) => (
              <Card
                key={d.id}
                onPress={() => { Haptics.selectionAsync(); setSelectedDoctor(d); }}
                style={{ flexDirection: "row", alignItems: "center", gap: S.md, marginBottom: S.sm }}
              >
                <Avatar name={d.name} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={T.bodyStrong}>{d.name}</Text>
                  <Text style={[T.captionStrong, { color: C.primaryText, marginTop: 2 }]}>
                    {d.specialization ?? "General"}
                  </Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                    <ShiftPill icon="sunny-outline" label={`${minuteToLabel(d.visitStartMinute)}–${minuteToLabel(d.visitEndMinute)}`} />
                    {d.nightStartMinute != null && d.nightEndMinute != null && (
                      <ShiftPill icon="moon-outline" label={`${minuteToLabel(d.nightStartMinute)}–${minuteToLabel(d.nightEndMinute)}`} />
                    )}
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color={C.ink3} />
              </Card>
            ))}
          </>
        ) : (
          <>
            <Card selected style={{ 
              marginBottom: S.lg, flexDirection: "row", alignItems: "center", gap: S.md,
              shadowColor: C.primary, shadowOpacity: mode === "dark" ? 0.2 : 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3
            }}>
              <Avatar name={selectedDoctor.name} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={T.bodyStrong}>{selectedDoctor.name}</Text>
                <Text style={[T.captionStrong, { color: C.primaryText, marginTop: 2 }]}>
                  {selectedDoctor.specialization ?? "General"}
                </Text>
              </View>
              <Pressable onPress={() => setSelectedDoctor(null)} hitSlop={8}>
                <Text style={[T.captionStrong, { color: C.primaryText }]}>{t("change")}</Text>
              </Pressable>
            </Card>

            <Section title={t("pickDate")} />
            <KeyboardAwareScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: S.lg, marginHorizontal: -S.lg }} contentContainerStyle={{ paddingHorizontal: S.lg, gap: S.sm }}>
              {next7Days.map((d, i) => {
                const isSelected = d.toDateString() === date.toDateString();
                const dayName = d.toLocaleDateString("en-US", { weekday: "short" });
                const dayNum = d.getDate();
                return (
                  <Pressable
                    key={i}
                    onPress={() => { Haptics.selectionAsync(); setDate(d); setTimeSlot(null); }}
                    style={{
                      alignItems: "center", justifyContent: "center",
                      backgroundColor: isSelected ? C.primary : C.surface,
                      borderWidth: 1, borderColor: isSelected ? C.primary : C.border,
                      borderRadius: R.md, paddingVertical: S.md, paddingHorizontal: S.lg,
                      minWidth: 64,
                    }}
                  >
                    <Text style={{ color: isSelected ? C.onPrimary : C.ink3, fontSize: 11, fontWeight: "600", textTransform: "uppercase" }}>{dayName}</Text>
                    <Text style={{ color: isSelected ? C.onPrimary : C.ink, fontSize: 20, fontWeight: "700", marginTop: 2 }}>{dayNum}</Text>
                  </Pressable>
                );
              })}
            </KeyboardAwareScrollView>
            
            <Pressable onPress={() => setShowPicker(true)} style={{ marginBottom: S.lg }}>
              <Card>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={[T.body, { color: C.primaryText, fontWeight: "500" }]}>{t("needDifferentDate")}</Text>
                  <Ionicons name="calendar-outline" size={20} color={C.primaryText} />
                </View>
              </Card>
            </Pressable>
            
            {showPicker && (
              <DateTimePicker
                value={date} mode="date" display={Platform.OS === "ios" ? "spinner" : "default"} minimumDate={new Date()}
                onChange={(_, sel) => { setShowPicker(Platform.OS === "ios"); if (sel) { setDate(sel); setTimeSlot(null); } }}
              />
            )}

            <Section title={t("shift")} />
            <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.lg }}>
              <ShiftButton label={t("morning")} icon="sunny-outline" active={shift === "MORNING"} onPress={() => setShift("MORNING")} />
              {doctorHasNight && <ShiftButton label={t("night")} icon="moon-outline" active={shift === "NIGHT"} onPress={() => setShift("NIGHT")} variant="night" />}
            </View>

            <Section title={t("timeSlot")} />
            {availabilityLoading ? (
              <View style={{ paddingVertical: S.lg, alignItems: "center" }}><ActivityIndicator color={C.primary} /><Text style={[T.caption, { marginTop: S.sm }]}>Checking available time slots…</Text></View>
            ) : availabilityError || slots.length === 0 ? (
              <Card style={{ marginBottom: S.lg }}>
                <Text style={[T.caption, { textAlign: "center" }]}>{availabilityError ? "Time-slot availability could not be verified. Please reopen booking." : "No slots available in this shift."}</Text>
              </Card>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: S.sm, marginBottom: S.lg }}>
                {slots.map((slot) => {
                  const selected = timeSlot?.minute === slot.minute;
                  const past = dateIsToday && isSlotPast(date, slot.minute);
                  const disabled = past || booking || availabilityLoading || availabilityError;
                  return (
                    <Pressable
                      key={slot.key}
                      disabled={disabled}
                      onPress={() => { Haptics.selectionAsync(); setTimeSlot(slot); }}
                      android_ripple={{ color: selected ? "rgba(255,255,255,0.18)" : C.primaryTintStrong }}
                      style={({ pressed }) => [{
                        paddingHorizontal: S.lg, paddingVertical: 10, borderRadius: R.full,
                        backgroundColor: selected
                          ? (shift === "NIGHT" ? C.night : C.primary)
                          : pressed ? C.primaryTint : C.surface,
                        borderWidth: 1,
                        borderColor: selected ? (shift === "NIGHT" ? C.night : C.primary) : C.border,
                        opacity: past ? 0.4 : 1,
                        overflow: "hidden",
                      }]}
                    >
                      <Text style={{ color: selected ? C.white : C.ink, fontWeight: "600", fontSize: 13 }}>{slot.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <Input label={t("symptoms")} value={symptoms} onChangeText={setSymptoms} placeholder="e.g. fever, headache" multiline style={{ minHeight: 70, textAlignVertical: "top" }} />
            <Input label={t("notesDoctor")} value={notes} onChangeText={setNotes} placeholder="Anything the doctor should know" />
          </>
        )}
      </KeyboardAwareScrollView>

      {/* STICKY BUTTON */}
      {showStickyButton && !isKeyboardVisible && (
        <View style={{
          backgroundColor: C.surface,
          paddingHorizontal: S.lg, paddingTop: S.md, paddingBottom: Math.max(insets.bottom, S.lg),
          borderTopWidth: 1, borderTopColor: C.border,
        }}>
          <Button 
            title={t("confirmFor", { time: timeSlot?.label || "" })} 
            onPress={confirm} 
            loading={booking} 
            disabled={!timeSlot || availabilityLoading || availabilityError}
            style={{ shadowColor: C.primary, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 }} 
          />
        </View>
      )}
    </Screen>
  );
}

function ShiftPill({ icon, label }: { icon: any; label: string }) {
  const { C, T } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: C.surfaceMuted, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
      <Ionicons name={icon} size={11} color={C.ink2} />
      <Text style={[T.caption, { fontSize: 11 }]}>{label}</Text>
    </View>
  );
}
function ShiftButton({ label, icon, active, onPress, variant = "primary" }: {
  label: string; icon: any; active: boolean; onPress: () => void; variant?: "primary" | "night";
}) {
  const { C } = useTheme();
  const accent = variant === "night" ? C.night : C.warning;
  return (
    <Pressable onPress={() => { Haptics.selectionAsync(); onPress(); }} style={({ pressed }) => [{
      flex: 1, padding: 12, borderRadius: R.md, alignItems: "center",
      backgroundColor: active ? accent : pressed ? C.primaryTint : C.surface,
      borderWidth: 1, borderColor: active ? accent : C.border,
    }]}>
      <Ionicons name={icon} size={18} color={active ? C.white : C.ink2} />
      <Text style={{ color: active ? C.white : C.ink, fontWeight: "600", fontSize: 13, marginTop: 4 }}>{label}</Text>
    </Pressable>
  );
}
