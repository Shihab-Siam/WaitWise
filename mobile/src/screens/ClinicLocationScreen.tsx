import { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Linking, Alert, ActivityIndicator, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button, LoadingScreen } from "../components/ui";
import { api } from "../api/client";
import { getRoute, RouteResult } from "../services/routing";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";
import { WebView } from "react-native-webview";

type Clinic = { id: number; name: string; address: string; area: string | null; category: string | null; latitude: number; longitude: number };

function safeJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export default function ClinicLocationScreen({ clinicId, onBack, onBook }: {
  clinicId: number; onBack: () => void; onBook: () => void;
}) {
  const { C, T } = useTheme();
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [userLoc, setUserLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [driveRoute, setDriveRoute] = useState<RouteResult | null>(null);
  const [perm, setPerm] = useState<"pending" | "granted" | "denied">("pending");
  const [loading, setLoading] = useState(true);
  const [routeLoading, setRouteLoading] = useState(false);
  const [mapError, setMapError] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setDriveRoute(null);
      setUserLoc(null);
      try {
        const { data } = await api.get(`/api/clinics/${clinicId}`);
        const clinicData = data.clinic as Clinic;
        if (!active) return;
        setClinic(clinicData);
        setLoading(false);
        setRouteLoading(true);

        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!active) return;
        if (status !== "granted") { setPerm("denied"); return; }
        setPerm("granted");

        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!active) return;
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLoc(loc);
        const route = await getRoute(loc.lat, loc.lng, Number(clinicData.latitude), Number(clinicData.longitude));
        if (active) setDriveRoute(route);
      } catch {
        if (active && !clinic) setClinic(null);
      } finally {
        if (active) { setLoading(false); setRouteLoading(false); }
      }
    })();
    return () => { active = false; };
  }, [clinicId]);

  async function openInGoogleMaps() {
    if (!clinic) return;
    const destination = `${Number(clinic.latitude)},${Number(clinic.longitude)}`;
    const origin = userLoc ? `&origin=${encodeURIComponent(`${userLoc.lat},${userLoc.lng}`)}` : "";
    // Google Maps universal directions link opens the native app when present
    // and falls back to Google Maps in the browser otherwise.
    const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}${origin}&travelmode=driving`;
    try { await Linking.openURL(url); }
    catch { Alert.alert("Couldn't open Google Maps", "Please check that Google Maps or a web browser is available."); }
  }

  const htmlContent = useMemo(() => {
    if (!clinic) return "";
    const clinicPoint = [Number(clinic.latitude), Number(clinic.longitude)];
    const userPoint = userLoc ? [userLoc.lat, userLoc.lng] : null;
    const routePoints = driveRoute?.polyline?.map(point => [point.latitude, point.longitude]) ?? [];

    return `<!doctype html><html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<meta name="referrer" content="strict-origin-when-cross-origin" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
