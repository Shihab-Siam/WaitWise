import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { api } from "../api/client";
import { login } from "../api/auth";

const inputStyle = {
  borderWidth: 1,
  borderColor: "#D1D5DB",
  borderRadius: 8,
  padding: 12,
  marginTop: 4,
  backgroundColor: "white",
} as const;

export default function SignupScreen({
  onBack,
  onSignedUp,
}: {
  onBack: () => void;
  onSignedUp: (role: string) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [usernameOk, setUsernameOk] = useState<boolean | null>(null);
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [loading, setLoading] = useState(false);

  async function checkUsername(u: string) {
    if (u.length < 3) {
      setUsernameOk(null);
      return;
    }
    setUsernameChecking(true);
    try {
      const { data } = await api.get(
        `/api/auth/check-username?u=${encodeURIComponent(u)}`
      );
      setUsernameOk(!!data.available);
    } catch {
      setUsernameOk(null);
    } finally {
      setUsernameChecking(false);
    }
  }

  async function submit() {
    if (!name.trim() || !email.trim() || !username.trim() || !password) {
      Alert.alert("Missing info", "Fill in all required fields");
      return;
    }
    if (password.length < 8) {
      Alert.alert("Weak password", "Password must be at least 8 characters");
      return;
    }
    if (usernameOk === false) {
      Alert.alert("Username taken", "Pick a different username");
      return;
    }
    setLoading(true);
    try {
      await api.post("/api/auth/register", {
        email: email.trim(),
        username: username.trim(),
        name: name.trim(),
        phone: phone.trim() || undefined,
        password,
        role: "PATIENT",
      });
      const user = await login(email.trim(), password);
      onSignedUp(user.role);
    } catch (err: any) {
      console.log("[signup] error", err?.response?.data || err.message);
      Alert.alert("Signup failed", err?.response?.data?.error || err.message);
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
        <Text style={{ fontSize: 28, fontWeight: "700", color: "#2563EB" }}>
          Create your account
        </Text>
        <Text style={{ color: "#6B7280", marginTop: 6, marginBottom: 24 }}>
          It takes less than a minute.
        </Text>

        <Text style={{ fontWeight: "600" }}>Full name *</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Karim Ahmed" style={inputStyle} />

        <Text style={{ fontWeight: "600", marginTop: 16 }}>Email *</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.com"
          style={inputStyle}
        />

        <Text style={{ fontWeight: "600", marginTop: 16 }}>Username *</Text>
        <TextInput
          value={username}
          onChangeText={(t) => {
            setUsername(t);
            checkUsername(t);
          }}
          autoCapitalize="none"
          placeholder="karim_ahmed"
          style={inputStyle}
        />
        {usernameChecking && (
          <Text style={{ color: "#6B7280", fontSize: 12, marginTop: 4 }}>Checking…</Text>
        )}
        {!usernameChecking && usernameOk === false && (
          <Text style={{ color: "#DC2626", fontSize: 12, marginTop: 4 }}>Username taken</Text>
        )}
        {!usernameChecking && usernameOk === true && (
          <Text style={{ color: "#16A34A", fontSize: 12, marginTop: 4 }}>Available</Text>
        )}

        <Text style={{ fontWeight: "600", marginTop: 16 }}>Phone (optional)</Text>
        <TextInput
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+8801…"
          style={inputStyle}
        />

        <Text style={{ fontWeight: "600", marginTop: 16 }}>Password *</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="At least 8 characters"
          style={inputStyle}
        />

        <Pressable
          onPress={submit}
          disabled={loading}
          style={{
            backgroundColor: loading ? "#93C5FD" : "#2563EB",
            padding: 14,
            borderRadius: 8,
            alignItems: "center",
            marginTop: 24,
          }}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={{ color: "white", fontWeight: "600" }}>Create account</Text>
          )}
        </Pressable>

        <Pressable onPress={onBack} style={{ marginTop: 16, alignItems: "center" }}>
          <Text style={{ color: "#6B7280" }}>Back to sign in</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
