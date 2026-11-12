import { useCallback, useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, FlatList, ActivityIndicator, Alert, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { io, Socket } from "socket.io-client";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button, EmptyState, Pagination } from "../components/ui";
import { useTheme } from "../ThemeProvider";
import { getToken } from "../store/auth";
import { SOCKET_URL } from "../config";
import { listPosts, createPost, PostSummary } from "../api/community";
import { S, R } from "../theme";
import { useLanguage } from "../LanguageProvider";

export default function CommunityScreen({ onOpenPost, onBack }: { onOpenPost: (id: number) => void; onBack: () => void }) {
  const { C, T } = useTheme();
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const { t } = useLanguage();
  
  const [refreshing, setRefreshing] = useState(false); 
  
  const insets = useSafeAreaInsets();

  const load = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const res = await listPosts(p, 20);
      setPosts((prev) => (p === 1 ? res.data : [...prev, ...res.data]));
      setTotalPages(res.totalPages);
    } catch (err: any) {
      Alert.alert("Load failed", err?.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Pull to refresh function
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load(1); // Reset to page 1
    setPage(1);
    setRefreshing(false);
  }, [load]);

  useEffect(() => { load(1); }, [load]);

  // Socket connection for live updates
  useEffect(() => {
    let socket: Socket | null = null;
    (async () => {
      const token = await getToken(); if (!token) return;
      socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket"] });
      socket.on("feed:new-post", (post: PostSummary) => {
        setPosts((prev) => (prev.some((p) => p.id === post.id) ? prev : [post, ...prev]));
      });
    })();
    return () => { socket?.disconnect(); };
  }, []);

  async function handleCreate() {
    if (!draft.trim()) return;
    setPosting(true);
    try {
      const post = await createPost(draft.trim());
      setPosts((prev) => (prev.some((p) => p.id === post.id) ? prev : [post, ...prev]));
      setDraft("");
    } catch (err: any) { 
      Alert.alert("Post failed", err?.response?.data?.error || err.message); 
    } finally { 
      setPosting(false); 
    }
  }

  return (
    <Screen>
      <Header title={t("community")} subtitle="Share updates with other patients" onBack={onBack} />

      <View style={{ padding: S.lg, backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.border }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={t("shareUpdate")}
          placeholderTextColor={C.ink3}
          multiline
          style={{
            backgroundColor: C.surfaceMuted, borderRadius: R.md, padding: S.md,
            minHeight: 60, textAlignVertical: "top", color: C.ink, fontSize: 15,
          }}
        />
        <Button title={t("post")} onPress={handleCreate} loading={posting} disabled={!draft.trim()} style={{ marginTop: S.sm, height: 44 }} />
      </View>

      <FlatList
        data={posts}
        keyExtractor={(p) => String(p.id)}
        onEndReached={() => { if (!loading && page < totalPages) { const n = page + 1; setPage(n); load(n); } }}
        onEndReachedThreshold={0.5}
        contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} />}
        ListEmptyComponent={
          loading ? <ActivityIndicator color={C.primary} style={{ marginTop: S.xxxl }} /> : 
          <EmptyState icon="chatbubbles-outline" title={t("noPostsYet")} description={t("beFirst")} />
        }
        ListFooterComponent={
          !loading && posts.length > 0 ? (
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={(p) => { setPage(p); load(p); }} />
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => onOpenPost(item.id)} style={{ marginBottom: S.sm }}>
            <Card>
              <Text style={T.captionStrong}>{item.author?.name ?? "Unknown"}</Text>
              <Text style={[T.body, { marginTop: 6, marginBottom: S.md }]}>{item.content}</Text>
              <View style={{ flexDirection: "row", gap: S.lg }}>
                <MiniMetric icon="thumbs-up-outline" value={item.likes} />
                <MiniMetric icon="thumbs-down-outline" value={item.dislikes} />
                <MiniMetric icon="star-outline" value={`${item.rating.average} (${item.rating.count})`} />
              </View>
            </Card>
          </Pressable>
        )}
      />
    </Screen>
  );
}

function MiniMetric({ icon, value }: { icon: any; value: string | number }) {
  const { C, T } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Ionicons name={icon} size={13} color={C.ink3} />
      <Text style={[T.caption, { fontSize: 12 }]}>{value}</Text>
    </View>
  );
}
