import { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Keyboard } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MotiView } from "moti";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header } from "../components/ui";
import { askAssistant } from "../api/ai";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";

type Message = { id: string; from: "user" | "ai"; text: string; at: number };

export default function AiAssistantScreen({
  appointmentId, doctorName, distanceKm, driveMinutes, walkMinutes, onBack,
}: {
  appointmentId: number; doctorName: string; distanceKm?: number; driveMinutes?: number; walkMinutes?: number; onBack: () => void;
}) {
  const { C, T } = useTheme();
  const [messages, setMessages] = useState<Message[]>([
    { id: "welcome", from: "ai", text: "Hi — I'm your WaitWise assistant. Ask me anything about timing: whether to leave now, when to head out, or how long you can stay home.", at: Date.now() },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [isKeyboardVisible, setKeyboardVisible] = useState(false); // NEW
  
  const scrollRef = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();

  // Listen for keyboard to adjust bottom padding
  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => { setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100); }, [messages.length, sending]);

  async function send() {
    const q = input.trim();
    if (!q || sending) return;
    setInput("");
    setMessages((p) => [...p, { id: `u-${Date.now()}`, from: "user", text: q, at: Date.now() }]);
    setSending(true);
    try {
      const answer = await askAssistant({ appointmentId, question: q, distanceKm, driveMinutes, walkMinutes });
      setMessages((p) => [...p, { id: `a-${Date.now()}`, from: "ai", text: answer, at: Date.now() }]);
    } catch (err: any) {
      const msg = err?.response?.data?.error || err.message || "Something went wrong";
      setMessages((p) => [...p, { id: `e-${Date.now()}`, from: "ai", text: `Sorry, I couldn't respond: ${msg}`, at: Date.now() }]);
    } finally { setSending(false); }
  }

  const suggestions = ["Should I leave now?", "When should I head out?", "Can I stay home a bit longer?"];

  return (
    <Screen edges={["top"]}>
      <Header compact title="WaitWise Assistant" subtitle={`About ${doctorName}`} onBack={onBack} />
      
      {/* CHANGED: behavior="height" for Android */}
      <KeyboardAvoidingView 
        style={{ flex: 1, backgroundColor: C.bg }} 
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: S.lg, paddingBottom: S.xl }}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((m) => {
            const isUser = m.from === "user";
            return (
              <MotiView
                key={m.id}
                from={{ opacity: 0, translateY: 6 }}
                animate={{ opacity: 1, translateY: 0 }}
                transition={{ type: "timing", duration: 220 }}
                style={{ alignSelf: isUser ? "flex-end" : "flex-start", maxWidth: "85%", marginBottom: S.md }}
              >
                <View style={{
                  backgroundColor: isUser ? C.primary : C.surface,
                  padding: S.md, paddingHorizontal: S.lg,
                  borderRadius: R.lg,
                  borderTopRightRadius: isUser ? 4 : R.lg,
                  borderTopLeftRadius: isUser ? R.lg : 4,
                  borderWidth: isUser ? 0 : 1, borderColor: C.border,
                }}>
                  <Text style={{ color: isUser ? C.white : C.ink, fontSize: 15, lineHeight: 21 }}>{m.text}</Text>
                </View>
                <Text style={[T.caption, { fontSize: 10, color: C.ink3, marginTop: 4, textAlign: isUser ? "right" : "left" }]}>
                  {new Date(m.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                </Text>
              </MotiView>
            );
          })}

          {sending && (
            <View style={{ alignSelf: "flex-start", marginBottom: S.md }}>
              <View style={{
                backgroundColor: C.surface, padding: S.md, paddingHorizontal: S.lg,
                borderRadius: R.lg, borderTopLeftRadius: 4,
                borderWidth: 1, borderColor: C.border,
                flexDirection: "row", alignItems: "center", gap: S.sm,
              }}>
                <ActivityIndicator size="small" color={C.primary} />
                <Text style={T.caption}>Thinking…</Text>
              </View>
            </View>
          )}

          {messages.length === 1 && (
            <View style={{ marginTop: S.lg }}>
              <Text style={[T.micro, { marginBottom: S.sm }]}>Try asking</Text>
              {suggestions.map((s) => (
                <Pressable key={s} onPress={() => setInput(s)} style={{ marginBottom: S.sm }}>
                  <View style={{
                    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
                    padding: S.md, paddingHorizontal: S.lg, borderRadius: R.md,
                    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
                  }}>
                    <Text style={[T.body, { flex: 1 }]}>{s}</Text>
                    <Ionicons name="arrow-forward" size={16} color={C.ink3} />
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>

        {/* CHANGED: Dynamic paddingBottom based on keyboard visibility */}
        <View style={{
          backgroundColor: C.surface,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: C.border,
          paddingHorizontal: S.lg,
          paddingTop: S.md,
          paddingBottom: isKeyboardVisible ? S.md : Math.max(insets.bottom, S.md),
          flexDirection: "row",
          alignItems: "flex-end",
          gap: S.sm,
        }}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask about timing…"
            placeholderTextColor={C.ink3}
            multiline
            style={{
              flex: 1, maxHeight: 120,
              backgroundColor: C.surfaceMuted,
              borderRadius: 22,
              paddingHorizontal: S.lg,
              paddingTop: Platform.OS === "ios" ? 12 : 8,
              paddingBottom: Platform.OS === "ios" ? 12 : 8,
              fontSize: 15, color: C.ink,
            }}
            onSubmitEditing={send}
            editable={!sending}
          />
          <Pressable
            onPress={send}
            disabled={sending || !input.trim()}
            style={{
              width: 44, height: 44, borderRadius: 22,
              backgroundColor: sending || !input.trim() ? C.ink4 : C.primary,
              alignItems: "center", justifyContent: "center",
            }}
          >
            <Ionicons name="arrow-up" size={20} color={C.white} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
