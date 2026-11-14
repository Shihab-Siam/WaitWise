import { useEffect, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button, Badge } from "../components/ui";
import { api } from "../api/client";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";
import { WebView } from "react-native-webview";

let MapView: any = null, Marker: any = null, UrlTile: any = null;
try { const m = require("react-native-maps"); MapView = m.default; Marker = m.Marker; UrlTile = m.UrlTile; } catch {}

type ClinicPin = { id: number; name: string; address: string; area: string | null; category: string | null; rating: number | null; ratingCount: number | null; latitude: number; longitude: number };

export default function ClinicMapScreen({ onBack, onBookClinic }: {
  onBack: () => void; onBookClinic: (id: number) => void;
}) {
  const { C, T } = useTheme();
  const [clinics, setClinics] = useState<ClinicPin[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ClinicPin | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    (async () => {
      try { const { data } = await api.get("/api/clinics/map"); setClinics(data.data || []); } catch {} finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <Screen><Header title={t("clinicsOnMap")} onBack={onBack} /><ActivityIndicator style={{ marginTop: S.xxxl }} color={C.primary} /></Screen>;

  if (!MapView) {
    return (
      <Screen>
        <Header title="Clinics on map" onBack={onBack} />
        <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }}>
          <Card style={{ alignItems: "center", paddingVertical: S.xxxl }}>
            <Ionicons name="map-outline" size={32} color={C.ink3} />
            <Text style={[T.bodyStrong, { marginTop: S.sm }]}>Map requires a development build</Text>
            <Text style={[T.caption, { textAlign: "center", marginTop: 4 }]}>Native maps aren't bundled inside Expo Go. Build the APK to see the map.</Text>
          </Card>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title={t("clinicsOnMap")} subtitle={t("clinicsInCity", { count: clinics.length })} onBack={onBack} />
      <View style={{ flex: 1 }}>
        <MapView style={{ flex: 1 }} initialRegion={{ latitude: 22.3608, longitude: 91.8317, latitudeDelta: 0.08, longitudeDelta: 0.08 }}>
          <UrlTile urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maximumZ={19} flipY={false} />
          {clinics.map((c) => (
            <Marker key={c.id} coordinate={{ latitude: c.latitude, longitude: c.longitude }} onPress={() => setSelected(c)}>
              <View style={{ backgroundColor: C.primary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, borderWidth: 2, borderColor: C.white }}>
                <Text style={{ color: C.white, fontWeight: "700", fontSize: 11 }}>{c.name.split(" ")[0]}</Text>
              </View>
            </Marker>
          ))}
        </MapView>

        {selected && (
          <View style={{
            position: "absolute", left: S.lg, right: S.lg, bottom: insets.bottom + S.lg,
            backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg,
            borderWidth: 1, borderColor: C.border,
            shadowColor: "#0F172A", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8,
          }}>
            <Text style={T.h3}>{selected.name}</Text>
            {selected.rating != null && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
                <Ionicons name="star" size={14} color={C.warning} />
                <Text style={T.captionStrong}>{selected.rating}</Text>
                {selected.ratingCount != null && <Text style={T.caption}>({selected.ratingCount})</Text>}
              </View>
            )}
            <Text style={[T.caption, { marginTop: 6 }]}>{selected.address}</Text>
            <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.md }}>
              <Button title={t("dismiss")} variant="secondary" onPress={() => setSelected(null)} style={{ flex: 1, height: 44 }} />
              <Button title={t("bookHere")} onPress={() => onBookClinic(selected.id)} style={{ flex: 2, height: 44 }} />
            </View>
          </View>
        )}
      </View>
    </Screen>
  );
}
