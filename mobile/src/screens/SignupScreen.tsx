import { useState } from "react";
import { View, Text, Pressable, Alert, Image, Platform, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view"; // <-- ADDED
import * as ImagePicker from "expo-image-picker";
import * as AppleAuthentication from 'expo-apple-authentication';
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import { Screen, Header, Button, Input } from "../components/ui";
import { api } from "../api/client";
import { register } from "../api/auth";
import { setToken, setRefreshToken, setUser } from "../store/auth";
import { S, R } from "../theme";
import { useLanguage } from "../LanguageProvider";
import { useTheme } from "../ThemeProvider";
import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isErrorWithCode,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
  statusCodes,
} from "react-native-nitro-google-signin";

// This is the same Web OAuth client ID used by the backend to verify Google ID tokens.
GoogleOneTapSignIn.configure({
  webClientId: "281794401002-4kum173131iutmh10as5m2bpktnjj9kr.apps.googleusercontent.com",
  offlineAccess: false,
});

// ─── REAL GOOGLE LOGO SVG ───
const GoogleLogo = ({ size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 48 48">
    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
    <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
  </Svg>
);

export default function SignupScreen({ onBack, onPendingVerification, onSignedUp }: { onBack: () => void; onPendingVerification: (email: string, emailSent: boolean) => void; onSignedUp: (role: string) => void }) {
  const { C, T } = useTheme();
  const { t } = useLanguage();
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
  const [showManualForm, setShowManualForm] = useState(false);
  const insets = useSafeAreaInsets();

  async function signInWithGoogle() {
    if (loading) return;

    setLoading(true);
    try {
      await GoogleOneTapSignIn.checkPlayServices();

      let response = await GoogleOneTapSignIn.signIn();

      if (isNoSavedCredentialFoundResponse(response)) {
        response = await GoogleOneTapSignIn.createAccount();
      }

      if (isNoSavedCredentialFoundResponse(response)) {
        response = await GoogleOneTapSignIn.presentExplicitSignIn();
      }

      if (isCancelledResponse(response)) {
        Alert.alert(
          "Google sign-in cancelled",
          "Google closed the sign-in flow. If you selected an account and returned here, check the Android OAuth package name and EAS signing SHA-1 in Google Cloud Console.",
        );
        return;
      }

      if (!isSuccessResponse(response)) {
        Alert.alert("Google Sign-In", "Google sign-in could not be completed. Please try again.");
        return;
      }

      const idToken = response.data.idToken;
      if (!idToken) {
        throw new Error("Google did not return an ID token. Please try again.");
      }

      await handleSocialLogin("google", { idToken });
    } catch (error: unknown) {
      let message = error instanceof Error ? error.message : "Unknown Google sign-in error.";

      if (isErrorWithCode(error)) {
        if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          message = "Google Play Services is missing or needs an update.";
        } else if (error.code === statusCodes.DEVELOPER_ERROR) {
          message = "Google OAuth configuration is incorrect. Check the Android package name and EAS signing SHA-1 in Google Cloud Console.";
        }
      }

      Alert.alert("Google Sign-In Error", message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSocialLogin(provider: 'google' | 'apple', credentials: any) {
    setLoading(true);
    try {
      const endpoint = provider === 'google' ? '/api/auth/google' : '/api/auth/apple';
      const res = await api.post(endpoint, credentials);
      if (!res.data.accessToken || !res.data.refreshToken || !res.data.user) {
        throw new Error("The server returned an incomplete sign-in response.");
      }
      await setToken(res.data.accessToken);
      await setRefreshToken(res.data.refreshToken);
      await setUser(res.data.user);
      onSignedUp(res.data.user.role);
    } catch (err: any) {
      Alert.alert(`${provider === 'google' ? 'Google' : 'Apple'} Signup Failed`, err?.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }

  async function signInWithApple() {
    if (Platform.OS !== "ios") {
      Alert.alert(
        "Apple sign-in setup required",
        "Native Apple sign-in is available on iOS. Android requires an Apple Services ID and a secure HTTPS OAuth callback, which must be configured in your Apple Developer account before this button can work on Android.",
      );
      return;
    }
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        throw new Error("Apple did not return an identity token. Please try again.");
      }
      await handleSocialLogin('apple', { identityToken: credential.identityToken });
    } catch (e: any) {
      if (e.code !== 'ERR_REQUEST_CANCELED') {
        Alert.alert("Apple Sign-In Error", "Apple sign-in requires an iOS device or native build.");
      }
    }
  }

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
      let finalImageUrl = "";
      if (profilePic) {
        const formData = new FormData();
        formData.append("image", { uri: profilePic, name: "profile.jpg", type: "image/jpeg" } as any);
        try {
          const uploadRes = await api.post("/api/upload", formData, { headers: { "Content-Type": "multipart/form-data" } });
          finalImageUrl = uploadRes.data.url;
        } catch (e) {
          console.log("Image upload failed", e);
        }
      }

      const result = await register({
        email: email.trim().toLowerCase(),
        username: username.trim(),
        name: name.trim(),
        phone: phone.trim() || undefined,
        password,
        profilePicUrl: finalImageUrl || undefined,
      });
      onPendingVerification(result.email || email.trim().toLowerCase(), result.emailSent);
    } catch (err: any) {
      const d = err?.response?.data;
      const msg = d?.details?.map((x: any) => x.message).join("\n") || d?.error || err.message;
      Alert.alert("Signup failed", msg);
    } finally { setLoading(false); }
  }

  return (
    <Screen>
      <Header title="Create account" subtitle="Join WaitWise to track live queues" onBack={onBack} />
      
      {/* REPLACED WITH KEYBOARD AWARE SCROLL VIEW */}
      <KeyboardAwareScrollView 
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: S.lg, paddingBottom: insets.bottom + S.xxl }} 
        keyboardShouldPersistTaps="handled"
        enableOnAndroid={true}
        extraScrollHeight={120} // <-- Pushes the inputs up well above the keyboard
      >

        {/* ─── SOCIAL BUTTONS (FIRST WINDOW) ─── */}
        <View style={{ justifyContent: 'center', paddingVertical: S.xxl }}>
          <Text style={[T.h1, { textAlign: 'center', marginBottom: S.sm }]}>{t("welcomeText")}</Text>
          <Text style={[T.body, { textAlign: 'center', color: C.ink2, marginBottom: S.xxl }]}>
            Don't just track your queue. Know when you'll be served.
          </Text>

          {/* Google Button */}
          <Pressable
            onPress={signInWithGoogle}
            disabled={loading}
            style={[styles.socialButton, { backgroundColor: C.surface, borderColor: C.border, opacity: loading ? 0.5 : 1 }]}
          >
            <GoogleLogo size={20} />
            <Text style={[T.bodyStrong, { color: C.ink }]}>{t("continueGoogle")}</Text>
          </Pressable>

          {/* Apple Button */}
          <Pressable
            onPress={signInWithApple}
            disabled={loading}
            style={[styles.socialButton, { backgroundColor: "#000000", borderColor: "#000000" }]}
          >
            <Ionicons name="logo-apple" size={20} color="white" />
            <Text style={[T.bodyStrong, { color: "white" }]}>{t("continueApple")}</Text>
          </Pressable>

          {/* Divider */}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: S.lg }}>
            <View style={{ flex: 1, height: 1, backgroundColor: C.border }} />
            <Text style={[T.caption, { marginHorizontal: S.md, color: C.ink3 }]}>{t("or")}</Text>
            <View style={{ flex: 1, height: 1, backgroundColor: C.border }} />
          </View>

          {/* Toggle Manual Form */}
          <Pressable onPress={() => setShowManualForm(!showManualForm)}>
            <Text style={[T.bodyStrong, { textAlign: 'center', color: C.primary }]}>
              {showManualForm ? t("hideManual") : t("signUpEmail")}
            </Text>
          </Pressable>
        </View>

        {/* ─── MANUAL FORM ─── */}
        {showManualForm && (
          <View style={{ marginTop: S.xl }}>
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

            <Input label={t("fullName")} value={name} onChangeText={setName} placeholder="Karim Ahmed" />
            <Input label={t("email")} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
            <Input
              label={t("username")}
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
            <Input label={t("phoneOptional")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+8801700000000" />
            <Input label={t("password")} value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters" />
            <Input label={t("confirmPassword")} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Re-type your password" />

            <Button title={t("createAccount")} onPress={submit} loading={loading} style={{ marginTop: S.sm }} />
          </View>
        )}

        <Pressable onPress={onBack} style={{ alignItems: "center", marginTop: S.xl, marginBottom: S.xxl }}>
          <Text style={T.caption}>
            {t("alreadyHaveAccount")} <Text style={{ color: C.primary, fontWeight: "600" }}>Sign in</Text>
          </Text>
        </Pressable>
      </KeyboardAwareScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  socialButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 50,
    borderWidth: 1,
    borderRadius: R.md,
    marginBottom: S.md,
  }
});
