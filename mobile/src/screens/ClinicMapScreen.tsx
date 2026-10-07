
import { useEffect, useState } from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { api } from "../api/client";

// Lazy-load native maps — not available in Expo Go
let MapView: any = null;
let Marker: any = null;
let Polyline: any = null;
let UrlTile: any = null;
let PROVIDER_GOOGLE: any = null;
try {
  const maps = require("react-native-maps");
  MapView = maps.default;
  Marker = maps.Marker;
  Polyline = maps.Polyline;
  UrlTile = maps.UrlTile;
  PROVIDER_GOOGLE = maps.PROVIDER_GOOGLE;
} catch {
  // Expo Go — native maps unavailable
}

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

export default function ClinicMapScreen({
  onBack,
  onBookClinic,
}: {
  onBack: () => void;
  onBookClinic: (clinicId: number) => void;
}) {
  const [clinics, setClinics] = useState<ClinicPin[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ClinicPin | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/api/clinics/map");
        setClinics(data.data || []);
      } catch (err: any) {
        console.log("[map] load err", err?.response?.data || err.message);
      }
      setLoading(false);
    })();
  }, []);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

if (!MapView) {
  return (
    <View style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={{ paddingTop: 50, paddingHorizontal: 16, paddingBottom: 16 }}>
        <Pressable onPress={onBack} style={{ marginBottom: 12 }}>
          <Text style={{ color: "#2563EB", fontWeight: "600" }}>← Back</Text>
        </Pressable>
        <Text style={{ fontSize: 22, fontWeight: "700" }}>Clinic Location</Text>
      </View>

      <View style={{ flex: 1, justifyContent: "center", padding: 24 }}>
        <Text style={{ fontSize: 40, textAlign: "center", marginBottom: 12 }}>🗺️</Text>
        <Text style={{ fontSize: 18, fontWeight: "700", textAlign: "center", marginBottom: 8 }}>
          Map requires a development build
        </Text>
        <Text style={{ color: "#6B7280", textAlign: "center", marginBottom: 24 }}>
          Native maps aren't bundled inside Expo Go. Distance, directions, and ETA
          still work — build the APK to see the map itself.
        </Text>

        {clinic?.address && (
          <View style={{ backgroundColor: "white", padding: 16, borderRadius: 12, marginBottom: 12 }}>
            <Text style={{ fontSize: 12, color: "#6B7280", marginBottom: 4 }}>ADDRESS</Text>
            <Text style={{ fontSize: 14, color: "#374151" }}>{clinic.address}</Text>
          </View>
        )}

        {route && (
          <View style={{ backgroundColor: "white", padding: 16, borderRadius: 12 }}>
            <Text style={{ fontSize: 12, color: "#6B7280", marginBottom: 4 }}>ROUTE</Text>
            <Text style={{ fontSize: 20, fontWeight: "700", color: "#2563EB" }}>
              {route.distanceKm.toFixed(1)} km · {route.durationMin} min
            </Text>
            <Text style={{ fontSize: 12, color: "#9CA3AF", marginTop: 4 }}>
              Driving, adjusted for local traffic
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 16, paddingTop: 50, backgroundColor: "#2563EB" }}>
        <Pressable onPress={onBack}>
          <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
        </Pressable>
        <Text style={{ color: "white", fontSize: 22, fontWeight: "700", marginTop: 8 }}>
          Clinics on Map
        </Text>
        <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
          {clinics.length} clinics in Chittagong
        </Text>
      </View>

      <MapView
        style={{ flex: 1 }}
        initialRegion={{
          latitude: 22.3608,
          longitude: 91.8317,
          latitudeDelta: 0.08,
          longitudeDelta: 0.08,
        }}
      >
	<UrlTile
	    urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
	    maximumZ={19}
	    flipY={false}
        />
        {clinics.map((c) => (
          <Marker
            key={c.id}
            coordinate={{ latitude: c.latitude, longitude: c.longitude }}
            onPress={() => setSelected(c)}
          >
            <View
              style={{
                backgroundColor: "#2563EB",
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 16,
                borderWidth: 2,
                borderColor: "white",
              }}
            >
              <Text style={{ color: "white", fontWeight: "700", fontSize: 11 }}>
                🏥 {c.name.split(" ")[0]}
              </Text>
            </View>
          </Marker>
        ))}
      </MapView>

      {selected && (
        <View
          style={{
            position: "absolute",
            bottom: 24,
            left: 16,
            right: 16,
            backgroundColor: "white",
            padding: 16,
            borderRadius: 14,
            shadowColor: "#000",
            shadowOpacity: 0.2,
            shadowRadius: 12,
            elevation: 6,
          }}
        >
          <Text style={{ fontWeight: "700", fontSize: 16 }}>{selected.name}</Text>
          {selected.rating != null && (
            <View style={{ flexDirection: "row", alignItems: "center", marginTop: 2 }}>
              <Text style={{ color: "#F59E0B", fontSize: 14 }}>★</Text>
              <Text style={{ fontWeight: "700", marginLeft: 4 }}>{selected.rating}</Text>
              {selected.ratingCount != null && (
                <Text style={{ color: "#6B7280", fontSize: 12, marginLeft: 4 }}>
                  ({selected.ratingCount})
                </Text>
              )}
            </View>
          )}
          <Text style={{ color: "#6B7280", fontSize: 13, marginTop: 6 }}>
            {selected.address}
          </Text>

          <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
            <Pressable
              onPress={() => setSelected(null)}
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: "#E5E7EB",
                alignItems: "center",
              }}
            >
              <Text>Dismiss</Text>
            </Pressable>
            <Pressable
              onPress={() => onBookClinic(selected.id)}
              style={{
                flex: 2,
                padding: 12,
                borderRadius: 8,
                backgroundColor: "#2563EB",
                alignItems: "center",
              }}
            >
              <Text style={{ color: "white", fontWeight: "700" }}>Book Here</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}
