import { useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, Image } from "react-native";
import { Screen, Header, Card } from "../components/ui";
import { BottomTabBar } from "../components/ui/BottomTabBar";
import { useTheme } from "../ThemeProvider";
import { useLanguage } from "../LanguageProvider";
import { api } from "../api/client";
import { S } from "../theme";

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
          clips.map((clip) => (
            <Card key={clip.id} style={{ marginBottom: S.md, padding: 0, overflow: "hidden" }}>
              {/* Thumbnail or Placeholder */}
              <View style={{ height: 160, backgroundColor: "#000", justifyContent: "center", alignItems: "center" }}>
                {clip.thumbnailUrl ? (
                   <Image source={{ uri: clip.thumbnailUrl }} style={{ width: "100%", height: "100%" }} />
                ) : (
                   <Text style={{ color: "white", fontSize: 40 }}>▶️</Text>
                )}
              </View>
              <View style={{ padding: S.md }}>
                <Text style={[T.bodyStrong, { fontSize: 15 }]}>{clip.title}</Text>
                {clip.description && (
                   <Text style={[T.caption, { marginTop: 4 }]}>{clip.description}</Text>
                )}
              </View>
            </Card>
          ))
        )}
      </ScrollView>
      
      <BottomTabBar currentTab="Clips" navigation={navigation} />
    </Screen>
  );
}
