import { useEffect, useState } from "react";
import { View, Text, ScrollView, Linking, Alert, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button, LoadingScreen } from "../components/ui";
import { api } from "../api/client";
import { getRoute, RouteResult } from "../services/routing";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";

let MapView: any = null, Marker: any = null, Polyline: any = null, UrlTile: any = null;
try { const m = require("react-native-maps"); MapView = m.default; Marker = m.Marker; Polyline = m.Polyline; UrlTile = m.UrlTile; } catch {}

type Clinic = { id: number; name: string; address: string; area: string | null; category: string | null; latitude: number; longitude: number };

export default function ClinicLocationScreen({ clinicId, onBack, onBook }: {
  clinicId: number; onBack: () => void; onBook: () => void;
}) {
  const { C, T } = useTheme();
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [userLoc, setUserLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [driveRoute, setDriveRoute] = useState<RouteResult | null>(null);
  const [walkRoute, setWalkRoute] = useState<RouteResult | null>(null);
  const [perm, setPerm] = useState<"pending" | "granted" | "denied">("pending");
  const [loading, setLoading] = useState(true);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/api/clinics/${clinicId}`);
        setClinic(data.clinic);
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") { setPerm("denied"); setLoading(false); return; }
        setPerm("granted");
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLoc(loc);
        const [d, w] = await Promise.all([
          getRoute(loc.lat, loc.lng, data.clinic.latitude, data.clinic.longitude, "driving"),
          getRoute(loc.lat, loc.lng, data.clinic.latitude, data.clinic.longitude, "foot"),
        ]);
        setDriveRoute(d); setWalkRoute(w);
      } catch {} finally { setLoading(false); }
    })();
  }, [clinicId]);

  function openInGoogleMaps() {
    if (!clinic || !userLoc) return;
    const url = `https://www.google.com/maps/dir/?api=1&origin=${userLoc.lat},${userLoc.lng}&destination=${clinic.latitude},${clinic.longitude}&travelmode=driving`;
    Linking.openURL(url).catch(() => Alert.alert("Couldn't open Google Maps"));
  }

  if (loading) return <LoadingScreen />;
  if (!clinic) return <Screen><Header title="Location" onBack={onBack} /><Text style={{ padding: S.lg }}>Clinic not found.</Text></Screen>;

  const fallback = !MapView;

  return (
    <Screen>
      <Header title={clinic.name} subtitle={[clinic.area, clinic.category].filter(Boolean).join(" · ")} onBack={onBack} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + S.xxl }}>

        {!fallback ? (
          <View style={{ height: 260, margin: S.lg, borderRadius: R.lg, overflow: "hidden" }}>
            <MapView style={{ flex: 1 }} mapType="none" initialRegion={{ latitude: clinic.latitude, longitude: clinic.longitude, latitudeDelta: 0.05, longitudeDelta: 0.05 }}>
              <UrlTile urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maximumZ={19} flipY={false} />
              <Marker coordinate={{ latitude: clinic.latitude, longitude: clinic.longitude }} title={clinic.name} pinColor="red" />
              {userLoc && <Marker coordinate={{ latitude: userLoc.lat, longitude: userLoc.lng }} title="You" pinColor="blue" />}
              {driveRoute && driveRoute.polyline.length > 0 && <Polyline coordinates={driveRoute.polyline} strokeColor={C.primary} strokeWidth={4} />}
            </MapView>
          </View>
        ) : (
          <Card style={{ margin: S.lg, alignItems: "center" }}>
            <Ionicons name="map-outline" size={32} color={C.ink3} />
            <Text style={[T.bodyStrong, { marginTop: S.sm }]}>Map preview unavailable in Expo Go</Text>
            <Text style={[T.caption, { textAlign: "center", marginTop: 4 }]}>Distance and directions still work below. Build the APK to see the map.</Text>
          </Card>
        )}

        <View style={{ paddingHorizontal: S.lg }}>
          <Card style={{ marginBottom: S.md }}>
            <Text style={T.micro}>Address</Text>
            <Text style={[T.body, { marginTop: 4 }]}>{clinic.address}</Text>

            {perm === "granted" && driveRoute && walkRoute && (
              <View style={{ marginTop: S.lg }}>
                <Text style={T.micro}>From your location</Text>
                <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.sm }}>
                  <MetricCard icon="location-outline" value={`${driveRoute.distanceKm.toFixed(1)}`} label="km by road" />
                  <MetricCard icon="car-outline" value={`${driveRoute.durationMin}`} label="min drive" hint="with traffic" />
                  <MetricCard icon="walk-outline" value={`${walkRoute.durationMin}`} label="min walk" />
                </View>
                <Text style={[T.caption, { fontSize: 11, textAlign: "center", marginTop: S.md, color: C.ink3 }]}>
                  Real road distance · OpenRouteService
                </Text>
              </View>
            )}
            {perm === "denied" && (
              <View style={{ backgroundColor: C.warningBg, padding: S.md, borderRadius: R.md, marginTop: S.md }}>
                <Text style={[T.caption, { color: C.warning }]}>Enable location to see distance and travel time.</Text>
              </View>
            )}
            {perm === "pending" && <ActivityIndicator style={{ marginTop: S.md }} color={C.primary} />}
          </Card>

          <Button title="Open in Google Maps" icon="open-outline" variant="secondary" onPress={openInGoogleMaps} style={{ marginBottom: S.sm }} />
          <Button title="Book appointment here" icon="calendar-outline" onPress={onBook} />
        </View>
      </ScrollView>
    </Screen>
  );
}

function MetricCard({ icon, value, label, hint }: { icon: any; value: string; label: string; hint?: string }) {
  const { C, T } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: C.surfaceMuted, borderRadius: R.md, padding: S.md, alignItems: "center" }}>
      <Ionicons name={icon} size={20} color={C.ink2} />
      <Text style={[T.h2, { marginTop: 4, fontVariant: ["tabular-nums"] }]}>{value}</Text>
      <Text style={[T.caption, { fontSize: 11, textAlign: "center" }]}>{label}</Text>
      {hint && <Text style={[T.caption, { fontSize: 10, color: C.ink3, marginTop: 2 }]}>{hint}</Text>}
    </View>
  );
}
