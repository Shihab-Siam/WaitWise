import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Screen, Header, Button, Input } from "../components/ui";
import { resendRegistrationCode, verifyRegistrationCode } from "../api/auth";
import { S } from "../theme";
import { useTheme } from "../ThemeProvider";

export default function RegistrationVerifyScreen({
  email: initialEmail,
  emailSent = true,
  onBack,
  onVerified,
}: {
  email: string;
  emailSent?: boolean;
  onBack: () => void;
  onVerified: () => void;
}) {
  const { C, T } = useTheme();
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(emailSent);

  async function resend() {
    if (!email.trim()) return Alert.alert("Email required", "Enter the email used to create your account.");
    setLoading(true);
    try {
      const result = await resendRegistrationCode(email.trim());
      setSent(!!result.sent);
      if (result.sent) {
        Alert.alert("Code sent", "Check your inbox and spam folder.");
      } else if (result.retryAfterSeconds) {
        Alert.alert("Please wait", `You can request another code in ${result.retryAfterSeconds} seconds.`);
      } else {
        Alert.alert("Email delivery unavailable", "WaitWise could not send the code. Check your connection and try again.");
      }
    } catch (error: any) {
      Alert.alert("Could not send code", error?.response?.data?.error || error.message);
    } finally {
      setLoading(false);
    }
  }

  async function verify() {
    if (!/^\\d{6}$/.test(code.trim())) return Alert.alert("Invalid code", "Enter the six-digit code from your email.");
    setLoading(true);
    try {
      await verifyRegistrationCode(email.trim(), code.trim());
      Alert.alert("Email verified", "Your account is verified. You can now sign in.", [
        { text: "Continue", onPress: onVerified },
      ]);
    } catch (error: any) {
      Alert.alert("Verification failed", error?.response?.data?.error || error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Header title="Verify your email" subtitle="Confirm your email address to activate your WaitWise account." onBack={onBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: S.xxl }} keyboardShouldPersistTaps="handled">
          <Text style={[T.body, { color: C.ink2, marginBottom: S.lg }]}>
            We sent a six-digit verification code to your email. The code expires after five minutes.
          </Text>
          <Input label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" editable={!sent} />
          <Input label="Six-digit verification code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
          <Button title="Verify email" onPress={verify} loading={loading} style={{ marginTop: S.md }} />
          <View style={{ marginTop: S.md }}>
            <Button title="Resend verification code" variant="secondary" onPress={resend} loading={loading} />
          </View>
          {!sent && (
            <Text style={[T.caption, { color: C.danger, marginTop: S.md }]}>
              No email has been delivered yet. Use Resend after checking your connection.
            </Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
