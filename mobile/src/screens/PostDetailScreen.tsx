import { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, Alert, ScrollView } from "react-native";
import { io, Socket } from "socket.io-client";
import { getToken } from "../store/auth";
import { SOCKET_URL } from "../config";
import { getPost, addComment, react, ratePost, PostDetail } from "../api/community";

export default function PostDetailScreen({ postId, onBack }: { postId: number; onBack: () => void }) {
  const [post, setPost] = useState<PostDetail | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const p = await getPost(postId);
        setPost(p);
      } catch (err: any) {
        Alert.alert("Load failed", err?.response?.data?.error || err.message);
      }
    })();
  }, [postId]);

  useEffect(() => {
    let socket: Socket | null = null;
    (async () => {
      const token = await getToken();
      if (!token) return;
      socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket"] });

      const joinRoom = () => {
	console.log("[socket] emitting post:join for post", postId);
	socket?.emit("post:join", { postId });
      };

      socket.on("connect", () => {
	  console.log("[socket] connected, id =", socket?.id);
	  joinRoom();
      });

      socket.on("connect_error", (err) => {
	  console.log("[socket] connect_error:", err.message);
      });

// If already connected (race condition), join immediately
      if (socket.connected) {
	  console.log("[socket] already connected, joining immediately");
	  joinRoom();
      }

      socket.on("post:update", (payload: any) => {
        const pid = payload?.postId ?? payload?.comment?.postId;
	if (pid !== postId) return;
        setPost((prev) => {
          if (!prev) return prev;
          if (payload.kind === "new-comment") {
            if (prev.comments.some((c) => c.id === payload.comment.id)) return prev;
            return { ...prev, comments: [...prev.comments, payload.comment] };
          }
          if (payload.kind === "post-reactions") {
            return { ...prev, likes: payload.likes, dislikes: payload.dislikes };
          }
          if (payload.kind === "post-rating") {
            return { ...prev, rating: payload.rating };
          }
          if (payload.kind === "comment-reactions") {
            return {
              ...prev,
              comments: prev.comments.map((c) =>
                c.id === payload.commentId ? { ...c, likes: payload.likes, dislikes: payload.dislikes } : c
              ),
            };
          }
          return prev;
        });
      });
    })();
    return () => { socket?.disconnect(); };
  }, [postId]);

  async function submitComment() {
    if (!draft.trim()) return;
    setSending(true);
    try {
      await addComment(postId, draft.trim());
      setDraft("");
    } catch (err: any) {
      Alert.alert("Comment failed", err?.response?.data?.error || err.message);
    } finally {
      setSending(false);
    }
  }

  if (!post) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={{ padding: 12, backgroundColor: "#2563EB" }}>
        <Pressable onPress={onBack}>
          <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
        </Pressable>
      </View>

      <ScrollView style={{ flex: 1 }}>
        <View style={{ backgroundColor: "white", padding: 16, margin: 12, borderRadius: 10 }}>
          <Text style={{ fontWeight: "700", marginBottom: 6 }}>{post.author?.name}</Text>
          <Text style={{ fontSize: 16, marginBottom: 12 }}>{post.content}</Text>

          <View style={{ flexDirection: "row", gap: 12, marginBottom: 12 }}>
            <Pressable onPress={() => react({ postId, type: "LIKE" })} style={{ padding: 8, backgroundColor: "#EFF6FF", borderRadius: 6 }}>
              <Text>👍 {post.likes}</Text>
            </Pressable>
            <Pressable onPress={() => react({ postId, type: "DISLIKE" })} style={{ padding: 8, backgroundColor: "#FEF2F2", borderRadius: 6 }}>
              <Text>👎 {post.dislikes}</Text>
            </Pressable>
          </View>

          <Text style={{ fontSize: 12, color: "#6B7280", marginBottom: 4 }}>
            Rating: {post.rating.average} ⭐ ({post.rating.count})
          </Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => ratePost(postId, n)} style={{ padding: 6, backgroundColor: "#FEF3C7", borderRadius: 6 }}>
                <Text>{n}★</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Text style={{ marginHorizontal: 16, marginTop: 8, fontWeight: "700" }}>
          Comments ({post.comments.length})
        </Text>

        {post.comments.map((c) => (
          <View key={c.id} style={{ backgroundColor: "white", padding: 12, margin: 8, borderRadius: 8 }}>
            <Text style={{ fontWeight: "600", fontSize: 12, color: "#6B7280" }}>{c.author?.name}</Text>
            <Text style={{ marginVertical: 4 }}>{c.content}</Text>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Pressable onPress={() => react({ commentId: c.id, type: "LIKE" })}>
                <Text style={{ fontSize: 12, color: "#6B7280" }}>👍 {c.likes}</Text>
              </Pressable>
              <Pressable onPress={() => react({ commentId: c.id, type: "DISLIKE" })}>
                <Text style={{ fontSize: 12, color: "#6B7280" }}>👎 {c.dislikes}</Text>
              </Pressable>
            </View>
          </View>
        ))}

        <View style={{ padding: 12 }}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a comment..."
            multiline
            style={{ borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 10, minHeight: 50, backgroundColor: "white" }}
          />
          <Pressable
            onPress={submitComment}
            disabled={sending || !draft.trim()}
            style={{
              marginTop: 8,
              backgroundColor: sending || !draft.trim() ? "#93C5FD" : "#2563EB",
              padding: 10, borderRadius: 8, alignItems: "center",
            }}
          >
            <Text style={{ color: "white", fontWeight: "600" }}>{sending ? "Sending..." : "Comment"}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