*{box-sizing:border-box}html,body,#map{height:100%;width:100%;padding:0;margin:0;background:#e8edf2}.leaflet-container{font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#e8edf2}
.leaflet-control-attribution{font-size:9px!important;background:#ffffffd9!important;border-radius:6px 0 0 0;padding:2px 5px!important}.leaflet-control-zoom{border:0!important;border-radius:12px!important;overflow:hidden;box-shadow:0 3px 14px #0f172a24!important}.leaflet-control-zoom a{width:36px!important;height:36px!important;line-height:36px!important;border:0!important;color:#1e293b!important}
.clinic-marker{width:44px;height:44px;border-radius:50% 50% 50% 8px;transform:rotate(-45deg);background:#075ce5;border:3px solid #fff;box-shadow:0 5px 16px #0f172a45;display:grid;place-items:center}.clinic-marker span{transform:rotate(45deg);color:#fff;font:700 20px Arial}.user-marker{width:22px;height:22px;border:4px solid #fff;border-radius:50%;background:#1685f8;box-shadow:0 0 0 7px #1685f833,0 2px 8px #0f172a55}
.route-label{position:absolute;z-index:500;top:12px;left:12px;background:#fff;border:1px solid #e6ebf0;border-radius:22px;padding:8px 12px;box-shadow:0 3px 14px #0f172a1c;font:600 11px Inter,system-ui;color:#334155}
</style><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script></head><body><div id="map"></div><div class="route-label">${userPoint && routePoints.length ? "● &nbsp; Route to clinic" : "✚ &nbsp; Clinic location"}</div>
<script>
(function(){function start(){if(!window.L){document.body.innerHTML='<div style="padding:20px;font:14px Arial;color:#334155">Map could not load. Check your internet connection.</div>';return;}
var map=L.map('map',{zoomControl:false,preferCanvas:true,fadeAnimation:true,zoomAnimation:true,markerZoomAnimation:true});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,maxNativeZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',updateWhenIdle:true,keepBuffer:2}).addTo(map);
L.control.zoom({position:'bottomright'}).addTo(map);var clinic=${safeJson(clinicPoint)};var user=${safeJson(userPoint)};var route=${safeJson(routePoints)};var bounds=[];
var clinicIcon=L.divIcon({className:'',html:'<div class="clinic-marker"><span>✚</span></div>',iconSize:[44,44],iconAnchor:[22,40]});L.marker(clinic,{icon:clinicIcon,zIndexOffset:500}).addTo(map).bindPopup(${safeJson(clinic.name)});bounds.push(clinic);
if(user){var userIcon=L.divIcon({className:'',html:'<div class="user-marker"></div>',iconSize:[22,22],iconAnchor:[11,11]});L.marker(user,{icon:userIcon,zIndexOffset:600}).addTo(map).bindPopup('Your location');bounds.push(user);}
if(route.length>1){L.polyline(route,{color:'#ffffff',weight:11,opacity:.96,lineCap:'round',lineJoin:'round',smoothFactor:1.4}).addTo(map);L.polyline(route,{color:'#1769e8',weight:6,opacity:.96,lineCap:'round',lineJoin:'round',smoothFactor:1.4}).addTo(map);route.forEach(function(p){bounds.push(p)});}
if(bounds.length>1)map.fitBounds(bounds,{padding:[48,48],maxZoom:15,animate:true,duration:.8});else map.setView(clinic,15,{animate:true});
setTimeout(function(){map.invalidateSize(true)},220);window.addEventListener('resize',function(){map.invalidateSize()});
}if(document.readyState==='complete')start();else window.addEventListener('load',start);})();
</script></body></html>`;
  }, [clinic, userLoc, driveRoute]);

  if (loading) return <LoadingScreen />;
  if (!clinic) return <Screen><Header title="Location" onBack={onBack} /><Text style={{ padding: S.lg }}>Clinic not found.</Text></Screen>;

  const hasRoute = !!driveRoute && driveRoute.polyline.length > 1;

  return (
    <Screen>
      <Header title={clinic.name} subtitle={[clinic.area, clinic.category].filter(Boolean).join(" · ")} onBack={onBack} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + S.xxl }} showsVerticalScrollIndicator={false}>
        <View style={{ height: 340, margin: S.md, borderRadius: R.xl, overflow: "hidden", backgroundColor: "#e8edf2", borderWidth: 1, borderColor: C.border }}>
          <WebView
            originWhitelist={["*"]} source={{ html: htmlContent, baseUrl: "https://waitwise.local/" }}
            style={{ flex: 1, backgroundColor: "#e8edf2" }} javaScriptEnabled domStorageEnabled
            startInLoadingState scrollEnabled={false} bounces={false} mixedContentMode="never"
            onError={() => setMapError(true)}
            renderLoading={() => <ActivityIndicator style={{ flex: 1 }} color={C.primary} />}
            onHttpError={(event) => { if (event.nativeEvent.statusCode >= 400) setMapError(true); }}
          />
          {mapError && <View style={{ position: "absolute", left: S.md, right: S.md, top: S.md, backgroundColor: C.surface, padding: S.md, borderRadius: R.md }}><Text style={T.caption}>Map tiles could not load. Check your internet connection.</Text></View>}
        </View>

        <View style={{ paddingHorizontal: S.lg }}>
          <Card style={{ marginBottom: S.md }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: S.sm }}>
              <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: C.primaryTint, alignItems: "center", justifyContent: "center" }}><Ionicons name="location" size={20} color={C.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={T.micro}>CLINIC ADDRESS</Text>
                <Text style={[T.body, { marginTop: 3 }]}>{clinic.address}</Text>
              </View>
            </View>

            {routeLoading && userLoc && (
              <View style={{ marginTop: S.lg, flexDirection: "row", alignItems: "center", gap: S.sm }}><ActivityIndicator size="small" color={C.primary} /><Text style={T.caption}>Finding the best driving route…</Text></View>
            )}

            {hasRoute && (
              <View style={{ marginTop: S.lg, paddingTop: S.md, borderTopWidth: 1, borderTopColor: C.border }}>
                <Text style={T.micro}>DRIVING ROUTE FROM YOUR LOCATION</Text>
                <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.md }}>
                  <MetricCard icon="navigate-outline" value={`${driveRoute!.distanceKm.toFixed(1)} km`} label="Route distance" />
                  <MetricCard icon="time-outline" value={`${driveRoute!.durationMin} min`} label="Estimated time" />
                </View>
                <Text style={[T.caption, { fontSize: 10, color: C.ink3, marginTop: S.sm }]}>Route estimate; live traffic is not included.</Text>
              </View>
            )}

            {perm === "denied" && <Text style={[T.caption, { marginTop: S.md }]}>Allow location access to see a route from your current position.</Text>}
            {perm === "granted" && userLoc && !routeLoading && !hasRoute && <Text style={[T.caption, { marginTop: S.md, color: C.warning }]}>A driving route is temporarily unavailable. No straight-line distance or invented travel time is shown.</Text>}
          </Card>

          <Button title="Open turn-by-turn directions in Google Maps" icon="navigate-outline" onPress={openInGoogleMaps} variant="secondary" style={{ marginBottom: S.sm }} />
          <Button title="Book appointment here" icon="calendar-outline" onPress={onBook} />
        </View>
      </ScrollView>
    </Screen>
  );
}

function MetricCard({ icon, value, label }: { icon: any; value: string; label: string }) {
  const { C, T } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: C.surfaceMuted, borderRadius: R.md, padding: S.md, alignItems: "center" }}>
      <Ionicons name={icon} size={19} color={C.primary} />
      <Text style={[T.h2, { marginTop: 5, fontVariant: ["tabular-nums"] }]}>{value}</Text>
      <Text style={[T.caption, { fontSize: 11, textAlign: "center", marginTop: 2 }]}>{label}</Text>
    </View>
  );
}
