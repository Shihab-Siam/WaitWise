import { useCallback, useEffect, useState } from "react";
import { getUser, getToken, StoredUser } from "../store/auth";
import { View, Text, Pressable, ScrollView, ActivityIndicator, RefreshControl, Modal, TextInput, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Screen, Header, Card, Button, Badge, Section, LoadingScreen } from "../components/ui";
import { api } from "../api/client";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";

type Token = { appointmentId: number; tokenNumber: number; shift: "MORNING" | "NIGHT"; patientName: string; appointmentTime?: string; status?: string; liveStatus: string; statusLabel?: string; estimatedWaitMinutes?: number | null; delaySeconds: number; position: number | null };
type StaffQueue = { doctorId: number; doctorName: string; clinicName: string; tokens: Token[]; control?: { paused: boolean; pauseAdjustmentMinutes: number; reportedDelayMinutes: number }; stats: { total: number; completed: number; serving: number | null; waiting: number; booked?: number } };
type Assignment = { doctorId: number; clinicId: number; doctorName: string | null; clinicName: string | null };

function statusMeta(s: string): { label: string; variant: "primary" | "success" | "warning" | "neutral" | "danger" } {
  switch (s) {
    case "SERVING":    return { label: "Serving", variant: "primary" };
    case "COMPLETED":  return { label: "Completed", variant: "success" };
    case "NO_SHOW":    return { label: "No-show", variant: "danger" };
    case "NOW": return { label: "NOW", variant: "success" };
    case "PAUSED": return { label: "Paused", variant: "danger" };
    case "DELAYED": return { label: "Delayed", variant: "warning" };
    case "WAITING":
    case "CHECKED_IN": return { label: s === "WAITING" ? "Waiting" : "Checked in", variant: "warning" };
    default:           return { label: s, variant: "neutral" };
  }
}

