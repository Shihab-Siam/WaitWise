
import { useEffect, useState } from "react";
import {
  View, Text, Pressable, ScrollView, ActivityIndicator, Linking, Alert,
} from "react-native";
import * as Location from "expo-location";
import { api } from "../api/client";
import { getRoute, RouteResult } from "../services/routing";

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

type Clinic = {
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

export default function ClinicLocationScreen({
  clinicId,
  onBack,
  onBook,
}: {
  clinicId: number;
  onBack: () => void;
  onBook: () => void;
}) {
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [userLoc, setUserLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [driveRoute, setDriveRoute] = useState<RouteResult | null>(null);
  const [walkRoute, setWalkRoute] = useState<RouteResult | null>(null);
  const [permState, setPermState] = useState<"pending" | "granted" | "denied">("pending");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/api/clinics/${clinicId}`);
        setClinic(data.clinic);

        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setPermState("denied");
          setLoading(false);
          return;
        }

        setPermState("granted");
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLoc(loc);

        // Real routing (ORS)
        const [drive, walk] = await Promise.all([
          getRoute(loc.lat, loc.lng, data.clinic.latitude, data.clinic.longitude, "driving"),
          getRoute(loc.lat, loc.lng, data.clinic.latitude, data.clinic.longitude, "foot"),
        ]);
        setDriveRoute(drive);
        setWalkRoute(walk);
      } catch (err: any) {
        console.log("[location] err", err?.response?.data || err.message);
      }
      setLoading(false);
    })();
  }, [clinicId]);

  function openInGoogleMaps() {
    if (!clinic || !userLoc) return;
    const url = `https://www.google.com/maps/dir/?api=1&origin=${userLoc.lat},${userLoc.lng}&destination=${clinic.latitude},${clinic.longitude}&travelmode=driving`;
    Linking.openURL(url).catch(() =>
      Alert.alert("Couldn't open Google Maps")
    );
  }

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!clinic) {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
        <Text>Clinic not found.</Text>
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
    <ScrollView
      style={{ flex: 1, backgroundColor: "#F9FAFB" }}
      contentContainerStyle={{ paddingBottom: 60 }}
    >
      <View style={{ padding: 16, paddingTop: 50, backgroundColor: "#2563EB" }}>
        <Pressable onPress={onBack}>
          <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
        </Pressable>
        <Text style={{ color: "white", fontSize: 20, fontWeight: "700", marginTop: 8 }}>
          {clinic.name}
        </Text>
        <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
          {clinic.area} · {clinic.category}
        </Text>
      </View>

      {/* Embedded map with OpenStreetMap tiles */}
      <View style={{ height: 260, margin: 16, borderRadius: 14, overflow: "hidden" }}>
        <MapView
          style={{ flex: 1 }}
          mapType="none"
          initialRegion={{
            latitude: clinic.latitude,
            longitude: clinic.longitude,
            latitudeDelta: 0.05,
            longitudeDelta: 0.05,
          }}
        >
          <UrlTile
            urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maximumZ={19}
            flipY={false}
          />

          {/* Clinic */}
          <Marker
            coordinate={{ latitude: clinic.latitude, longitude: clinic.longitude }}
            title={clinic.name}
            pinColor="red"
          />

          {/* User */}
          {userLoc && (
            <Marker
              coordinate={{ latitude: userLoc.lat, longitude: userLoc.lng }}
              title="You"
              pinColor="blue"
            />
          )}

          {/* Route line */}
          {driveRoute && driveRoute.polyline.length > 0 && (
            <Polyline
              coordinates={driveRoute.polyline}
              strokeColor="#2563EB"
              strokeWidth={4}
            />
          )}
        </MapView>
      </View>

      {/* Info card */}
      <View style={{ paddingHorizontal: 16 }}>
        <View style={{ backgroundColor: "white", padding: 20, borderRadius: 14, marginBottom: 16 }}>
          <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase", marginBottom: 8 }}>
            Address
          </Text>
          <Text style={{ fontSize: 15, fontWeight: "600", marginBottom: 16 }}>
            {clinic.address}
          </Text>

          {permState === "granted" && driveRoute && walkRoute ? (
            <>
              <Text style={{ fontSize: 12, color: "#6B7280", textTransform: "uppercase", marginBottom: 8 }}>
                From your location
              </Text>

              <View style={{ flexDirection: "row", gap: 12, marginBottom: 12 }}>
                <View style={{ flex: 1, alignItems: "center", backgroundColor: "#EFF6FF", padding: 12, borderRadius: 10 }}>
                  <Text style={{ fontSize: 22 }}>📍</Text>
                  <Text style={{ fontSize: 18, fontWeight: "700", color: "#2563EB", marginTop: 4 }}>
                    {driveRoute.distanceKm.toFixed(1)}
                  </Text>
                  <Text style={{ fontSize: 11, color: "#6B7280" }}>km approx by road</Text>
                </View>

                <View style={{ flex: 1, alignItems: "center", backgroundColor: "#F0FDF4", padding: 12, borderRadius: 10 }}>
                  <Text style={{ fontSize: 22 }}>🚗</Text>
                  <Text style={{ fontSize: 18, fontWeight: "700", color: "#16A34A", marginTop: 4 }}>
                    ~{driveRoute.durationMin}
                  </Text>
                  <Text style={{ fontSize: 11, color: "#6B7280" }}>min drive</Text>
		  <Text style={{ fontSize: 9, color: "#9CA3AF", marginTop: 2 }}>with traffic</Text>
                </View>

                <View style={{ flex: 1, alignItems: "center", backgroundColor: "#FEF3C7", padding: 12, borderRadius: 10 }}>
                  <Text style={{ fontSize: 22 }}>🚶</Text>
                  <Text style={{ fontSize: 18, fontWeight: "700", color: "#92400E", marginTop: 4 }}>
                    ~{walkRoute.durationMin}
                  </Text>
                  <Text style={{ fontSize: 11, color: "#6B7280" }}>min walk</Text>
                </View>
              </View>

              <Text style={{ fontSize: 11, color: "#9CA3AF", textAlign: "center" }}>
                Real road distance · OpenRouteService
              </Text>
            </>
          ) : permState === "denied" ? (
            <View style={{ backgroundColor: "#FEF3C7", padding: 12, borderRadius: 10 }}>
              <Text style={{ color: "#92400E", fontSize: 13 }}>
                Enable location to see distance and travel time.
              </Text>
            </View>
          ) : (
            <ActivityIndicator />
          )}
        </View>

        <Pressable
          onPress={openInGoogleMaps}
          style={{
            backgroundColor: "white",
            borderWidth: 1,
            borderColor: "#2563EB",
            padding: 14,
            borderRadius: 12,
            alignItems: "center",
            marginBottom: 10,
            flexDirection: "row",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <Text style={{ fontSize: 16 }}>↗️</Text>
          <Text style={{ color: "#2563EB", fontWeight: "700" }}>
            Open turn-by-turn in Google Maps
          </Text>
        </Pressable>

        <Pressable
          onPress={onBook}
          style={{
            backgroundColor: "#2563EB",
            padding: 16,
            borderRadius: 12,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "white", fontWeight: "700", fontSize: 16 }}>
            📅 Book Appointment Here
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
