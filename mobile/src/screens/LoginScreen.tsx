import { useState } from "react";
import * as AppleAuthentication from "expo-apple-authentication";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../api/client";
import { setToken, setRefreshToken, setUser } from "../store/auth";
import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isErrorWithCode,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
  statusCodes,
} from "react-native-nitro-google-signin";
import { View, Text, Pressable, Alert, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view"; // <-- IMPORT
import { Screen, Button, Input, ThemeToggle } from "../components/ui";
import { useTheme } from "../ThemeProvider";
import { login } from "../api/auth";
import { S } from "../theme";
import { LogoWordmark } from "../components/ui/Logo";
import { useLanguage } from "../LanguageProvider";

// Use the same Web OAuth client as the WaitWise backend.
GoogleOneTapSignIn.configure({
  webClientId: "281794401002-4kum173131iutmh10as5m2bpktnjj9kr.apps.googleusercontent.com",
  offlineAccess: false,
});

const GoogleLogo = ({ size = 20 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 48 48">
    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
    <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
  </Svg>
);

import Svg, { Path } from "react-native-svg";

export default function LoginScreen({
  onLogin, onGoSignup, onForgotPassword, onVerifyEmail,
}: { onLogin: (role: string) => void; onGoSignup: () => void; onForgotPassword: () => void; onVerifyEmail: (email: string) => void }) {
  const { t } = useLanguage();
  const { C, T } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const insets = useSafeAreaInsets();

  async function handleLogin() {
    if (!email.trim() || !password) return Alert.alert("Missing info", "Enter email and password");
    setLoading(true);
    try { const u = await login(email.trim(), password); onLogin(u.role); }
    catch (e: any) {
      const message = e?.response?.data?.error || e.message;
      if (e?.response?.status === 403 && String(message).toLowerCase().includes("verify")) {
        Alert.alert("Email not verified", message, [
          { text: "Later", style: "cancel" },
          { text: "Verify email", onPress: () => onVerifyEmail(email.trim().toLowerCase()) },
        ]);
      } else {
        Alert.alert("Login failed", message);
      }
    }
    finally { setLoading(false); }
  }

  async function completeSocialLogin(provider: "google" | "apple", credentials: any) {
    setLoading(true);
    try {
      const endpoint = provider === "google" ? "/api/auth/google" : "/api/auth/apple";
      const { data } = await api.post(endpoint, credentials);
      if (!data.accessToken || !data.refreshToken || !data.user) {
        throw new Error("The server returned an incomplete sign-in response.");
      }
      await setToken(data.accessToken);
      await setRefreshToken(data.refreshToken);
      await setUser(data.user);
      onLogin(data.user.role);
    } catch (error: any) {
      Alert.alert(`${provider === "google" ? "Google" : "Apple"} sign-in failed`, error?.response?.data?.error || error.message);
    } finally {
      setLoading(false);
    }
  }

  async function signInGoogle() {
    if (loading) return;
    setLoading(true);
    try {
      await GoogleOneTapSignIn.checkPlayServices();
      let response = await GoogleOneTapSignIn.signIn();
      if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.createAccount();
      if (isNoSavedCredentialFoundResponse(response)) response = await GoogleOneTapSignIn.presentExplicitSignIn();
      if (isCancelledResponse(response)) {
        Alert.alert("Google sign-in cancelled", "Google closed the sign-in flow. If you selected an account, check the Android package name and EAS signing SHA-1 configuration.");
        return;
      }
      if (!isSuccessResponse(response) || !response.data.idToken) {
        throw new Error("Google did not return a valid ID token.");
      }
      await completeSocialLogin("google", { idToken: response.data.idToken });
    } catch (error: unknown) {
      let message = error instanceof Error ? error.message : "Unknown Google sign-in error.";
      if (isErrorWithCode(error) && error.code === statusCodes.DEVELOPER_ERROR) {
        message = "Google OAuth configuration is incorrect. Check the package name, signing SHA-1, and Web client ID.";
      }
      Alert.alert("Google sign-in error", message);
    } finally {
      setLoading(false);
    }
  }

  async function signInApple() {
    if (Platform.OS !== "ios") {
      Alert.alert("Apple sign-in setup required", "Android requires an Apple Services ID and secure HTTPS OAuth callback. That configuration is not yet available.");
      return;
    }
    if (loading) return;
    setLoading(true);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) throw new Error("Apple did not return an identity token.");
      await completeSocialLogin("apple", { identityToken: credential.identityToken });
    } catch (error: any) {
      if (error.code !== "ERR_REQUEST_CANCELED") {
        Alert.alert("Apple sign-in error", error?.response?.data?.error || error.message || "Apple sign-in failed.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <View style={{ position: "absolute", top: insets.top + 8, right: 16, zIndex: 10 }}>
        <ThemeToggle />
      </View>
      
      {/* REPLACED WITH KEYBOARD AWARE SCROLL VIEW */}
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: S.xxl, paddingBottom: insets.bottom + S.xxl }}
        keyboardShouldPersistTaps="handled"
        enableOnAndroid={true}
        extraScrollHeight={100}
      >
        <View style={{ alignItems: "center", marginBottom: S.xxxl }}>
          <LogoWordmark width={180} />
          <Text style={[T.caption, { textAlign: "center", marginTop: 12 }]}>
            Know when you'll actually be served.
          </Text>
        </View>

        <Input label={t("email")} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
        <Input label={t("password")} value={password} onChangeText={setPassword} secureTextEntry placeholder="Your password" />

        <Pressable onPress={onForgotPassword} style={{ alignSelf: "flex-end", marginBottom: S.lg }}>
          <Text style={[T.captionStrong, { color: C.primaryText }]}>{t("forgotPassword")}</Text>
        </Pressable>

        <Button title={t("signIn")} onPress={handleLogin} loading={loading} />

        <View style={{ flexDirection: "row", alignItems: "center", marginVertical: S.lg }}>
          <View style={{ flex: 1, height: 1, backgroundColor: C.border }} />
          <Text style={[T.caption, { marginHorizontal: S.md, color: C.ink3 }]}>{t("or")}</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: C.border }} />
        </View>
        <Pressable onPress={signInGoogle} disabled={loading} style={{ height: 50, borderRadius: 10, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, marginBottom: S.sm, opacity: loading ? 0.5 : 1 }}>
          <GoogleLogo size={20} />
          <Text style={[T.bodyStrong, { color: C.ink }]}>{t("continueGoogle")}</Text>
        </Pressable>
        <Pressable onPress={signInApple} disabled={loading} style={{ height: 50, borderRadius: 10, borderWidth: 1, borderColor: "#000", backgroundColor: "#000", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, marginBottom: S.sm, opacity: loading ? 0.5 : 1 }}>
          <Ionicons name="logo-apple" size={20} color="#fff" />
          <Text style={[T.bodyStrong, { color: "#fff" }]}>{t("continueApple")}</Text>
        </Pressable>

        <Pressable onPress={onGoSignup} style={{ alignItems: "center", marginTop: S.xl }}>
          <Text style={T.caption}>
            {t("newToWaitWise")}{" "}
            <Text style={{ color: C.primaryText, fontWeight: "600" }}>{t("createAccount")}</Text>
          </Text>
        </Pressable>

        <Text style={[T.micro, { textAlign: "center", marginTop: S.xxxl }]}>{t("waitWisely")}</Text>
      </KeyboardAwareScrollView>
    </Screen>
  );
}