export default function StaffHomeScreen({ onLogout, onOpenAnnouncements, onOpenClips }: { onLogout: () => void; onOpenAnnouncements: () => void; onOpenClips: () => void }) {
  const { C, T } = useTheme();
  const [user, setUser] = useState<StoredUser | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [queue, setQueue] = useState<StaffQueue | null>(null);
  const [activeShift, setActiveShift] = useState<"MORNING" | "NIGHT">("MORNING");
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [walkInModal, setWalkInModal] = useState(false);
  const [walkInName, setWalkInName] = useState("");
  const [delayModal, setDelayModal] = useState(false);
  const [delayMins, setDelayMins] = useState("30");
  const [downloading, setDownloading] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    (async () => {
      setUser(await getUser());
      try {
        const { data } = await api.get("/api/staff/me/assignments");
        const list: Assignment[] = data.assignments ?? [];
        if (list.length) setDoctorId(list[0].doctorId); else setLoading(false);
      } catch { setLoading(false); }
    })();
  }, []);

  const load = useCallback(async () => {
    if (!doctorId) return;
    try {
      const [{ data: q }, { data: p }] = await Promise.all([
        api.get(`/api/staff/queue-v2?doctorId=${doctorId}&shift=${activeShift}`),
        api.get(`/api/staff/pause-status?doctorId=${doctorId}&shift=${activeShift}`),
      ]);
      setQueue(q); setPaused(p.paused);
    } catch {} finally { setLoading(false); }
  }, [doctorId, activeShift]);

  useEffect(() => { if (doctorId) load(); }, [doctorId, load]);
  useEffect(() => { if (!doctorId) return; const t = setInterval(load, 5000); return () => clearInterval(t); }, [doctorId, load]);

  async function post(url: string, body?: any) {
    try { await api.post(url, body ?? {}); await load(); }
    catch (e: any) { Alert.alert("Action failed", e?.response?.data?.error || e.message); }
  }

  const callNext = () => doctorId && post(`/api/staff/queue/call-next?doctorId=${doctorId}&shift=${activeShift}`);
  const completeOnly = (id: number) => doctorId && post(`/api/staff/queue/complete?doctorId=${doctorId}&shift=${activeShift}`, { appointmentId: id });
  const startConsultation = (id: number) => doctorId && post(`/api/staff/queue/start?doctorId=${doctorId}&shift=${activeShift}`, { appointmentId: id });
  const skipToken = (id: number) => doctorId && post(`/api/staff/queue/skip?doctorId=${doctorId}&shift=${activeShift}`, { appointmentId: id });
  const reissueToken = (id: number) => post("/api/staff/reissue-token", { doctorId, appointmentId: id });
  const callSpecific = (n: number) => doctorId && post("/api/staff/call-specific", { doctorId, tokenNumber: n, shift: activeShift });
  
  async function submitWalkIn() { 
    if (!walkInName.trim() || !doctorId) return; 
    await post("/api/staff/walk-in", { doctorId, patientName: walkInName.trim(), shift: activeShift });
    setWalkInModal(false); 
    setWalkInName(""); 
  }
  
  async function submitDelay() {
    const mins = Number(delayMins); if (![15, 30, 60].includes(mins) || !doctorId || !queue?.tokens?.length) return;
    const selectedShiftTokens = queue.tokens.filter((x) => (x.shift ?? "MORNING") === activeShift);
    const t = selectedShiftTokens.find((x) => ["SERVING", "NOW", "WAITING", "BOOKED", "CHECKED_IN"].includes(x.liveStatus));
    if (!t) return;
    await post("/api/staff/report-delay", { appointmentId: t.appointmentId, delayMinutes: mins, reason: "Doctor running late" });
    setDelayModal(false);
  }
 
  async function downloadReport() {
    if (!doctorId) return;
    setDownloading(true);
    try {
      const url = `${process.env.EXPO_PUBLIC_API_URL}/api/staff/report?doctorId=${doctorId}`;
      const token = await getToken(); // Fetch the JWT token
    
      const fileUri = FileSystem.documentDirectory + `WaitWise-Report-${doctorId}.pdf`;
      
      // Download the file directly to the device storage with the Auth header
      const downloadRes = await FileSystem.downloadAsync(
        url,
        fileUri,
        {
          headers: {
            Authorization: `Bearer ${token}`, // Adjust this if your backend uses a different header (e.g., 'x-auth-token')
          },
        }
      );

      if (downloadRes.status === 200) {
        // Open the native share sheet
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(downloadRes.uri, { 
            mimeType: "application/pdf", 
            dialogTitle: "Save or Share Report" 
          });
        } else {
          Alert.alert("Success", "Report downloaded to local storage.");
        }
      } else {
        Alert.alert("Download Failed", "Could not generate PDF. Server returned an error.");
      }
    } catch (e: any) {
      console.error(e);
      Alert.alert("Download Failed", "Check your internet connection and try again.");
    } finally {
      setDownloading(false);
    }
  }

  if (loading) return <LoadingScreen />;
  if (!doctorId) return (
    <Screen>
      <View style={{ flex: 1, justifyContent: "center", padding: S.xxl }}>
        <Text style={T.h2}>No assignment yet</Text>
        <Text style={[T.caption, { marginTop: 6, marginBottom: S.xxl }]}>You haven't been assigned to a doctor. Contact your clinic admin.</Text>
        <Button title="Sign out" variant="danger" onPress={onLogout} />
      </View>
    </Screen>
  );

  const shiftTokens = queue?.tokens.filter((t) => (t.shift ?? "MORNING") === activeShift) ?? [];
  const serving = shiftTokens.find((t) => t.status === "IN_PROGRESS" || t.liveStatus === "SERVING") ?? null;
  const next = shiftTokens.find((t) => t.status !== "IN_PROGRESS" && ["NOW", "WAITING", "CHECKED_IN", "BOOKED", "DELAYED", "PAUSED"].includes(t.liveStatus)) ?? null;

  return (
    <Screen>
	<Header 
	  brand={true} 
	  title={`Hi, ${user?.name ?? "there"}`} 
	  subtitle={`${queue?.doctorName ?? ""} · ${queue?.clinicName ?? ""}`} 
	  right={paused ? <Badge label="Paused" variant="danger" dot /> : undefined} 
	/>
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.primary} />}>

        <Card style={{ alignItems: "center", marginBottom: S.lg }}>
          <Text style={T.micro}>Now serving</Text>
          {serving ? (
            <>
              <Text style={{ fontSize: 52, lineHeight: 58, fontWeight: "700", color: C.success, marginTop: 4, fontVariant: ["tabular-nums"] }}>#{serving.tokenNumber}</Text>
              <Text style={T.bodyStrong}>{serving.patientName}</Text>
            </>
          ) : (
            <Text style={[T.h3, { color: C.ink3, marginVertical: S.lg }]}>No one being served</Text>
          )}
          {next && (
            <Text style={[T.caption, { marginTop: S.md }]}>
              Next · <Text style={T.captionStrong}>#{next.tokenNumber}</Text> {next.patientName}
            </Text>
          )}
        </Card>

        <Section title="Actions" />
        
        {/* Added Notify Arrival button back */}
        <Button title="Notify: Doctor arrived" icon="megaphone-outline" variant="secondary" onPress={() => post("/api/staff/broadcast", { doctorId, title: "Doctor Arrived", body: "Please be ready." })} style={{ marginBottom: S.sm }} />
        
        <Button title="Complete & call next" icon="checkmark-circle-outline" onPress={callNext} style={{ marginBottom: S.sm }} />

        <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.sm }}>
          <Button title={paused ? "Resume" : "Pause"} icon={paused ? "play-outline" : "pause-outline"} variant="secondary"
            onPress={() => post(paused ? "/api/staff/resume" : "/api/staff/pause", { doctorId, shift: activeShift })} style={{ flex: 1 }} />
          <Button title="Report late" icon="time-outline" variant="secondary" onPress={() => setDelayModal(true)} style={{ flex: 1 }} />
        </View>

        <Button title="Add walk-in patient" icon="person-add-outline" variant="secondary" onPress={() => setWalkInModal(true)} style={{ marginBottom: S.sm }} />
        <Button title="Manage announcements" icon="megaphone-outline" variant="secondary" onPress={onOpenAnnouncements} style={{ marginBottom: S.sm }} />
        <Button title="Manage Health Clips" icon="videocam-outline" variant="secondary" onPress={onOpenClips} style={{ marginBottom: S.sm }} />
  
        {/* SECURE PDF REPORT BUTTON */}
        <Button title={downloading ? "Generating PDF..." : "Download daily report"} icon="document-text-outline" variant="secondary" onPress={downloadReport} disabled={downloading} style={{ marginBottom: S.xl }} />

        <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.md }}>
          <Pressable onPress={() => setActiveShift("MORNING")} style={{ flex: 1, paddingVertical: 11, borderRadius: R.md, alignItems: "center", backgroundColor: activeShift === "MORNING" ? C.primary : C.surface, borderWidth: 1, borderColor: activeShift === "MORNING" ? C.primary : C.border }}>
            <Text style={{ color: activeShift === "MORNING" ? C.onPrimary : C.ink, fontWeight: "700" }}>MORNING</Text>
          </Pressable>
          <Pressable onPress={() => setActiveShift("NIGHT")} style={{ flex: 1, paddingVertical: 11, borderRadius: R.md, alignItems: "center", backgroundColor: activeShift === "NIGHT" ? C.primary : C.surface, borderWidth: 1, borderColor: activeShift === "NIGHT" ? C.primary : C.border }}>
            <Text style={{ color: activeShift === "NIGHT" ? C.onPrimary : C.ink, fontWeight: "700" }}>NIGHT</Text>
          </Pressable>
        </View>

        <Section title={`${activeShift} queue · ${shiftTokens.length}`} />
        {shiftTokens.map((t) => {
          const st = statusMeta(t.liveStatus);
          const isDone = t.liveStatus === "COMPLETED";
          const isNoShow = t.liveStatus === "NO_SHOW";
          const isServing = t.status === "IN_PROGRESS" || t.liveStatus === "SERVING";
          return (
            <Card key={t.appointmentId} style={{
              marginBottom: S.sm,
              borderColor: isServing ? C.primary : C.border, borderWidth: isServing ? 1.5 : 1,
              backgroundColor: isServing ? C.primaryTint : C.surface, opacity: isDone ? 0.55 : 1,
            }}>
              <Pressable onPress={() => callSpecific(t.tokenNumber)}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[T.h3, { color: isServing ? C.primaryText : C.ink, fontVariant: ["tabular-nums"] }]}>#{t.tokenNumber}</Text>
                    <Text style={T.caption}>{t.patientName}</Text>
                  </View>
                  <Badge label={st.label} variant={st.variant} dot />
                </View>
              </Pressable>
              {!isDone && !isNoShow && (
                <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.md }}>
                  {isServing ? (
                    <Button title="Complete" onPress={() => completeOnly(t.appointmentId)} variant="secondary" style={{ flex: 1, height: 40 }} />
                  ) : t.liveStatus === "NOW" ? (
                    <Button title="Start consultation" onPress={() => startConsultation(t.appointmentId)} variant="primary" style={{ flex: 1, height: 40 }} />
                  ) : null}
                  <Button title="Skip" onPress={() => skipToken(t.appointmentId)} variant="ghost" style={{ flex: 1, height: 40 }} />
                </View>
              )}
              {isNoShow && (
                <Button title="Reissue token" onPress={() => reissueToken(t.appointmentId)} variant="secondary" style={{ marginTop: S.md, height: 40 }} />
              )}
            </Card>
          );
        })}

        <Button title="Sign out" variant="ghost" onPress={onLogout} style={{ marginTop: S.lg, height: 44 }} />
      </ScrollView>

      <Modal visible={walkInModal} transparent animationType="slide">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: C.overlay }}>
          <View style={{ backgroundColor: C.surface, padding: S.xxl, paddingBottom: insets.bottom + S.xxl, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl }}>
            <Text style={[T.h2, { marginBottom: S.lg }]}>Add walk-in patient</Text>
            <TextInput value={walkInName} onChangeText={setWalkInName} placeholder="Patient name" placeholderTextColor={C.ink3} style={{ borderWidth: 1, borderColor: C.border, backgroundColor: C.surface, borderRadius: R.md, paddingHorizontal: S.lg, paddingVertical: 14, fontSize: 15, color: C.ink, marginBottom: S.lg }} />
            <View style={{ flexDirection: "row", gap: S.sm }}>
              <Button title="Cancel" variant="secondary" onPress={() => setWalkInModal(false)} style={{ flex: 1 }} />
              <Button title="Add" onPress={submitWalkIn} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={delayModal} transparent animationType="slide">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: C.overlay }}>
          <View style={{ backgroundColor: C.surface, padding: S.xxl, paddingBottom: insets.bottom + S.xxl, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl }}>
            <Text style={[T.h2, { marginBottom: S.lg }]}>Report doctor late</Text>
            <Text style={[T.caption, { marginBottom: S.md }]}>Choose the additional delay to apply to this shift.</Text>
            <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.lg }}>
              {[15, 30, 60].map((value) => (
                <Pressable key={value} onPress={() => setDelayMins(String(value))} style={{ flex: 1, paddingVertical: 13, borderRadius: R.md, alignItems: "center", borderWidth: 1, borderColor: delayMins === String(value) ? C.primary : C.border, backgroundColor: delayMins === String(value) ? C.primaryTint : C.surface }}>
                  <Text style={{ color: C.ink, fontWeight: "700" }}>{value} min</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: "row", gap: S.sm }}>
              <Button title="Cancel" variant="secondary" onPress={() => setDelayModal(false)} style={{ flex: 1 }} />
              <Button title="Report" onPress={submitDelay} style={{ flex: 1 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}
