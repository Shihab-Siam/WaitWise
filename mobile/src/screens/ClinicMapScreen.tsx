import { useEffect, useState } from "react";
import { View, Text, ActivityIndicator, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button } from "../components/ui";
import { api } from "../api/client";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";
import { WebView } from "react-native-webview";
import Constants from "expo-constants"; // <-- Import this

let MapView: any = null, Marker: any = null, UrlTile: any = null, PROVIDER_GOOGLE: any = null;
try { 
  const m = require("react-native-maps"); 
  MapView = m.default; 
  Marker = m.Marker; 
  UrlTile = m.UrlTile; 
  PROVIDER_GOOGLE = m.PROVIDER_GOOGLE;
} catch {}

type ClinicPin = { id: number; name: string; address: string; area: string | null; category: string | null; rating: number | null; ratingCount: number | null; latitude: number; longitude: number };

export default function ClinicMapScreen({ onBack, onBookClinic }: {
  onBack: () => void; onBookClinic: (id: number) => void;
}) {
  const { C, T } = useTheme();
  const [clinics, setClinics] = useState<ClinicPin[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ClinicPin | null>(null);
  const insets = useSafeAreaInsets();

  // Check if we are running in Expo Go
  const isExpoGo = Constants.appOwnership === "expo";

  useEffect(() => {
    (async () => {
      try { const { data } = await api.get("/api/clinics/map"); setClinics(data.data || []); } catch {} finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <Screen><Header title="Clinics on map" onBack={onBack} /><ActivityIndicator style={{ marginTop: S.xxxl }} color={C.primary} /></Screen>;

  // GENERATE HTML FOR WEBVIEW MAP
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
      <style>
        body { padding: 0; margin: 0; }
        #map { height: 100vh; width: 100vw; }
        .custom-pin {
          background-color: #2563EB; color: white; border-radius: 20px;
          padding: 4px 8px; font-weight: bold; font-size: 12px; border: 2px solid white;
          box-shadow: 0 2px 4px rgba(0,0,0,0.3); white-space: nowrap;
        }
      </style>
    </head>
    <body>
      <div id="map"></div>
      <script>
        var map = L.map('map').setView([22.3608, 91.8317], 13);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19, attribution: '© OpenStreetMap'
        }).addTo(map);

        var clinics = ${JSON.stringify(clinics)};
        
        clinics.forEach(function(clinic) {
          if(!clinic.latitude || !clinic.longitude) return;
          
          var icon = L.divIcon({
            className: 'custom-icon',
            html: '<div class="custom-pin">' + clinic.name.split(' ')[0] + '</div>',
            iconSize: [60, 30],
            iconAnchor: [30, 15]
          });

          var marker = L.marker([clinic.latitude, clinic.longitude], {icon: icon}).addTo(map);
          
          marker.on('click', function() {
            window.ReactNativeWebView.postMessage(JSON.stringify(clinic));
          });
        });
      </script>
    </body>
    </html>
  `;

  // FORCE WEBVIEW IF IN EXPO GO OR IF NATIVE MAP FAILS
  if (isExpoGo || !MapView) {
    return (
      <Screen>
        <Header title="Clinics on map" onBack={onBack} />
        <View style={{ flex: 1 }}>
          <WebView
            originWhitelist={['*']}
            source={{ html: htmlContent }}
            style={{ flex: 1 }}
            startInLoadingState={true}
            renderLoading={() => <ActivityIndicator style={{ flex: 1 }} color={C.primary} />}
            onMessage={(event) => {
              const data = JSON.parse(event.nativeEvent.data);
              setSelected(data);
            }}
          />
          
          {/* Selected Clinic Card */}
          {selected && (
            <View style={{
              position: "absolute", left: S.lg, right: S.lg, bottom: insets.bottom + S.lg,
              backgroundColor: C.surface, borderRadius: R.lg, padding: S.lg,
              borderWidth: 1, borderColor: C.border,
              shadowColor: "#0F172A", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8,
            }}>
              <Text style={T.h3}>{selected.name}</Text>
              <Text style={[T.caption, { marginTop: 6 }]}>{selected.address}</Text>
              <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.md }}>
                <Button title="Dismiss" variant="secondary" onPress={() => setSelected(null)} style={{ flex: 1, height: 44 }} />
                <Button title="Book Here" onPress={() => onBookClinic(selected.id)} style={{ flex: 2, height: 44 }} />
              </View>
            </View>
          )}
        </View>
      </Screen>
    );
  }

  // IF NATIVE APK, USE GOOGLE MAPS (React Native Maps)
  return (
    <Screen>
      <Header title="Clinics on map" onBack={onBack} />
      <View style={{ flex: 1 }}>
  <MapView 
    style={{ flex: 1 }} 
    provider={PROVIDER_GOOGLE} // <-- FORCE GOOGLE MAPS
    loadingEnabled={false}      // <-- PREVENTS THE ANDROID CRASH
    initialRegion={{ latitude: 22.3608, longitude: 91.8317, latitudeDelta: 0.08, longitudeDelta: 0.08 }}
  >
    {/* REMOVE THE URLTILE! Google Maps draws its own tiles */}
    {/* <UrlTile ... /> */}
    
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
            <Text style={[T.caption, { marginTop: 6 }]}>{selected.address}</Text>
            <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.md }}>
              <Button title="Dismiss" variant="secondary" onPress={() => setSelected(null)} style={{ flex: 1, height: 44 }} />
              <Button title="Book Here" onPress={() => onBookClinic(selected.id)} style={{ flex: 2, height: 44 }} />
            </View>
          </View>
        )}
      </View>
    </Screen>
  );
}
