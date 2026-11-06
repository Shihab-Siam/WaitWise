import { View, Text, ScrollView, Pressable, Alert, TextInput, Switch } from "react-native";
import { useState, useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Card, Button } from "../components/ui";
import { BottomTabBar } from "../components/ui/BottomTabBar";
import { useTheme } from "../ThemeProvider";
import { useLanguage } from "../LanguageProvider";
import { S, R } from "../theme";
import { api } from "../api/client";

export default function MoreScreen({ navigation, onLogout }: { navigation: any, onLogout: () => void }) {
  const { C, T } = useTheme();
  const { lang, setLang, t } = useLanguage(); // Hook for translation
  
  const [records, setRecords] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  
  // BMI State
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [bmi, setBmi] = useState<string | null>(null);

  function calculateBMI() {
    const w = parseFloat(weight);
    const h = parseFloat(height) / 100;
    if (w > 0 && h > 0) {
      const bmiValue = (w / (h * h)).toFixed(1);
      setBmi(bmiValue);
    } else {
      Alert.alert("Invalid input", "Please enter a valid weight and height.");
    }
  }

  return (
    <Screen>
      <Header brand={true} title={t("more")} subtitle={t("settings")} />
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 100 }}>
        
        {/* LANGUAGE TOGGLE */}
        <Card style={{ marginBottom: S.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View>
            <Text style={[T.h3]}>{t("language")}</Text>
            <Text style={[T.caption]}>{lang === "en" ? "English" : "বাংলা"}</Text>
          </View>
          <Switch 
            value={lang === "bn"} 
            onValueChange={(val) => setLang(val ? "bn" : "en")} 
          />
        </Card>

        {/* HISTORY & RECORDS */}
        <Text style={[T.micro, { marginBottom: S.sm }]}>{t("prescriptionHistory")}</Text>
        <Card style={{ marginBottom: S.lg }}>
          <Pressable onPress={() => Alert.alert(t("prescriptionHistory"), "Coming soon!")} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border }}>
            <Text style={T.body}>{t("prescriptionHistory")}</Text>
            <Ionicons name="chevron-forward" size={20} color={C.ink3} />
          </Pressable>
          <Pressable onPress={() => Alert.alert(t("pastConsultations"), "Coming soon!")} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 12 }}>
            <Text style={T.body}>{t("pastConsultations")}</Text>
            <Ionicons name="chevron-forward" size={20} color={C.ink3} />
          </Pressable>
        </Card>

        {/* HEALTH TOOLS (BMI CALCULATOR) */}
        <Text style={[T.micro, { marginBottom: S.sm }]}>Health Tools</Text>
        <Card style={{ marginBottom: S.lg }}>
          <Text style={[T.h3, { marginBottom: S.sm }]}>{t("bmiCalculator")}</Text>
          <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.md }}>
            <View style={{ flex: 1 }}>
              <Text style={T.caption}>{t("weight")}</Text>
              <TextInput value={weight} onChangeText={setWeight} keyboardType="numeric" style={{ backgroundColor: C.surfaceMuted, padding: 12, borderRadius: R.md, marginTop: 4, color: C.ink }} placeholder="e.g. 70" placeholderTextColor={C.ink3} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={T.caption}>{t("height")}</Text>
              <TextInput value={height} onChangeText={setHeight} keyboardType="numeric" style={{ backgroundColor: C.surfaceMuted, padding: 12, borderRadius: R.md, marginTop: 4, color: C.ink }} placeholder="e.g. 170" placeholderTextColor={C.ink3} />
            </View>
          </View>
          <Button title={t("calculate")} onPress={calculateBMI} variant="secondary" />
          {bmi && (
            <View style={{ marginTop: S.md, alignItems: "center" }}>
              <Text style={[T.display, { fontSize: 32, color: C.primaryText }]}>{bmi}</Text>
              <Text style={T.caption}>
                {parseFloat(bmi) < 18.5 ? "Underweight" : parseFloat(bmi) < 25 ? "Normal weight" : parseFloat(bmi) < 30 ? "Overweight" : "Obese"}
              </Text>
            </View>
          )}
        </Card>

        {/* LEGAL & SUPPORT */}
        <Text style={[T.micro, { marginBottom: S.sm }]}>{t("legalSupport")}</Text>
        <Card style={{ marginBottom: S.lg }}>
          <Pressable onPress={() => Alert.alert(t("about"), "WaitWise v1.0.0 - Know when you'll actually be served.")} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border }}>
            <Text style={T.body}>{t("about")}</Text>
          </Pressable>
          <Pressable onPress={() => Alert.alert(t("terms"), "Terms & Privacy Policy")} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border }}>
            <Text style={T.body}>{t("terms")}</Text>
          </Pressable>
          <Pressable onPress={() => Alert.alert(t("privacy"), "We do not sell your data.")} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border }}>
            <Text style={T.body}>{t("privacy")}</Text>
          </Pressable>
          <Pressable onPress={() => Alert.alert(t("contact"), "support@waitwise.com")} style={{ paddingVertical: 12 }}>
            <Text style={T.body}>{t("contact")}</Text>
          </Pressable>
        </Card>

        <Button title={t("signOut")} variant="danger" onPress={onLogout} />
        <Text style={[T.caption, { textAlign: "center", marginTop: S.lg, color: C.ink3 }]}>App Version 1.0.0</Text>
      </ScrollView>
      <BottomTabBar currentTab="More" navigation={navigation} />
    </Screen>
  );
}
