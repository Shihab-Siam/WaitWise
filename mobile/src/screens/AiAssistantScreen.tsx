import { useEffect, useRef, useState } from "react";
import {
  View, Text, TextInput, Pressable, ScrollView, ActivityIndicator,
  KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MotiView } from "moti";
import { askAssistant } from "../api/ai";

type Message = {
  id: string;
  from: "user" | "ai";
  text: string;
  at: number;
};

export default function AiAssistantScreen({
  appointmentId,
  doctorName,
  distanceKm,
  driveMinutes,
  walkMinutes,
  onBack,
}: {
  appointmentId: number;
  doctorName: string;
  distanceKm?: number;
  driveMinutes?: number;
  walkMinutes?: number;
  onBack: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      from: "ai",
      text: "Hi! I'm your WaitWise assistant. Ask me anything about timing — like \u201cShould I leave now?\u201d or \u201cWhen should I head out?\u201d",
      at: Date.now(),
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  }, [messages.length, sending]);

  async function send() {
    const q = input.trim();
    if (!q || sending) return;
    setInput("");

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, from: "user", text: q, at: Date.now() },
    ]);
    setSending(true);

    try {
      const answer = await askAssistant({
        appointmentId,
        question: q,
        distanceKm,
        driveMinutes,
        walkMinutes,
      });
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, from: "ai", text: answer, at: Date.now() },
      ]);
    } catch (err: any) {
      const msg = err?.response?.data?.error || err.message || "Something went wrong";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          from: "ai",
          text: `Sorry, I couldn't respond: ${msg}`,
          at: Date.now(),
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  const suggestions = [
    "Should I leave now?",
    "When should I head out?",
    "Can I stay home a bit longer?",
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F9FAFB" }} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {/* Header */}
        <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, backgroundColor: "#2563EB" }}>
          <Pressable onPress={onBack}>
            <Text style={{ color: "white", fontWeight: "600" }}>← Back</Text>
          </Pressable>
          <Text style={{ color: "white", fontSize: 20, fontWeight: "700", marginTop: 8 }}>
            🤖 WaitWise Assistant
          </Text>
          <Text style={{ color: "#DBEAFE", fontSize: 12, marginTop: 2 }}>
            About {doctorName}
          </Text>
        </View>

        {/* Messages */}
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((m) => {
            const isUser = m.from === "user";
            return (
              <MotiView
                key={m.id}
                from={{ opacity: 0, translateY: 10 }}
                animate={{ opacity: 1, translateY: 0 }}
                transition={{ type: "timing", duration: 250 }}
                style={{
                  alignSelf: isUser ? "flex-end" : "flex-start",
                  maxWidth: "85%",
                  marginBottom: 10,
                }}
              >
                <View
                  style={{
                    backgroundColor: isUser ? "#2563EB" : "white",
                    padding: 12,
                    borderRadius: 14,
                    borderTopRightRadius: isUser ? 4 : 14,
                    borderTopLeftRadius: isUser ? 14 : 4,
                  }}
                >
                  <Text style={{ color: isUser ? "white" : "#111827", fontSize: 14, lineHeight: 20 }}>
                    {m.text}
                  </Text>
                </View>
                <Text
                  style={{
                    fontSize: 10,
                    color: "#9CA3AF",
                    marginTop: 4,
                    textAlign: isUser ? "right" : "left",
                  }}
                >
                  {new Date(m.at).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </Text>
              </MotiView>
            );
          })}

          {sending && (
            <View style={{ alignSelf: "flex-start", marginBottom: 10 }}>
              <View
                style={{
                  backgroundColor: "white",
                  padding: 12,
                  borderRadius: 14,
                  borderTopLeftRadius: 4,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <ActivityIndicator size="small" />
                <Text style={{ color: "#6B7280", fontSize: 13 }}>Thinking…</Text>
              </View>
            </View>
          )}

          {messages.length === 1 && (
            <View style={{ marginTop: 16 }}>
              <Text style={{ fontSize: 12, color: "#6B7280", marginBottom: 8 }}>
                Try asking:
              </Text>
              {suggestions.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setInput(s)}
                  style={{
                    backgroundColor: "white",
                    borderWidth: 1,
                    borderColor: "#DBEAFE",
                    padding: 12,
                    borderRadius: 10,
                    marginBottom: 8,
                  }}
                >
                  <Text style={{ color: "#1E40AF", fontSize: 13 }}>{s}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>

        {/* Input bar — now with bottom padding */}
        <View
          style={{
            flexDirection: "row",
            paddingHorizontal: 12,
            paddingTop: 10,
            paddingBottom: 10,
            backgroundColor: "white",
            borderTopWidth: 1,
            borderTopColor: "#E5E7EB",
            gap: 8,
            alignItems: "center",
          }}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask about timing…"
            placeholderTextColor="#9CA3AF"
            style={{
              flex: 1,
              backgroundColor: "#F9FAFB",
              borderWidth: 1,
              borderColor: "#E5E7EB",
              borderRadius: 22,
              paddingHorizontal: 16,
              paddingVertical: 10,
              fontSize: 14,
              color: "#111827",
            }}
            onSubmitEditing={send}
            editable={!sending}
            blurOnSubmit={false}
          />
          <Pressable
            onPress={send}
            disabled={sending || !input.trim()}
            style={{
              backgroundColor: sending || !input.trim() ? "#93C5FD" : "#2563EB",
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "white", fontSize: 18, fontWeight: "700" }}>↑</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
