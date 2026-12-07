import { useEffect, useMemo, useState } from "react";
import { View, Text, ActivityIndicator, Alert, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { WebView } from "react-native-webview";
import { Screen, Header, Button } from "../components/ui";
import { api } from "../api/client";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";

type ClinicPin = {
  id: number;
  name: string;
  address: string;
  area: string | null;
  category: string | null;
  rating: number | null;
  ratingCount: number | null;
  latitude: number;
  longitude: number;
};

function safeJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export default function ClinicMapScreen({ onBack, onBookClinic }: {
  onBack: () => void;
  onBookClinic: (id: number) => void;
}) {
  const { C, T } = useTheme();
  const [clinics, setClinics] = useState<ClinicPin[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ClinicPin | null>(null);
  const [mapError, setMapError] = useState(false);
  const [webReady, setWebReady] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get("/api/clinics/map");
        if (active) setClinics(Array.isArray(data.data) ? data.data : []);
      } catch (error: any) {
        if (active) Alert.alert("Clinics unavailable", error?.response?.data?.error || "Could not load clinic locations.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const htmlContent = useMemo(() => {
    const safeClinics = safeJson(clinics);
    return `<!doctype html>
<html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<meta name="referrer" content="strict-origin-when-cross-origin" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
*{box-sizing:border-box}html,body,#map{height:100%;width:100%;margin:0;padding:0;background:#e8edf2}
.leaflet-container{font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#e8edf2}
.leaflet-control-zoom{border:0!important;box-shadow:0 3px 14px #0f172a22!important;border-radius:12px!important;overflow:hidden}
.leaflet-control-zoom a{width:38px!important;height:38px!important;line-height:38px!important;color:#1e293b!important;border:0!important}
.leaflet-control-attribution{font-size:9px!important;background:#ffffffd9!important;border-radius:6px 0 0 0;padding:2px 5px!important}
.pin-wrap{background:transparent;border:0}.clinic-pin{position:relative;display:flex;align-items:center;gap:7px;background:#fff;border:1px solid #e2e8f0;border-radius:24px;padding:6px 11px 6px 7px;box-shadow:0 4px 15px #0f172a2b;white-space:nowrap;color:#172033;font-size:12px;font-weight:700;max-width:190px}.clinic-pin:after{content:'';position:absolute;left:17px;bottom:-6px;width:10px;height:10px;background:#fff;border-right:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;transform:rotate(45deg)}.pin-symbol{height:25px;width:25px;display:grid;place-items:center;border-radius:50%;background:#075ce5;color:white;font-size:15px;flex:none}.clinic-name{overflow:hidden;text-overflow:ellipsis;max-width:135px}.leaflet-marker-icon{transition:filter .18s ease,transform .18s ease}.clinic-pin:active{transform:scale(.97)}
.map-hint{position:absolute;z-index:500;top:14px;left:50%;transform:translateX(-50%);background:#fff;border:1px solid #e5eaf0;border-radius:24px;padding:9px 14px;box-shadow:0 4px 16px #0f172a1a;color:#334155;font:600 12px Inter,system-ui;white-space:nowrap}
</style><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script></head>
<body><div id="map"></div><div class="map-hint" id="hint">⌖ &nbsp;Explore clinics around you</div>
<script>
(function(){
 function start(){
  if(!window.L){document.body.innerHTML='<div style="padding:24px;font:15px Arial;color:#334155">Map could not load. Please check your internet connection.</div>';return;}
  var map=L.map('map',{zoomControl:false,preferCanvas:true,fadeAnimation:true,markerZoomAnimation:true,zoomAnimation:true}).setView([22.3608,91.8317],12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,maxNativeZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',updateWhenIdle:true,keepBuffer:2}).addTo(map);
  L.control.zoom({position:'bottomright'}).addTo(map);
  var clinics=${safeClinics};var bounds=[];var count=0;
  clinics.forEach(function(c){
   var lat=Number(c.latitude),lng=Number(c.longitude);if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat===0||lng===0)return;
   count++;bounds.push([lat,lng]);
   var name=String(c.name||'Clinic').replace(/[&<>"']/g,function(ch){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]});
   var icon=L.divIcon({className:'pin-wrap',html:'<div class="clinic-pin"><span class="pin-symbol">✚</span><span class="clinic-name">'+name+'</span></div>',iconSize:[170,42],iconAnchor:[25,40]});
   L.marker([lat,lng],{icon:icon,riseOnHover:true}).addTo(map).on('click',function(){window.ReactNativeWebView.postMessage(JSON.stringify(c));});
  });
  if(bounds.length>1)map.fitBounds(bounds,{padding:[55,55],maxZoom:14,animate:true,duration:.7});else if(bounds.length===1)map.setView(bounds[0],15,{animate:true});
  document.getElementById('hint').textContent=count?count+' clinic location'+(count===1?'':'s')+' · Tap a pin for details':'No clinic coordinates available';
  setTimeout(function(){map.invalidateSize(true)},220);window.addEventListener('resize',function(){map.invalidateSize()});
 }
 if(document.readyState==='complete')start();else window.addEventListener('load',start);
})();
</script></body></html>`;
  }, [clinics]);

  if (loading) return <Screen><Header title="Clinics on map" onBack={onBack} /><ActivityIndicator style={{ marginTop: S.xxxl }} color={C.primary} /></Screen>;

  return (
    <Screen>
      <Header title="Explore clinics" subtitle="Find a clinic and book your visit" onBack={onBack} />
      <View style={{ flex: 1, backgroundColor: "#e8edf2" }}>
        <WebView
          originWhitelist={["*"]}
          source={{ html: htmlContent, baseUrl: "https://waitwise.local/" }}
          style={{ flex: 1, backgroundColor: "#e8edf2" }}
          javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false}
          mixedContentMode="never" startInLoadingState
          onLoadEnd={() => setWebReady(true)}
          onError={() => setMapError(true)}
          onHttpError={(event) => { if (event.nativeEvent.statusCode >= 400) setMapError(true); }}
          renderLoading={() => <ActivityIndicator style={{ flex: 1 }} color={C.primary} />}
          onMessage={(event) => {
            try { setSelected(JSON.parse(event.nativeEvent.data)); }
            catch { /* Ignore malformed WebView messages. */ }
          }}
        />
        {mapError && (
          <View style={{ position: "absolute", top: S.md, left: S.md, right: S.md, backgroundColor: C.surface, borderRadius: R.md, padding: S.md }}>
            <Text style={[T.caption, { color: C.ink }]}>Map tiles could not load. Check your internet connection.</Text>
          </View>
        )}
        {!mapError && !webReady && <View pointerEvents="none" style={{ position: "absolute", top: S.md, alignSelf: "center", backgroundColor: C.surface, borderRadius: R.full, paddingHorizontal: S.md, paddingVertical: S.xs }}><Text style={[T.caption, { color: C.ink2 }]}>Loading map…</Text></View>}
        {clinics.length === 0 && (
          <View style={{ position: "absolute", top: S.md, left: S.md, right: S.md, backgroundColor: C.surface, borderRadius: R.md, padding: S.md }}>
            <Text style={[T.caption, { color: C.ink }]}>No clinic coordinates are available yet.</Text>
          </View>
        )}
        {selected && (
          <View style={{
            position: "absolute", left: S.lg, right: S.lg, bottom: insets.bottom + S.lg,
            backgroundColor: C.surface, borderRadius: R.xl, padding: S.lg,
            borderWidth: 1, borderColor: C.border,
            shadowColor: "#0F172A", shadowOpacity: 0.16, shadowRadius: 20,
            shadowOffset: { width: 0, height: 7 }, elevation: 10,
          }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: S.md }}>
              <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: C.primaryTint, alignItems: "center", justifyContent: "center" }}><Ionicons name="medical" size={21} color={C.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={T.h3} numberOfLines={1}>{selected.name}</Text>
                <Text style={[T.caption, { marginTop: 4 }]} numberOfLines={2}>{selected.address || selected.area || "Clinic location"}</Text>
                {!!selected.category && <Text style={[T.caption, { color: C.primaryText, marginTop: 4 }]}>{selected.category}</Text>}
              </View>
              <Pressable onPress={() => setSelected(null)} hitSlop={10} style={{ padding: 4 }}><Ionicons name="close" size={20} color={C.ink3} /></Pressable>
            </View>
            <View style={{ flexDirection: "row", gap: S.sm, marginTop: S.md }}>
              <Button title="Close" variant="secondary" onPress={() => setSelected(null)} style={{ flex: 1, height: 46 }} />
              <Button title="Book appointment" icon="calendar-outline" onPress={() => onBookClinic(selected.id)} style={{ flex: 2, height: 46 }} />
            </View>
          </View>
        )}
      </View>
    </Screen>
  );
}
