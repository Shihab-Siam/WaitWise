import { useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, Pressable } from "react-native";
import { WebView } from "react-native-webview";
import { api } from "../api/client";

function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com")) return u.searchParams.get("v");
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1);
  } catch {}
  return null;
}

export default function ClinicDetailsScreen({
  clinicId,
  onBack,
  onOpenLocation,
}: {
  clinicId: number;
  onBack: () => void;
  onOpenLocation: () => void;
}) {
  const [clinic, setClinic] = useState<any>(null);
  const [media, setMedia] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data: clinicData } = await api.get(`/api/clinics/${clinicId}`);
        setClinic(clinicData.clinic);

        const { data: mediaData } = await api.get(`/api/clinics/${clinicId}/media`);
        setMedia(mediaData.data || []);
      } catch {}
      finally {
        setLoading(false);
      }
    })();
  }, [clinicId]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!clinic) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <Text>Clinic not found.</Text>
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
        <Text style={{ color: "white", fontSize: 22, fontWeight: "700", marginTop: 8 }}>
          {clinic.name}
        </Text>
        {clinic.area && (
          <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
            {clinic.area} · {clinic.category}
          </Text>
        )}
      </View>

      <View style={{ padding: 16 }}>
        <View style={{ backgroundColor: "white", padding: 16, borderRadius: 10, marginBottom: 16 }}>
          <Text style={{ color: "#6B7280", fontSize: 12 }}>Address</Text>
          <Text style={{ fontWeight: "600", marginBottom: 8 }}>{clinic.address}</Text>

          {clinic.phone && (
            <>
              <Text style={{ color: "#6B7280", fontSize: 12 }}>Phone</Text>
              <Text style={{ fontWeight: "600", marginBottom: 8 }}>{clinic.phone}</Text>
            </>
          )}

          {clinic.generalHours && (
            <>
              <Text style={{ color: "#6B7280", fontSize: 12 }}>Open Hours</Text>
              <Text style={{ fontWeight: "600", marginBottom: 8 }}>{clinic.generalHours}</Text>
            </>
          )}

          {clinic.rating != null && (
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
              <Text style={{ color: "#F59E0B", fontSize: 16 }}>★</Text>
              <Text style={{ fontWeight: "700", marginLeft: 4 }}>{clinic.rating}</Text>
              <Text style={{ color: "#6B7280", fontSize: 12, marginLeft: 4 }}>
                ({clinic.ratingCount ?? 0} reviews)
              </Text>
            </View>
          )}

          <Pressable
            onPress={onOpenLocation}
            style={{
              marginTop: 12,
              backgroundColor: "#DBEAFE",
              padding: 12,
              borderRadius: 8,
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Text style={{ fontSize: 16 }}>🗺️</Text>
            <Text style={{ color: "#1E40AF", fontWeight: "700" }}>
              View on Map & Directions
            </Text>
          </Pressable>
        </View>

        {media.length > 0 && (
          <>
            <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 12 }}>
              Clinic Introduction
            </Text>
            {media.map((m) => {
              const videoId = m.type === "VIDEO" ? extractYouTubeId(m.url) : null;
              if (!videoId) return null;
              const html = `
                <!DOCTYPE html>
                <html>
                  <body style="margin:0;padding:0;background:#000;">
                    <iframe
                      width="100%"
                      height="220"
                      src="https://www.youtube.com/embed/${videoId}"
                      frameborder="0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowfullscreen
                    ></iframe>
                  </body>
                </html>
              `;
              return (
                <View
                  key={m.id}
                  style={{ marginBottom: 16, height: 220, borderRadius: 10, overflow: "hidden" }}
                >
                  <WebView
                    source={{ html }}
                    style={{ flex: 1 }}
                    javaScriptEnabled
                    domStorageEnabled
                    allowsFullscreenVideo
                    originWhitelist={["*"]}
                  />
                </View>
              );
            })}
          </>
        )}

        {media.length === 0 && (
          <Text style={{ color: "#6B7280" }}>No media available for this clinic.</Text>
        )}
      </View>
    </ScrollView>
  );
}
