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
import { useLanguage } from "../LanguageProvider";

export default function PostDetailScreen({ postId, onBack }: { postId: number; onBack: () => void }) {
  const { t } = useLanguage();
  const { C, T } = useTheme();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  
  // NEW: Track the user's own rating locally for instant feedback
  const [userRating, setUserRating] = useState(0);
  
  const insets = useSafeAreaInsets();

  const pill = {
    flexDirection: "row" as const, alignItems: "center" as const, gap: 6,
    backgroundColor: C.primaryTint, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999,
  };

  const load = useCallback(async () => {
    try { 
      const data = await getPost(postId); 
      setPost(data); 
      // If the backend returns the user's specific rating, set it here
      // setUserRating(data.userRating || 0);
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

  // NEW: Handle rating with instant UI feedback
  async function handleRate(score: number) {
    setUserRating(score); // Instantly fill the stars
    try {
      await ratePost(postId, score);
    } catch (err: any) {
      Alert.alert("Rating failed", err?.response?.data?.error || err.message);
      setUserRating(0); // Revert on failure
    }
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

          {/* Like / Dislike Row */}
          <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.lg }}>
            <Pressable onPress={() => react({ postId, type: "LIKE" })} style={pill}>
              <Ionicons name="thumbs-up-outline" size={16} color={C.primaryText} />
              <Text style={[T.captionStrong, { color: C.primaryText }]}>{post.likes}</Text>
            </Pressable>
            <Pressable onPress={() => react({ postId, type: "DISLIKE" })} style={[pill, { backgroundColor: C.dangerTint }]}>
              <Ionicons name="thumbs-down-outline" size={16} color={C.danger} />
              <Text style={[T.captionStrong, { color: C.danger }]}>{post.dislikes}</Text>
            </Pressable>
          </View>

          {/* PROFESSIONAL RATING SYSTEM */}
          <View style={{ borderTopWidth: 1, borderTopColor: C.border, paddingTop: S.md }}>
            <Text style={[T.bodyStrong, { marginBottom: S.sm }]}>Rate this post</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} onPress={() => handleRate(n)} hitSlop={10}>
                  <Ionicons
                    name={n <= userRating ? "star" : "star-outline"}
                    size={32}
                    color={C.warning}
                  />
                </Pressable>
              ))}
            </View>
            {post.rating != null && (
              <Text style={[T.caption, { marginTop: S.sm, color: C.ink2 }]}>
                Average Rating: {Number(post.rating).toFixed(1)} / 5
              </Text>
            )}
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
