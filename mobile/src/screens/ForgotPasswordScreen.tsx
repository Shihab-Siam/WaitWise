import { useState } from "react";
import {
  View, Text, TextInput, Pressable, ActivityIndicator,
  Alert, KeyboardAvoidingView, Platform, ScrollView,
} from "react-native";
import { requestPasswordReset, resetPassword } from "../api/auth";

const input = {
  borderWidth: 1,
  borderColor: "#D1D5DB",
  borderRadius: 8,
  padding: 12,
  marginTop: 4,
  backgroundColor: "white",
} as const;

export default function ForgotPasswordScreen({
  onBack,
  onDone,
}: {
  onBack: () => void;
  onDone: () => void;
}) {
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function sendCode() {
    if (!email.trim()) return Alert.alert("Missing", "Enter your email");
    setLoading(true);
    try {
      await requestPasswordReset(email.trim());
      setStep("confirm");
      Alert.alert(
        "Code sent",
        "If that email exists, a 6-digit code was sent. Check your inbox (or the server log)."
      );
    } catch (err: any) {
      Alert.alert("Failed", err?.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }

  async function submitReset() {
    if (!code.trim() || newPassword.length < 8) {
      return Alert.alert("Check your input", "Enter the 6-digit code and a password of 8+ characters");
    }
    setLoading(true);
    try {
      await resetPassword(email.trim(), code.trim(), newPassword);
      Alert.alert("Password reset", "You can now sign in with your new password", [
        { text: "OK", onPress: onDone },
      ]);
    } catch (err: any) {
      Alert.alert("Reset failed", err?.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: "#fff" }}
    >
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 60 }}>
        <Pressable onPress={onBack} style={{ marginBottom: 24 }}>
          <Text style={{ color: "#2563EB", fontWeight: "600" }}>← Back</Text>
        </Pressable>

        <Text style={{ fontSize: 26, fontWeight: "700", color: "#111827" }}>
          Reset your password
        </Text>
        <Text style={{ color: "#6B7280", marginTop: 6, marginBottom: 24 }}>
          {step === "request"
            ? "We'll email you a 6-digit code."
            : "Enter the code we sent and choose a new password."}
        </Text>

        <Text style={{ fontWeight: "600" }}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          editable={step === "request"}
          style={[input, step === "confirm" && { backgroundColor: "#F3F4F6", color: "#6B7280" }]}
        />

        {step === "confirm" && (
          <>
            <Text style={{ fontWeight: "600", marginTop: 16 }}>6-digit code</Text>
            <TextInput
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              maxLength={6}
              style={input}
            />

            <Text style={{ fontWeight: "600", marginTop: 16 }}>New password</Text>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="At least 8 characters"
              style={input}
            />
          </>
        )}

        <Pressable
          onPress={step === "request" ? sendCode : submitReset}
          disabled={loading}
          style={{
            backgroundColor: loading ? "#93C5FD" : "#2563EB",
            padding: 14, borderRadius: 8, alignItems: "center", marginTop: 24,
          }}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={{ color: "white", fontWeight: "600" }}>
              {step === "request" ? "Send code" : "Reset password"}
            </Text>
          )}
        </Pressable>

        {step === "confirm" && (
          <Pressable onPress={sendCode} style={{ marginTop: 16, alignItems: "center" }}>
            <Text style={{ color: "#6B7280", fontSize: 13 }}>Resend code</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
