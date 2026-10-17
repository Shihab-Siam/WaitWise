import { useState } from "react";
import { View, Text, TextInput, Pressable, Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { api } from "../api/client";
import { login } from "../api/auth";

const inputStyle = { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 12, marginTop: 4, backgroundColor: "white" } as const;

export default function SignupScreen({ onBack, onSignedUp }: { onBack: () => void; onSignedUp: (role: string) => void; }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  
  const [usernameOk, setUsernameOk] = useState<boolean | null>(null);
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [loading, setLoading] = useState(false);

  async function checkUsername(u: string) {
    if (u.length < 3) { setUsernameOk(null); return; }
    setUsernameChecking(true);
    try {
      const { data } = await api.get(`/api/auth/check-username?u=${encodeURIComponent(u)}`);
      setUsernameOk(!!data.available);
    } catch { setUsernameOk(null); } finally { setUsernameChecking(false); }
  }

  async function submit() {
    // 1. Client-side validation (Instant feedback, no API call needed)
    if (!name.trim() || !email.trim() || !username.trim() || !password) {
      return Alert.alert("Missing Info", "Please fill in all required fields.");
    }
    if (password.length < 8) {
      return Alert.alert("Weak Password", "Password must be at least 8 characters.");
    }
    if (password !== confirmPassword) {
      return Alert.alert("Passwords Don't Match", "Please make sure both passwords are identical.");
    }
    if (usernameOk === false) {
      return Alert.alert("Username Taken", "Please choose a different username.");
    }

    setLoading(true);
    try {
      await api.post("/api/auth/register", {
        email: email.trim(),
        username: username.trim(),
        name: name.trim(),
        phone: phone.trim() || undefined, // Send undefined if empty
        password,
        role: "PATIENT",
      });
      const user = await login(email.trim(), password);
      onSignedUp(user.role);
    } catch (err: any) {
      // 2. Extract the exact Zod error from the backend
      const serverData = err?.response?.data;
      let errorMsg = err.message;
      
      if (serverData?.details && Array.isArray(serverData.details)) {
        // If your global error handler passes the Zod array
        errorMsg = serverData.details.map((d: any) => d.message).join("\n");
      } else if (serverData?.error) {
        errorMsg = serverData.error;
      }
      
      Alert.alert("Signup Failed", errorMsg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: "#fff" }}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 60 }}>
        <Text style={{ fontSize: 28, fontWeight: "700", color: "#2563EB" }}>Create Account</Text>
        <Text style={{ color: "#6B7280", marginTop: 6, marginBottom: 24 }}>Join WaitWise to track live queues.</Text>

        <Text style={{ fontWeight: "600" }}>Full Name *</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Karim Ahmed" style={inputStyle} />

        <Text style={{ fontWeight: "600", marginTop: 16 }}>Email Address *</Text>
        <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" style={inputStyle} />

        <Text style={{ fontWeight: "600", marginTop: 16 }}>Username *</Text>
        <TextInput value={username} onChangeText={(t) => { setUsername(t); checkUsername(t); }} autoCapitalize="none" placeholder="karim_ahmed" style={inputStyle} />
        {usernameChecking && <Text style={{ color: "#6B7280", fontSize: 12, marginTop: 4 }}>Checking availability...</Text>}
        {!usernameChecking && usernameOk === false && <Text style={{ color: "#DC2626", fontSize: 12, marginTop: 4 }}>Username is already taken.</Text>}
        {!usernameChecking && usernameOk === true && <Text style={{ color: "#16A34A", fontSize: 12, marginTop: 4 }}>Username is available!</Text>}

        <Text style={{ fontWeight: "600", marginTop: 16 }}>Phone Number (Optional)</Text>
        <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+8801700000000" style={inputStyle} />

        <Text style={{ fontWeight: "600", marginTop: 16 }}>Password *</Text>
        <TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters" style={inputStyle} />

        <Text style={{ fontWeight: "600", marginTop: 16 }}>Confirm Password *</Text>
        <TextInput value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Re-type your password" style={inputStyle} />

        <Pressable onPress={submit} disabled={loading} style={{ backgroundColor: loading ? "#93C5FD" : "#2563EB", padding: 14, borderRadius: 8, alignItems: "center", marginTop: 24 }}>
          {loading ? <ActivityIndicator color="white" /> : <Text style={{ color: "white", fontWeight: "700" }}>Create Account</Text>}
        </Pressable>

        <Pressable onPress={onBack} style={{ marginTop: 16, alignItems: "center" }}>
          <Text style={{ color: "#6B7280", fontWeight: "600" }}>Already have an account? Sign in</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
