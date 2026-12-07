import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Keyboard,
  Image,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MotiView } from "moti";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Screen, Header } from "../components/ui";
import { askAssistant } from "../api/ai";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";
import { useLanguage } from "../LanguageProvider";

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
  openCamera,
}: {
  appointmentId: number;
  doctorName: string;
  distanceKm?: number;
  driveMinutes?: number;
  walkMinutes?: number;
  openCamera?: boolean;
  onBack: () => void;
}) {
  const { t, lang } = useLanguage();
  const { C, T } = useTheme();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      from: "ai",
      text: t("aiWelcome"),
      at: Date.now(),
    },
  ]);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);

  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string | null>(null);

  const scrollRef = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (openCamera) {
      setTimeout(() => {
        takePhoto();
      }, 500);
    }
  }, [openCamera]);

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () =>
      setKeyboardVisible(true)
    );

    const hideSub = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboardVisible(false)
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    setTimeout(
      () => scrollRef.current?.scrollToEnd({ animated: true }),
      100
    );
  }, [messages.length, sending]);

  async function processImageResult(
    result: ImagePicker.ImagePickerResult
  ) {
    if (!result.canceled && result.assets[0]) {
      try {
        const asset = result.assets[0];
        const uri = asset.uri;

        setImageMime(asset.mimeType || "image/jpeg");

        const base64 = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
        });

        setImageBase64(base64);
      } catch {
        Alert.alert("Error", "Could not process the image.");
      }
    }
  }

  async function takePhoto() {
    try {
      const permission =
        await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        return Alert.alert(
          "Permission Denied",
          "We need camera access."
        );
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.3,
      });

      await processImageResult(result);
    } catch {
      Alert.alert("Error", "Failed to open camera.");
    }
  }

  async function pickFromGallery() {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        return Alert.alert(
          "Permission Denied",
          "We need gallery access."
        );
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.3,
      });

      await processImageResult(result);
    } catch {
      Alert.alert("Error", "Failed to open gallery.");
    }
  }

  function showImageOptions() {
    Alert.alert(
      t("aiPrescriptionAttached"),
      "Upload a clear photo",
      [
        { text: "Take Photo", onPress: takePhoto },
        { text: "Choose from Gallery", onPress: pickFromGallery },
        { text: "Cancel", style: "cancel" },
      ]
    );
  }

  async function send() {
    const q = input.trim();

    if ((!q && !imageBase64) || sending) return;

    const displayText =
      q || `📷 [${t("aiPrescriptionAttached")}]`;

    // Preserve the conversation that existed BEFORE this message.
    // The current question is sent separately to the backend.
    const conversationHistory = messages
      .filter((message) => message.id !== "welcome")
      .slice(-10)
      .map((message) => ({
        role: message.from === "ai" ? "assistant" as const : "user" as const,
        content: message.text,
      }));

    const userMessage: Message = {
      id: `u-${Date.now()}`,
      from: "user",
      text: displayText,
      at: Date.now(),
    };

    setInput("");
    setMessages((previous) => [...previous, userMessage]);
    setSending(true);

    try {
      const answer = await askAssistant({
        appointmentId,
        question: q || "Please read this prescription image.",
        distanceKm,
        driveMinutes,
        walkMinutes,
        imageBase64,
        imageMimeType: imageMime,
        language: lang,
        history: conversationHistory,
      });

      setMessages((previous) => [
        ...previous,
        {
          id: `a-${Date.now()}`,
          from: "ai",
          text: answer,
          at: Date.now(),
        },
      ]);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err.message ||
        "Something went wrong";

      setMessages((previous) => [
        ...previous,
        {
          id: `e-${Date.now()}`,
          from: "ai",
          text: `Sorry: ${msg}`,
          at: Date.now(),
        },
      ]);
    } finally {
      setSending(false);
      setImageBase64(null);
      setImageMime(null);
    }
  }

  const suggestions = [
    t("aiSug1"),
    t("aiSug2"),
    t("aiSug3"),
  ];

  return (
    <Screen edges={["top"]}>
      <Header
        compact
        title={t("aiTitle")}
        subtitle={`About ${doctorName}`}
        onBack={onBack}
      />

      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: C.bg }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{
            padding: S.lg,
            paddingBottom: S.xl,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((message) => {
            const isUser = message.from === "user";

            return (
              <MotiView
                key={message.id}
                from={{ opacity: 0, translateY: 6 }}
                animate={{ opacity: 1, translateY: 0 }}
                style={{
                  alignSelf: isUser ? "flex-end" : "flex-start",
                  maxWidth: "85%",
                  marginBottom: S.md,
                }}
              >
                <View
                  style={{
                    backgroundColor: isUser ? C.primary : C.surface,
                    padding: S.md,
                    paddingHorizontal: S.lg,
                    borderRadius: R.lg,
                    borderTopRightRadius: isUser ? 4 : R.lg,
                    borderTopLeftRadius: isUser ? R.lg : 4,
                    borderWidth: isUser ? 0 : 1,
                    borderColor: C.border,
                  }}
                >
                  <Text
                    style={{
                      color: isUser ? C.white : C.ink,
                      fontSize: 15,
                      lineHeight: 21,
                    }}
                  >
                    {message.text}
                  </Text>
                </View>
              </MotiView>
            );
          })}

          {sending && (
            <View
              style={{
                alignSelf: "flex-start",
                marginBottom: S.md,
              }}
            >
              <View
                style={{
                  backgroundColor: C.surface,
                  padding: S.md,
                  paddingHorizontal: S.lg,
                  borderRadius: R.lg,
                  borderTopLeftRadius: 4,
                  borderWidth: 1,
                  borderColor: C.border,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: S.sm,
                }}
              >
                <ActivityIndicator
                  size="small"
                  color={C.primary}
                />
                <Text style={T.caption}>
                  {t("aiAnalyzing")}
                </Text>
              </View>
            </View>
          )}

          {messages.length === 1 && (
            <View style={{ marginTop: S.lg }}>
              <Text
                style={[
                  T.micro,
                  { marginBottom: S.sm },
                ]}
              >
                Try asking
              </Text>

              {suggestions.map((suggestion) => (
                <Pressable
                  key={suggestion}
                  onPress={() => setInput(suggestion)}
                  style={{ marginBottom: S.sm }}
                >
                  <View
                    style={{
                      backgroundColor: C.surface,
                      borderWidth: 1,
                      borderColor: C.border,
                      padding: S.md,
                      paddingHorizontal: S.lg,
                      borderRadius: R.md,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text style={[T.body, { flex: 1 }]}>
                      {suggestion}
                    </Text>

                    <Ionicons
                      name="arrow-forward"
                      size={16}
                      color={C.ink3}
                    />
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>

        {imageBase64 && (
          <View
            style={{
              padding: S.sm,
              backgroundColor: C.surface,
              borderTopWidth: 1,
              borderTopColor: C.border,
              flexDirection: "row",
              alignItems: "center",
              gap: S.md,
            }}
          >
            <Image
              source={{
                uri: `data:${imageMime || "image/jpeg"};base64,${imageBase64}`,
              }}
              style={{
                width: 50,
                height: 50,
                borderRadius: 8,
              }}
            />

            <Text
              style={{
                flex: 1,
                fontSize: 12,
                color: C.ink2,
              }}
            >
              {t("aiPrescriptionAttached")}
            </Text>

            <Pressable
              onPress={() => {
                setImageBase64(null);
                setImageMime(null);
              }}
              style={{ padding: 8 }}
            >
              <Ionicons
                name="close-circle"
                size={24}
                color={C.danger}
              />
            </Pressable>
          </View>
        )}

        <View
          style={{
            backgroundColor: C.surface,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: C.border,
            paddingHorizontal: S.lg,
            paddingTop: S.md,
            paddingBottom: isKeyboardVisible
              ? S.md
              : Math.max(insets.bottom, S.md),
            flexDirection: "row",
            alignItems: "flex-end",
            gap: S.sm,
          }}
        >
          <Pressable
            onPress={showImageOptions}
            style={{
              paddingBottom: 10,
              paddingRight: 4,
            }}
          >
            <Ionicons
              name="camera"
              size={26}
              color={C.primary}
            />
          </Pressable>

          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={t("aiPlaceholder")}
            placeholderTextColor={C.ink3}
            multiline
            style={{
              flex: 1,
              maxHeight: 120,
              backgroundColor: C.surfaceMuted,
              borderRadius: 22,
              paddingHorizontal: S.lg,
              paddingTop: Platform.OS === "ios" ? 12 : 8,
              paddingBottom: Platform.OS === "ios" ? 12 : 8,
              fontSize: 15,
              color: C.ink,
            }}
            onSubmitEditing={send}
            editable={!sending}
          />

          <Pressable
            onPress={send}
            disabled={
              sending || (!input.trim() && !imageBase64)
            }
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor:
                sending || (!input.trim() && !imageBase64)
                  ? C.ink4
                  : C.primary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons
              name="arrow-up"
              size={20}
              color={C.white}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
