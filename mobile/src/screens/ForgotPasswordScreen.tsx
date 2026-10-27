import { useState } from "react";
import { View, Text, Alert, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen, Header, Button, Input } from "../components/ui";
import { requestPasswordReset, resetPassword } from "../api/auth";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";

export default function ForgotPasswordScreen({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const { C, T } = useTheme();
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const insets = useSafeAreaInsets();

  async function sendCode() {
    if (!email.trim()) return Alert.alert("Missing", "Enter your email");
    setLoading(true);
    try {
      await requestPasswordReset(email.trim());
      setStep("confirm");
      Alert.alert("Code sent", "If that email exists, a 6-digit code was sent. Check your inbox.");
    } catch (err: any) {
      Alert.alert("Failed", err?.response?.data?.error || err.message);
    } finally { setLoading(false); }
  }

  async function submitReset() {
    if (!code.trim() || newPassword.length < 8)
      return Alert.alert("Check your input", "Enter the 6-digit code and a password of 8+ characters");
    setLoading(true);
    try {
      await resetPassword(email.trim(), code.trim(), newPassword);
      Alert.alert("Password reset", "You can now sign in with your new password", [{ text: "OK", onPress: onDone }]);
    } catch (err: any) {
      Alert.alert("Reset failed", err?.response?.data?.error || err.message);
    } finally { setLoading(false); }
  }

  return (
    <Screen>
      <Header
        title="Reset your password"
        subtitle={step === "request" ? "We'll email you a 6-digit code" : "Enter the code we sent you"}
        onBack={onBack}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} keyboardShouldPersistTaps="handled">
          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            editable={step === "request"}
          />
          {step === "confirm" && (
            <>
              <Input label="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
              <Input label="New password" value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="At least 8 characters" />
            </>
          )}
          <Button
            title={step === "request" ? "Send code" : "Reset password"}
            onPress={step === "request" ? sendCode : submitReset}
            loading={loading}
            style={{ marginTop: S.sm }}
          />
          {step === "confirm" && (
            <Text onPress={sendCode} style={[T.caption, { textAlign: "center", marginTop: S.lg }]}>
              Resend code
            </Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
