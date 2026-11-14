import { useEffect, useState, useCallback } from "react";
import { View, Text, ScrollView, ActivityIndicator, Pressable, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button, Section, LoadingScreen } from "../components/ui";
import { api } from "../api/client";
import { S, R } from "../theme";
import { useLanguage } from "../LanguageProvider";
import { useTheme } from "../ThemeProvider";

function extractYouTubeId(url: string) {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com")) return u.searchParams.get("v");
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1);
  } catch {}
  return null;
}

export default function ClinicDetailsScreen({ clinicId, onBack, onOpenLocation }: {
  clinicId: number; onBack: () => void; onOpenLocation: () => void;
}) {
  const { C, T } = useTheme();
  const { t } = useLanguage();
  const [clinic, setClinic] = useState<any>(null);
  const [media, setMedia] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    try {
      const { data: cd } = await api.get(`/api/clinics/${clinicId}`);
      setClinic(cd.clinic);
      const { data: md } = await api.get(`/api/clinics/${clinicId}/media`);
      setMedia(md.data || []);
    } catch {} 
  }, [clinicId]);

  useEffect(() => {
    (async () => {
      await load();
      setLoading(false);
    })();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (loading) return <LoadingScreen />;
  if (!clinic) return <Screen><Header title={t("clinic")} onBack={onBack} /><Text style={{ padding: S.lg }}>Clinic not found.</Text></Screen>;

  const info = [
    { label: t("address"), value: clinic.address },
    { label: t("phone"), value: clinic.phone },
    { label: t("openHours"), value: clinic.generalHours },
  ].filter((i) => !!i.value);

  return (
    <Screen>
      <Header title={clinic.name} subtitle={[clinic.area, clinic.category].filter(Boolean).join(" · ")} onBack={onBack} />
      <ScrollView 
        contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} />}
      >
        <Card style={{ marginBottom: S.md }}>
          {info.map((i, idx) => (
            <View key={i.label} style={{ marginTop: idx === 0 ? 0 : S.md }}>
              <Text style={T.micro}>{i.label}</Text>
              <Text style={[T.body, { marginTop: 4 }]}>{i.value}</Text>
            </View>
          ))}

          {clinic.rating != null && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: S.md }}>
              <Ionicons name="star" size={16} color={C.warning} />
              <Text style={T.bodyStrong}>{clinic.rating}</Text>
              <Text style={T.caption}>({clinic.ratingCount ?? 0} {t("reviews")})</Text>
            </View>
          )}

          <View style={{ marginTop: S.lg }}>
            <Button title={t("viewOnMap")} icon="map-outline" variant="secondary" onPress={onOpenLocation} />
          </View>
        </Card>

        {media.length > 0 && (
          <>
            <Section title={t("clinicIntro")} />
            {media.map((m) => {
              const vid = m.type === "VIDEO" ? extractYouTubeId(m.url) : null;
              if (!vid) return null;
              const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#000;"><iframe width="100%" height="220" src="https://www.youtube.com/embed/${vid}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></body></html>`;
              return (
                <View key={m.id} style={{ marginBottom: S.md, height: 220, borderRadius: R.lg, overflow: "hidden" }}>
                  <WebView source={{ html }} style={{ flex: 1 }} javaScriptEnabled domStorageEnabled allowsFullscreenVideo originWhitelist={["*"]} />
                </View>
              );
            })}
          </>
        )}
        {media.length === 0 && (
          <Text style={[T.caption, { marginTop: S.lg }]}>{t("noMedia")}</Text>
        )}
      </ScrollView>
    </Screen>
  );
}
