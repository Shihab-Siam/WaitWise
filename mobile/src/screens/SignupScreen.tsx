import { useState } from "react";
import { View, Text, Pressable, Alert, Image, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Button, Input } from "../components/ui";
import { api } from "../api/client";
import { login } from "../api/auth";
import { S, R } from "../theme";
import { useTheme } from "../ThemeProvider";

export default function SignupScreen({ onBack, onSignedUp }: { onBack: () => void; onSignedUp: (role: string) => void }) {
  const { C, T } = useTheme();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profilePic, setProfilePic] = useState<string | null>(null);
  const [usernameOk, setUsernameOk] = useState<boolean | null>(null);
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [loading, setLoading] = useState(false);
  const insets = useSafeAreaInsets();

  async function checkUsername(u: string) {
    if (u.length < 3) { setUsernameOk(null); return; }
    setUsernameChecking(true);
    try {
      const { data } = await api.get(`/api/auth/check-username?u=${encodeURIComponent(u)}`);
      setUsernameOk(!!data.available);
    } catch { setUsernameOk(null); } finally { setUsernameChecking(false); }
  }

  async function takePhoto() {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) return Alert.alert("Permission Denied", "We need camera access.");
    const r = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.5 });
    if (!r.canceled) setProfilePic(r.assets[0].uri);
  }
  async function pickFromGallery() {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return Alert.alert("Permission Denied", "We need photo access.");
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.5 });
    if (!r.canceled) setProfilePic(r.assets[0].uri);
  }
  function showImageOptions() {
    Alert.alert("Profile picture", "Choose a source", [
      { text: "Take photo", onPress: takePhoto },
      { text: "Choose from library", onPress: pickFromGallery },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  async function submit() {
    if (!name.trim() || !email.trim() || !username.trim() || !password)
      return Alert.alert("Missing info", "Please fill in all required fields.");
    if (password.length < 8) return Alert.alert("Weak password", "Use at least 8 characters.");
    if (password !== confirmPassword) return Alert.alert("Passwords differ", "Please make both passwords identical.");
    if (usernameOk === false) return Alert.alert("Username taken", "Please choose a different username.");
    setLoading(true);
    try {
      await api.post("/api/auth/register", {
        email: email.trim(), username: username.trim(), name: name.trim(),
        phone: phone.trim() || undefined, password, role: "PATIENT",
      });
      const user = await login(email.trim(), password);
      onSignedUp(user.role);
    } catch (err: any) {
      const d = err?.response?.data;
      const msg = d?.details?.map((x: any) => x.message).join("\n") || d?.error || err.message;
      Alert.alert("Signup failed", msg);
    } finally { setLoading(false); }
  }

  return (
    <Screen>
      <Header title="Create account" subtitle="Join WaitWise to track live queues" onBack={onBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: "center", marginVertical: S.lg }}>
            <Pressable onPress={showImageOptions} style={{
              width: 96, height: 96, borderRadius: 48, overflow: "hidden",
              backgroundColor: C.surfaceMuted, alignItems: "center", justifyContent: "center",
              borderWidth: 1, borderColor: C.border,
            }}>
              {profilePic ? (
                <Image source={{ uri: profilePic }} style={{ width: "100%", height: "100%" }} />
              ) : (
                <Ionicons name="camera-outline" size={28} color={C.ink3} />
              )}
            </Pressable>
            <Text style={[T.caption, { marginTop: S.sm }]}>Add profile photo</Text>
          </View>

          <Input label="Full name" value={name} onChangeText={setName} placeholder="Karim Ahmed" />
          <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
          <Input
            label="Username"
            value={username}
            onChangeText={(t) => { setUsername(t); checkUsername(t); }}
            autoCapitalize="none"
            placeholder="karim_ahmed"
            error={!usernameChecking && usernameOk === false ? "Username is already taken" : undefined}
          />
          {usernameChecking && <Text style={[T.caption, { marginTop: -S.sm, marginBottom: S.md }]}>Checking availability…</Text>}
          {!usernameChecking && usernameOk === true && (
            <Text style={[T.caption, { color: C.success, marginTop: -S.sm, marginBottom: S.md }]}>Username is available</Text>
          )}
          <Input label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+8801700000000" />
          <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters" />
          <Input label="Confirm password" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Re-type your password" />

          <Button title="Create account" onPress={submit} loading={loading} style={{ marginTop: S.sm }} />

          <Pressable onPress={onBack} style={{ alignItems: "center", marginTop: S.xl }}>
            <Text style={T.caption}>
              Already have an account? <Text style={{ color: C.primary, fontWeight: "600" }}>Sign in</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
