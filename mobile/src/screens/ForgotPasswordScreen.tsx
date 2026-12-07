import { useState } from "react";
import { View, Text, Alert, KeyboardAvoidingView, Platform, ScrollView, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen, Header, Button, Input } from "../components/ui";
import { requestPasswordReset, resetPassword } from "../api/auth";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";
import { useLanguage } from "../LanguageProvider";

export default function ForgotPasswordScreen({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const { C, T } = useTheme();
  const { t } = useLanguage();
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [channel, setChannel] = useState<"EMAIL" | "PHONE">("EMAIL");
  const insets = useSafeAreaInsets();

  async function sendCode() {
    // 1. FIX: Strict email validation
    if (channel === "EMAIL") {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        return Alert.alert("Invalid Email", "Please enter a valid email like example@gmail.com");
      }
    } else {
      if (email.trim().length < 10) return Alert.alert("Invalid Phone", "Enter a valid phone number");
    }

    setLoading(true);
    try {
      await requestPasswordReset(email.trim(), channel);
      setStep("confirm");
      Alert.alert("Code sent", `If that ${channel === 'EMAIL' ? 'email' : 'phone'} exists, a 6-digit code was sent.`);
    } catch (err: any) {
      Alert.alert("Failed", err?.response?.data?.error || err.message);
    } finally { setLoading(false); }
  }

  async function submitReset() {
    if (!code.trim() || newPassword.length < 8)
      return Alert.alert("Check your input", "Enter the 6-digit code and a password of 8+ characters");
    setLoading(true);
    try {
      await resetPassword(email.trim(), channel, code.trim(), newPassword);
      Alert.alert("Password reset", "You can now sign in with your new password", [{ text: "OK", onPress: onDone }]);
    } catch (err: any) {
      Alert.alert("Reset failed", err?.response?.data?.error || err.message);
    } finally { setLoading(false); }
  }

  return (
    <Screen>
      <Header
        title={t("resetPassword")}
        subtitle={step === "request" ? "Choose how to receive your code" : "Enter the code we sent you"}
        onBack={onBack}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} keyboardShouldPersistTaps="handled">
          
          {/* 2. FIX: The Toggle Buttons */}
          {step === "request" && (
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 20 }}>
              <Pressable onPress={() => setChannel("EMAIL")} style={{ flex: 1, padding: 12, backgroundColor: channel === "EMAIL" ? "#2563EB" : "#F3F4F6", borderRadius: 8, alignItems: "center" }}>
                <Text style={{ color: channel === "EMAIL" ? "white" : "black", fontWeight: "600" }}>{t("email")}</Text>
              </Pressable>
              <Pressable onPress={() => setChannel("PHONE")} style={{ flex: 1, padding: 12, backgroundColor: channel === "PHONE" ? "#2563EB" : "#F3F4F6", borderRadius: 8, alignItems: "center" }}>
                <Text style={{ color: channel === "PHONE" ? "white" : "black", fontWeight: "600" }}>{t("phone")}</Text>
              </Pressable>
            </View>
          )}

          <Input
            label={channel === "EMAIL" ? "Email" : "Phone Number"}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType={channel === "EMAIL" ? "email-address" : "phone-pad"}
            editable={step === "request"}
            placeholder={channel === "EMAIL" ? "you@example.com" : "+8801700000000"}
          />
          
          {step === "confirm" && (
            <>
              <Input label={t("enterCode")} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
              <Input label={t("newPassword")} value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="At least 8 characters" />
            </>
          )}
          
          <Button
            title={step === "request" ? t("sendCode") : t("resetPassword")}
            onPress={step === "request" ? sendCode : submitReset}
            loading={loading}
            style={{ marginTop: S.sm }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
