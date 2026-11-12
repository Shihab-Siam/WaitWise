import { useEffect, useState, useCallback } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, Alert, ScrollView, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { io, Socket } from "socket.io-client";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button } from "../components/ui";
import { getToken } from "../store/auth";
import { SOCKET_URL } from "../config";
import { getPost, addComment, react, ratePost, PostDetail } from "../api/community";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";

export default function PostDetailScreen({ postId, onBack }: { postId: number; onBack: () => void }) {
  const { C, T } = useTheme();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const insets = useSafeAreaInsets();

  const pill = {
    flexDirection: "row" as const, alignItems: "center" as const, gap: 6,
    backgroundColor: C.primaryTint, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999,
  };

  const starBtn = {
    flex: 1, alignItems: "center" as const, justifyContent: "center" as const,
    flexDirection: "row" as const, gap: 2,
    padding: 10, borderRadius: 8, backgroundColor: C.warningTint,
  };

  const load = useCallback(async () => {
    try { 
      setPost(await getPost(postId)); 
    } catch (err: any) { 
      Alert.alert("Load failed", err?.response?.data?.error || err.message); 
    }
  }, [postId]);

  useEffect(() => {
    load();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  useEffect(() => {
    let socket: Socket | null = null;
    (async () => {
      const token = await getToken(); if (!token) return;
      socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket"] });
      const join = () => socket?.emit("post:join", { postId });
      socket.on("connect", join);
      if (socket.connected) join();
      socket.on("post:update", (payload: any) => {
        const pid = payload?.postId ?? payload?.comment?.postId;
        if (pid !== postId) return;
        setPost((prev) => {
          if (!prev) return prev;
          if (payload.kind === "new-comment") {
            if (prev.comments.some((c) => c.id === payload.comment.id)) return prev;
            return { ...prev, comments: [...prev.comments, payload.comment] };
          }
          if (payload.kind === "post-reactions") return { ...prev, likes: payload.likes, dislikes: payload.dislikes };
          if (payload.kind === "post-rating") return { ...prev, rating: payload.rating };
          if (payload.kind === "comment-reactions") return {
            ...prev,
            comments: prev.comments.map((c) => c.id === payload.commentId ? { ...c, likes: payload.likes, dislikes: payload.dislikes } : c),
          };
          return prev;
        });
      });
    })();
    return () => { socket?.disconnect(); };
  }, [postId]);

  async function submitComment() {
    if (!draft.trim()) return;
    setSending(true);
    try { await addComment(postId, draft.trim()); setDraft(""); }
    catch (err: any) { Alert.alert("Comment failed", err?.response?.data?.error || err.message); }
    finally { setSending(false); }
  }

  if (!post) return <Screen><Header title="Post" onBack={onBack} /><ActivityIndicator style={{ marginTop: S.xxxl }} color={C.primary} /></Screen>;

  return (
    <Screen>
      <Header title="Post" onBack={onBack} />
      <ScrollView 
        contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} 
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} />}
      >
        <Card style={{ marginBottom: S.lg }}>
          <Text style={T.captionStrong}>{post.author?.name}</Text>
          <Text style={[T.body, { marginTop: 8, marginBottom: S.lg }]}>{post.content}</Text>

          <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.md }}>
            <Pressable onPress={() => react({ postId, type: "LIKE" })} style={pill}>
              <Ionicons name="thumbs-up-outline" size={16} color={C.primaryText} />
              <Text style={[T.captionStrong, { color: C.primaryText }]}>{post.likes}</Text>
            </Pressable>
            <Pressable onPress={() => react({ postId, type: "DISLIKE" })} style={[pill, { backgroundColor: C.dangerTint }]}>
              <Ionicons name="thumbs-down-outline" size={16} color={C.danger} />
              <Text style={[T.captionStrong, { color: C.danger }]}>{post.dislikes}</Text>
            </Pressable>
          </View>

          <Text style={[T.caption, { marginBottom: S.sm }]}>{t("ratePost")}</Text>
          <View style={{ flexDirection: "row", gap: S.sm }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => ratePost(postId, n)} style={starBtn}>
                <Text style={{ color: C.warning, fontWeight: "700", fontSize: 12 }}>{n}</Text>
                <Ionicons name="star" size={12} color={C.warning} />
              </Pressable>
            ))}
          </View>
        </Card>

        <Text style={[T.micro, { marginBottom: S.md }]}>{t("comments")} · {post.comments.length}</Text>

        {post.comments.map((c) => (
          <Card key={c.id} style={{ marginBottom: S.sm }}>
            <Text style={T.captionStrong}>{c.author?.name}</Text>
            <Text style={[T.body, { marginVertical: 6 }]}>{c.content}</Text>
            <View style={{ flexDirection: "row", gap: S.md }}>
              <Pressable onPress={() => react({ commentId: c.id, type: "LIKE" })} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Ionicons name="thumbs-up-outline" size={13} color={C.ink3} />
                <Text style={[T.caption, { fontSize: 12 }]}>{c.likes}</Text>
              </Pressable>
              <Pressable onPress={() => react({ commentId: c.id, type: "DISLIKE" })} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Ionicons name="thumbs-down-outline" size={13} color={C.ink3} />
                <Text style={[T.caption, { fontSize: 12 }]}>{c.dislikes}</Text>
              </Pressable>
            </View>
          </Card>
        ))}

        <Card style={{ marginTop: S.md }}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={t("writeComment")}
            placeholderTextColor={C.ink3}
            multiline
            style={{ backgroundColor: C.surfaceMuted, borderRadius: R.md, padding: S.md, minHeight: 60, textAlignVertical: "top", color: C.ink }}
          />
          <Button title="Comment" onPress={submitComment} loading={sending} disabled={!draft.trim()} style={{ marginTop: S.sm, height: 44 }} />
        </Card>
      </ScrollView>
    </Screen>
  );
}
