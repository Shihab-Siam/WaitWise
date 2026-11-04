import { useState } from "react";
import { View, Text, Alert, KeyboardAvoidingView, Platform, ScrollView, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen, Header, Button, Input } from "../components/ui"; // <-- Make sure 'Button' is here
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
      
      if (data.sent) {
        Alert.alert("Success", `Code sent via ${type}. Check your ${type === "EMAIL" ? "inbox" : "messages"}.`);
      } else {
        // FAIL-SAFE TRIGGERED
        setDemoCode(data.devOtp);
        Alert.alert("Demo Mode", `${type} failed to send (provider limit). Use the code shown on screen.`);
      }
    } catch (err: any) {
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
      <Header title="Verify Account" subtitle="Secure your WaitWise account" onBack={onBack} />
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

          <Button title={`Send ${type} Code`} onPress={sendCode} loading={loading} />

          {demoCode && (
            <View style={{ padding: 16, backgroundColor: "#FEF3C7", borderRadius: 8, marginTop: 20, alignItems: "center" }}>
              <Text style={{ color: "#92400E", fontWeight: "bold" }}>PROVIDER FAILED (Demo Fallback)</Text>
              <Text style={{ fontSize: 24, fontWeight: "bold", color: "#92400E", marginTop: 8 }}>{demoCode}</Text>
            </View>
          )}

          <View style={{ marginTop: 20 }}>
            <Input label="Enter 6-digit Code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
            <Button title="Verify Code" onPress={verifyCode} loading={loading} style={{ marginTop: 12 }} />
          </View>
          
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
