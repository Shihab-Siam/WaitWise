import { useState } from "react";
import { View, Text, Alert, KeyboardAvoidingView, Platform, ScrollView, Pressable } from "react-native";
import { Screen, Header, Button, Input } from "../components/ui";
import { api } from "../api/client";
import { S } from "../theme";

export default function VerifyScreen({ onBack }: { onBack: () => void }) {
  const [type, setType] = useState<"EMAIL" | "PHONE">("EMAIL");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoCode, setDemoCode] = useState<string | null>(null);

  async function sendCode() {
    setLoading(true);
    setDemoCode(null);
    try {
      const { data } = await api.post("/api/auth/otp/request", { type });
      
      // If the backend returns the code (because email/SMS failed), show it!
      if (data.devOtp) {
        setDemoCode(data.devOtp);
        Alert.alert("Demo Mode", `Provider failed. Use the code on screen.`);
      } else {
        Alert.alert("Success", `Code sent via ${type}. Check your ${type === "EMAIL" ? "inbox" : "messages"}.`);
      }
    } catch (err: any) {
      // If the backend threw an error (e.g. "No phone on file"), show it
      Alert.alert("Error", err?.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode() {
    if (code.length !== 6) return Alert.alert("Error", "Enter 6 digit code");
    setLoading(true);
    try {
      await api.post("/api/auth/otp/confirm", { type, code });
      Alert.alert("Success", `${type} Verified Successfully!`, [{ text: "OK", onPress: onBack }]);
    } catch (err: any) {
      Alert.alert("Verification Failed", err?.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Header title={t("verifyAccount")} subtitle={t("secureAccount")} onBack={onBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: S.lg }}>
          
          <View style={{ flexDirection: "row", gap: 10, marginBottom: 20 }}>
            <Pressable onPress={() => { setType("EMAIL"); setCode(""); setDemoCode(null); }} style={{ flex: 1, padding: 12, backgroundColor: type === "EMAIL" ? "#2563EB" : "#F3F4F6", borderRadius: 8, alignItems: "center" }}>
              <Text style={{ color: type === "EMAIL" ? "white" : "black", fontWeight: "600" }}>Email</Text>
            </Pressable>
            <Pressable onPress={() => { setType("PHONE"); setCode(""); setDemoCode(null); }} style={{ flex: 1, padding: 12, backgroundColor: type === "PHONE" ? "#2563EB" : "#F3F4F6", borderRadius: 8, alignItems: "center" }}>
              <Text style={{ color: type === "PHONE" ? "white" : "black", fontWeight: "600" }}>Phone</Text>
            </Pressable>
          </View>

          <Button title={type === "EMAIL" ? t("sendEmailCode") : t("sendPhoneCode")} onPress={sendCode} loading={loading} />

          {/* THE MAGIC FALLBACK BOX */}
          {demoCode && (
            <View style={{ padding: 16, backgroundColor: "#FEF3C7", borderRadius: 8, marginTop: 20, alignItems: "center", borderWidth: 1, borderColor: "#F59E0B" }}>
              <Text style={{ color: "#92400E", fontWeight: "bold" }}>PROVIDER FAILED (Demo Fallback)</Text>
              <Text style={{ fontSize: 32, fontWeight: "bold", color: "#92400E", marginTop: 8, letterSpacing: 4 }}>{demoCode}</Text>
            </View>
          )}

          <View style={{ marginTop: 20 }}>
            <Input label={t("enterCode")} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
            <Button title={t("verifyCode")} onPress={verifyCode} loading={loading} style={{ marginTop: 12 }} />
          </View>
          
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
