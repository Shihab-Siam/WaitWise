import { useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, Alert } from "react-native";
import { login } from "../api/auth";

export default function LoginScreen({
  onLogin,
  onGoSignup,
  onForgotPassword,
}: {
  onLogin: (role: string) => void;
  onGoSignup: () => void;
  onForgotPassword: () => void
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!email.trim() || !password) {
      Alert.alert("Missing info", "Enter email and password");
      return;
    }
    setLoading(true);
    try {
      const user = await login(email.trim(), password);
      console.log("[login] success, role =", user.role);
      onLogin(user.role);
    } catch (err: any) {
      console.log("[login] error:", err?.response?.data || err.message);
      Alert.alert("Login failed", err?.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={{ flex: 1, padding: 24, justifyContent: "center", backgroundColor: "#fff" }}>
      <Text style={{ fontSize: 32, fontWeight: "700", color: "#2563EB", marginBottom: 8 }}>
        WaitWise
      </Text>
      <Text style={{ color: "#6B7280", marginBottom: 32 }}>
        Don't just track your queue. Know when you'll be served.
      </Text>

      <Text style={{ fontWeight: "600", marginBottom: 6 }}>Email</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="you@example.com"
        placeholderTextColor="#9CA3AF"
        style={{
          borderWidth: 1,
          borderColor: "#D1D5DB",
          borderRadius: 8,
          padding: 12,
          marginBottom: 16,
        }}
      />

      <Text style={{ fontWeight: "600", marginBottom: 6 }}>Password</Text>
      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="Your password"
        placeholderTextColor="#9CA3AF"
        style={{
          borderWidth: 1,
          borderColor: "#D1D5DB",
          borderRadius: 8,
          padding: 12,
          marginBottom: 24,
        }}
      />

      <Pressable
        onPress={handleLogin}
        disabled={loading}
        style={{
          backgroundColor: loading ? "#93C5FD" : "#2563EB",
          padding: 14,
          borderRadius: 8,
          alignItems: "center",
        }}
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={{ color: "white", fontWeight: "600" }}>Sign in</Text>
        )}
      </Pressable>

	<Pressable
	  onPress={onForgotPassword}
	  style={{ marginTop: 12, alignItems: "center" }}
	>
	  <Text style={{ color: "#6B7280", fontSize: 13 }}>Forgot password?</Text>
	</Pressable>

      <Pressable
        onPress={onGoSignup}
        style={{ marginTop: 16, alignItems: "center" }}
      >
        <Text style={{ color: "#2563EB", fontWeight: "600" }}>
          New to WaitWise? Create an account
        </Text>
      </Pressable>

      <Text style={{ color: "#9CA3AF", fontSize: 11, textAlign: "center", marginTop: 32 }}>
        Wait wisely, not blindly.
      </Text>
    </View>
  );
}
