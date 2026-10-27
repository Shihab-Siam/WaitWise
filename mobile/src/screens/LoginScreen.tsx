import { useState } from "react";
import { View, Text, Pressable, Alert, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen, Button, Input, ThemeToggle } from "../components/ui";
import { useTheme } from "../ThemeProvider";
import { login } from "../api/auth";
import { S } from "../theme";
import { LogoWordmark } from "../components/ui/Logo"; // <-- Make sure this is imported

export default function LoginScreen({
  onLogin, onGoSignup, onForgotPassword,
}: { onLogin: (role: string) => void; onGoSignup: () => void; onForgotPassword: () => void }) {
  const { C, T } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const insets = useSafeAreaInsets();

  async function handleLogin() {
    if (!email.trim() || !password) return Alert.alert("Missing info", "Enter email and password");
    setLoading(true);
    try { const u = await login(email.trim(), password); onLogin(u.role); }
    catch (e: any) { Alert.alert("Login failed", e?.response?.data?.error || e.message); }
    finally { setLoading(false); }
  }

  return (
    <Screen>
      <View style={{ position: "absolute", top: insets.top + 8, right: 16, zIndex: 10 }}>
        <ThemeToggle />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: S.xxl, paddingBottom: insets.bottom + S.xxl }}
          keyboardShouldPersistTaps="handled"
        >
          {/* UPDATED LOGO BLOCK */}
          <View style={{ alignItems: "center", marginBottom: S.xxxl }}>
            <LogoWordmark size={38} />
            <Text style={[T.caption, { textAlign: "center", marginTop: 12 }]}>
              Know when you'll actually be served.
            </Text>
          </View>

          <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
          <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Your password" />

          <Pressable onPress={onForgotPassword} style={{ alignSelf: "flex-end", marginBottom: S.lg }}>
            <Text style={[T.captionStrong, { color: C.primaryText }]}>Forgot password?</Text>
          </Pressable>

          <Button title="Sign in" onPress={handleLogin} loading={loading} />

          <Pressable onPress={onGoSignup} style={{ alignItems: "center", marginTop: S.xl }}>
            <Text style={T.caption}>
              New to WaitWise?{" "}
              <Text style={{ color: C.primaryText, fontWeight: "600" }}>Create an account</Text>
            </Text>
          </Pressable>

          <Text style={[T.micro, { textAlign: "center", marginTop: S.xxxl }]}>Wait wisely, not blindly</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
