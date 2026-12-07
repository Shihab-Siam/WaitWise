import { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, RefreshControl, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen, Header, Card, Badge } from "../components/ui";
import { api } from "../api/client";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";
import { useLanguage } from "../LanguageProvider";

type Token = { appointmentId: number; tokenNumber: number; liveStatus: string; statusLabel?: string; isMe: boolean; shift: "MORNING" | "NIGHT"; delaySeconds?: number; estimatedWaitMinutes?: number | null; position?: number; totalForDay?: number };
type QueueData = { doctorId: number; doctorName: string; specialization: string | null; roomNumber: string | null; clinicName: string; date: string; tokens: Token[]; totalTokens: number };

function formatDelay(sec?: number) {
  if (sec == null) return "";
  if (sec <= 0) return "Now";
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
function statusMeta(s: string): { label: string; variant: "success" | "primary" | "warning" | "neutral" | "danger" } {
  switch (s) {
    case "SERVING":    return { label: "Being served", variant: "primary" };
    case "NOW":        return { label: "NOW", variant: "success" };
    case "PAUSED":     return { label: "Paused", variant: "danger" };
    case "DELAYED":    return { label: "Delayed", variant: "warning" };
    case "WAITING":    return { label: "Waiting", variant: "warning" };
    case "CHECKED_IN": return { label: "Checked in", variant: "warning" };
    case "BOOKED":     return { label: "Booked", variant: "neutral" };
    default:           return { label: s, variant: "neutral" };
  }
}

export default function DoctorQueueScreen({ doctorId, onBack }: { doctorId: number; onBack: () => void }) {
  const { C, T } = useTheme();
  const { t } = useLanguage();  
  const [data, setData] = useState<QueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    try { const r = await api.get(`/api/queue/doctor/${doctorId}/today`); setData(r.data); } catch {}
  }, [doctorId]);
  useEffect(() => { (async () => { await load(); setLoading(false); })(); }, [load]);
  useEffect(() => { const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  async function refresh() { setRefreshing(true); await load(); setRefreshing(false); }

  if (loading) return <Screen><Header title={t("liveQueue")} onBack={onBack} /><ActivityIndicator style={{ marginTop: S.xxxl }} color={C.primary} /></Screen>;
  if (!data) return <Screen><Header title={t("liveQueue")} onBack={onBack} /><Text style={{ padding: S.xxl }}>Queue not available.</Text></Screen>;

  const myToken = data.tokens.find((t) => t.isMe);
  const myShift = (myToken as any)?.shift;
  const DONE = ["COMPLETED", "CANCELLED", "NO_SHOW", "SKIPPED"];
  const visible = data.tokens.filter((t) => {
    if (myToken && myShift && (t as any).shift !== myShift) return false;
    if (myToken && t.tokenNumber > myToken.tokenNumber) return false;
    if (DONE.includes(t.liveStatus)) return false;
    if (!myToken) return ["SERVING", "NOW", "WAITING", "CHECKED_IN", "BOOKED", "PAUSED", "DELAYED"].includes(t.liveStatus);
    return true;
  });

  return (
    <Screen>
      <Header title={data.doctorName} subtitle={`${data.specialization ?? ""} · Room ${data.roomNumber} · ${data.clinicName}`} onBack={onBack} />
      <ScrollView
        contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} />}
      >
        {myToken && myToken.delaySeconds !== undefined && (
          <Card style={{ marginBottom: S.lg }}>
            <Text style={T.micro}>{t("yourToken")}</Text>
            <Text style={{ fontSize: 40, lineHeight: 46, fontWeight: "700", color: C.primary, marginTop: 4, fontVariant: ["tabular-nums"] }}>
              #{myToken.tokenNumber}
            </Text>
            <Text style={[T.h2, { marginTop: 4 }]}>{formatDelay(myToken.delaySeconds)}</Text>
            <Text style={[T.caption, { marginTop: 4 }]}>Position {myToken.position} of {myToken.totalForDay}</Text>
          </Card>
        )}

        <Text style={[T.micro, { marginBottom: S.md }]}>
          {t("aheadOfYou")} · {Math.max(0, visible.length - 1)} {visible.length - 1 === 1 ? "token" : "tokens"}
        </Text>

        {visible.map((t) => {
          const st = statusMeta(t.liveStatus);
          return (
            <Card key={t.appointmentId} style={{
              flexDirection: "row", justifyContent: "space-between", alignItems: "center",
              marginBottom: S.sm,
              borderColor: t.isMe ? C.primary : C.border, borderWidth: t.isMe ? 1.5 : 1,
              backgroundColor: t.isMe ? C.primaryTint : C.surface,
            }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: S.md }}>
                <Text style={{ fontSize: 20, fontWeight: "700", color: t.isMe ? C.primary : C.ink, fontVariant: ["tabular-nums"] }}>
                  #{t.tokenNumber}
                </Text>
                {t.isMe && <Badge label="You" variant="primary" />}
              </View>
              <Badge label={st.label} variant={st.variant} dot />
            </Card>
          );
        })}

        <Text style={[T.caption, { textAlign: "center", marginTop: S.xl, fontStyle: "italic" }]}>
          {t("waitWiselyText")}
        </Text>
      </ScrollView>
    </Screen>
  );
}
