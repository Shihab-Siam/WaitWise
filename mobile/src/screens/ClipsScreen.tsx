import { useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, Image, Dimensions } from "react-native";
import YoutubeIframe from "react-native-youtube-iframe";
import { Screen, Header, Card } from "../components/ui";
import { BottomTabBar } from "../components/ui/BottomTabBar";
import { useTheme } from "../ThemeProvider";
import { useLanguage } from "../LanguageProvider";
import { api } from "../api/client";
import { S } from "../theme";

// Helper to extract the YouTube video ID from a URL
const getYouTubeId = (url: string) => {
  if (!url) return "";
  const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=|shorts\/)|youtu\.be\/)([^"&?\/\s]{11})/i;
  const match = url.match(regExp);
  return match && match[1].length ? match[1] : "";
};

export default function ClipsScreen({ navigation }: { navigation: any }) {
  const { C, T } = useTheme();
  const { t } = useLanguage();
  const [clips, setClips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/api/clips");
        setClips(data.data || []);
      } catch (err) {
        console.log("Failed to load clips", err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <Screen>
      <Header brand={true} title={t("clips")} subtitle="Medical Videos" />
      
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 100 }}>
        {loading ? (
          <ActivityIndicator color={C.primary} style={{ marginTop: S.xl }} />
        ) : clips.length === 0 ? (
          <Text style={[T.caption, { textAlign: "center", marginTop: S.xl }]}>
            No clips available yet.
          </Text>
        ) : (
          clips.map((clip) => {
            const videoId = getYouTubeId(clip.videoUrl);
            
            return (
              <Card key={clip.id} style={{ marginBottom: S.md, padding: 0, overflow: "hidden" }}>
                {/* Video Player */}
                <View style={{ height: 185, width: "100%", backgroundColor: "#000" }}>
                  {videoId ? (
                    <YoutubeIframe
                      height={185}
                      videoId={videoId}
                      play={false} // Set to false so they press play manually
                    />
                  ) : (
                    <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
                      <Text style={{ color: "white" }}>Invalid Video URL</Text>
                    </View>
                  )}
                </View>

                {/* Video Details */}
                <View style={{ padding: S.md }}>
		  <Text className={[T.bodyStrong, { fontSize: 15 }]}>
		    {clip.title}
		  </Text>
                  {clip.description && (
                     <Text style={[T.caption, { marginTop: 4 }]}>{clip.description}</Text>
                  )}
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
      
      <BottomTabBar currentTab="Clips" navigation={navigation} />
    </Screen>
  );
}
