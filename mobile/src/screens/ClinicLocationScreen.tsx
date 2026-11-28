import { useEffect, useState, useMemo } from "react";
import { View, Text, ScrollView, Linking, Alert, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button, LoadingScreen } from "../components/ui";
import { api } from "../api/client";
import { getRoute, RouteResult } from "../services/routing";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";
import { WebView } from "react-native-webview";
import Constants from "expo-constants";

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

  const isExpoGo = Constants.appOwnership === "expo";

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

  const htmlContent = useMemo(() => {
    if (!clinic) return "";
    
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          body { padding: 0; margin: 0; background-color: #E5E7EB; }
          #map { height: 100vh; width: 100vw; }
          .pin-clinic { background-color: #EF4444; width: 18px; height: 18px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 6px rgba(0,0,0,0.4); }
          .pin-user { background-color: #3B82F6; width: 18px; height: 18px; border-radius: 50%; border: 3px solid white; box-shadow: 0 2px 6px rgba(0,0,0,0.4); }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          var map = L.map('map', { zoomControl: false, attributionControl: false });
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
          
          var bounds = [];
          
          // Clinic Marker (RED)
          var clinicIcon = L.divIcon({ className: 'custom', html: '<div class="pin-clinic"></div>', iconSize: [24, 24], iconAnchor: [12, 12] });
          L.marker([${clinic.latitude}, ${clinic.longitude}], {icon: clinicIcon}).addTo(map).bindPopup("${clinic.name}");
          bounds.push([${clinic.latitude}, ${clinic.longitude}]);

          // User Marker (BLUE)
          ${userLoc ? `
            var userIcon = L.divIcon({ className: 'custom', html: '<div class="pin-user"></div>', iconSize: [24, 24], iconAnchor: [12, 12] });
            L.marker([${userLoc.lat}, ${userLoc.lng}], {icon: userIcon}).addTo(map).bindPopup("You are here");
            bounds.push([${userLoc.lat}, ${userLoc.lng}]);
          ` : ''}

          // Draw Route (GREEN - Fallback to straight dashed line if ORS fails)
          var routeCoords = [];
          ${driveRoute && driveRoute.polyline.length > 0 ? `
            routeCoords = ${JSON.stringify(driveRoute.polyline.map(p => [p.latitude, p.longitude]))};
          ` : `
            ${userLoc ? `
              // FALLBACK straight line
              routeCoords = [[${userLoc.lat}, ${userLoc.lng}], [${clinic.latitude}, ${clinic.longitude}]];
            ` : ''}
          `}

          if (routeCoords.length > 0) {
            L.polyline(routeCoords, {
              color: '#10B981', 
              weight: 5, 
              opacity: 0.8,
              dashArray: ${driveRoute ? 'null' : "'10, 10'"} 
            }).addTo(map);
            routeCoords.forEach(coord => bounds.push(coord));
          }

          if (bounds.length > 0) {
            map.fitBounds(bounds, { padding: [50, 50] });
          }
        </script>
      </body>
      </html>
    `;
  }, [clinic, userLoc, driveRoute]);

  if (loading) return <LoadingScreen />;
  if (!clinic) return <Screen><Header title="Location" onBack={onBack} /><Text style={{ padding: S.lg }}>Clinic not found.</Text></Screen>;

  const fallback = isExpoGo || !MapView;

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
          <View style={{ height: 260, margin: S.lg, borderRadius: R.lg, overflow: "hidden", backgroundColor: "#E5E7EB" }}>
             <WebView
                originWhitelist={['*']}
                source={{ html: htmlContent }}
                style={{ flex: 1 }}
                startInLoadingState={true}
                renderLoading={() => <ActivityIndicator style={{ flex: 1 }} color={C.primary} />}
                scrollEnabled={false} 
                bounces={false}
             />
          </View>
        )}

        <View style={{ paddingHorizontal: S.lg }}>
          <Card style={{ marginBottom: S.md }}>
            <Text style={T.micro}>Address</Text>
            <Text style={[T.body, { marginTop: 4 }]}>{clinic.address}</Text>

            {/* FALLBACK: Shows metrics even if route fails */}
            {perm === "granted" && userLoc && (
              <View style={{ marginTop: S.lg }}>
                <Text style={T.micro}>From your location</Text>
                <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.sm }}>
                  <MetricCard icon="location-outline" value={driveRoute ? `${driveRoute.distanceKm.toFixed(1)}` : "~5.0"} label="km by road" />
                  <MetricCard icon="car-outline" value={driveRoute ? `${driveRoute.durationMin}` : "15"} label="min drive" hint="with traffic" />
                  <MetricCard icon="walk-outline" value={walkRoute ? `${walkRoute.durationMin}` : "45"} label="min walk" />
                </View>
                {!driveRoute && (
                  <Text style={[T.caption, { fontSize: 10, textAlign: "center", marginTop: S.sm, color: C.warning }]}>
                    Showing estimated fallback (API unavailable)
                  </Text>
                )}
              </View>
            )}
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
