import { useCallback, useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, FlatList, ActivityIndicator, Alert } from "react-native";
import { io, Socket } from "socket.io-client";
import { getToken } from "../store/auth";
import { SOCKET_URL } from "../config";
import { listPosts, createPost, PostSummary } from "../api/community";

export default function CommunityScreen({
  onOpenPost,
  onBack,
}: {
  onOpenPost: (id: number) => void;
  onBack: () => void;
}) {
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);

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

  useEffect(() => { load(1); }, [load]);

  useEffect(() => {
    let socket: Socket | null = null;
    (async () => {
      const token = await getToken();
      if (!token) return;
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

  function loadMore() {
    if (loading || page >= totalPages) return;
    const next = page + 1;
    setPage(next);
    load(next);
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={{ padding: 16, paddingTop: 50, backgroundColor: "#2563EB" }}>
        <Pressable onPress={onBack}>
          <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
        </Pressable>
        <Text style={{ color: "white", fontSize: 22, fontWeight: "700", marginTop: 8 }}>
          Community
        </Text>
      </View>

      <View style={{ padding: 12, backgroundColor: "white", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Share an update..."
          multiline
          style={{ borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 10, minHeight: 50 }}
        />
        <Pressable
          onPress={handleCreate}
          disabled={posting || !draft.trim()}
          style={{
            marginTop: 8,
            backgroundColor: posting || !draft.trim() ? "#93C5FD" : "#2563EB",
            padding: 10, borderRadius: 8, alignItems: "center",
          }}
        >
          <Text style={{ color: "white", fontWeight: "600" }}>{posting ? "Posting..." : "Post"}</Text>
        </Pressable>
      </View>

      <FlatList
        data={posts}
        keyExtractor={(p) => String(p.id)}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          loading ? <ActivityIndicator style={{ marginTop: 24 }} /> :
          <Text style={{ textAlign: "center", marginTop: 24, color: "#6B7280" }}>No posts yet</Text>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onOpenPost(item.id)}
            style={{ backgroundColor: "white", padding: 16, marginTop: 10, borderRadius: 10, marginHorizontal: 12 }}
          >
            <Text style={{ fontWeight: "600", marginBottom: 4 }}>{item.author?.name ?? "Unknown"}</Text>
            <Text style={{ color: "#374151", marginBottom: 8 }}>{item.content}</Text>
            <View style={{ flexDirection: "row", gap: 16 }}>
              <Text style={{ color: "#6B7280", fontSize: 12 }}>👍 {item.likes}</Text>
              <Text style={{ color: "#6B7280", fontSize: 12 }}>👎 {item.dislikes}</Text>
              <Text style={{ color: "#6B7280", fontSize: 12 }}>⭐ {item.rating.average} ({item.rating.count})</Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
