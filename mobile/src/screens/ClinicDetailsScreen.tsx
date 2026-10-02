import { useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator } from "react-native";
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
}: {
  clinicId: number;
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
    <ScrollView style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={{ padding: 16, paddingTop: 50, backgroundColor: "#2563EB" }}>
        <Text style={{ color: "white", fontSize: 22, fontWeight: "700" }}>
          {clinic.name}
        </Text>
      </View>

      <View style={{ padding: 16 }}>
        <View style={{ backgroundColor: "white", padding: 16, borderRadius: 10, marginBottom: 16 }}>
          <Text style={{ color: "#6B7280", fontSize: 12 }}>Address</Text>
          <Text style={{ fontWeight: "600", marginBottom: 8 }}>{clinic.address}</Text>
          {clinic.phone && (
            <>
              <Text style={{ color: "#6B7280", fontSize: 12 }}>Phone</Text>
              <Text style={{ fontWeight: "600" }}>{clinic.phone}</Text>
            </>
          )}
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
