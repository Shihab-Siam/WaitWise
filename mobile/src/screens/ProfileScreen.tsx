import { useState } from "react";
import { View, Text, ScrollView, Image, Alert, Pressable, Platform, TextInput } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Header, Input, Button, Card } from "../components/ui";
import { BottomTabBar } from "../components/ui/BottomTabBar";
import { useTheme } from "../ThemeProvider";
import { S, R } from "../theme";
import { getUser } from "../store/auth";
import { useLanguage } from "../LanguageProvider"; // <-- ADDED IMPORT

export default function ProfileScreen({ navigation }: { navigation: any }) {
  const { t } = useLanguage(); // <-- ADDED HOOK
  const { C, T } = useTheme();
  const user = getUser() as any;

  // Form State
  const [name, setName] = useState(user?.name ?? "");
  const [gender, setGender] = useState(user?.gender ?? "Male");
  const [dob, setDob] = useState(user?.dob ? new Date(user.dob) : new Date(2000, 0, 1));
  const [showPicker, setShowPicker] = useState(false);
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [bloodGroup, setBloodGroup] = useState(user?.bloodGroup ?? "");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [profilePic, setProfilePic] = useState<string | null>(user?.profilePicUrl ?? null);

  async function pickImage() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled) {
      setProfilePic(result.assets[0].uri);
    }
  }

  function saveChanges() {
    Alert.alert(t("success"), t("saveChanges"));
  }

  // We use the translation keys here for the gender buttons
  const genders = [
    { label: t("male"), value: "Male" },
    { label: t("female"), value: "Female" },
    { label: t("other"), value: "Other" },
  ];

  const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

  return (
    <Screen>
      <Header title={t("myProfile")} subtitle={t("manageInfo")} />
      
      <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 100 }} keyboardShouldPersistTaps="handled">
        
        {/* PROFILE PICTURE */}
        <View style={{ alignItems: "center", marginBottom: S.xl }}>
          <Pressable onPress={pickImage} style={{ position: "relative" }}>
            <View style={{ width: 110, height: 110, borderRadius: 55, backgroundColor: C.primaryTint, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 2, borderColor: C.primary }}>
              {profilePic ? (
                <Image source={{ uri: profilePic }} style={{ width: "100%", height: "100%" }} />
              ) : (
                <Text style={{ fontSize: 40, fontWeight: "700", color: C.primaryText }}>{name.charAt(0).toUpperCase()}</Text>
              )}
            </View>
            <View style={{ position: "absolute", bottom: 0, right: 0, backgroundColor: C.primary, width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: C.bg }}>
              <Ionicons name="camera" size={16} color="white" />
            </View>
          </Pressable>
          <Text style={{ color: C.primary, fontWeight: "600", marginTop: S.md }}>{t("changePhoto")}</Text>
        </View>

        {/* FORM CARD */}
        <Card style={{ marginBottom: S.xl }}>
          <Input label={t("fullName")} value={name} onChangeText={setName} placeholder="Karim Ahmed" />

          {/* GENDER */}
          <Text style={[T.captionStrong, { color: C.ink, marginBottom: 8, marginTop: S.sm }]}>{t("gender")}</Text>
          <View style={{ flexDirection: "row", gap: S.md, marginBottom: S.lg }}>
            {genders.map((g) => (
              <Pressable 
                key={g.value} 
                onPress={() => setGender(g.value)} 
                style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 12, borderRadius: R.md, borderWidth: 1, borderColor: gender === g.value ? C.primary : C.border, backgroundColor: gender === g.value ? C.primaryTint : C.surface }}
              >
                <Ionicons name={gender === g.value ? "radio-button-on" : "radio-button-off"} size={18} color={gender === g.value ? C.primaryText : C.ink3} />
                <Text style={{ marginLeft: 6, color: gender === g.value ? C.primaryText : C.ink2, fontWeight: "600" }}>{g.label}</Text>
              </Pressable>
            ))}
          </View>

          {/* DATE OF BIRTH */}
          <Text style={[T.captionStrong, { color: C.ink, marginBottom: 6 }]}>{t("dob")}</Text>
          <Pressable onPress={() => setShowPicker(true)} style={{ backgroundColor: C.surfaceMuted, padding: 14, borderRadius: R.md, flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: S.lg }}>
            <Text style={{ color: C.ink }}>{dob.toLocaleDateString()}</Text>
            <Ionicons name="calendar-outline" size={20} color={C.ink2} />
          </Pressable>
          {showPicker && (
            <DateTimePicker value={dob} mode="date" display={Platform.OS === "ios" ? "spinner" : "default"} onChange={(e, d) => { setShowPicker(false); if (d) setDob(d); }} />
          )}

          <Input label={t("phone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="017XXXXXXXX" />
          <Input label={t("email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" editable={false} style={{ opacity: 0.6 }} />

          {/* VITALS ROW */}
          <View style={{ flexDirection: "row", gap: S.sm, marginBottom: S.lg }}>
            <View style={{ flex: 1 }}>
              <Text style={[T.captionStrong, { color: C.ink, marginBottom: 6 }]}>{t("height")}</Text>
              <TextInput value={height} onChangeText={setHeight} keyboardType="numeric" placeholder="170" placeholderTextColor={C.ink3} style={{ backgroundColor: C.surfaceMuted, padding: 14, borderRadius: R.md, color: C.ink }} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[T.captionStrong, { color: C.ink, marginBottom: 6 }]}>{t("weight")}</Text>
              <TextInput value={weight} onChangeText={setWeight} keyboardType="numeric" placeholder="65" placeholderTextColor={C.ink3} style={{ backgroundColor: C.surfaceMuted, padding: 14, borderRadius: R.md, color: C.ink }} />
            </View>
          </View>

          {/* BLOOD GROUP */}
          <Text style={[T.captionStrong, { color: C.ink, marginBottom: 8 }]}>{t("bloodGroup")}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: S.sm }}>
            {bloodGroups.map((bg) => (
              <Pressable
                key={bg}
                onPress={() => setBloodGroup(bg)}
                style={{
                  width: "22%",
                  paddingVertical: 10,
                  borderRadius: R.full,
                  alignItems: "center",
                  borderWidth: 1,
                  borderColor: bloodGroup === bg ? C.primary : C.border,
                  backgroundColor: bloodGroup === bg ? C.primaryTint : C.surface,
                }}
              >
                <Text style={{ color: bloodGroup === bg ? C.primaryText : C.ink, fontWeight: "600" }}>{bg}</Text>
              </Pressable>
            ))}
          </View>

        </Card>

        <Button title={t("saveChanges")} onPress={saveChanges} />
      </ScrollView>

      <BottomTabBar currentTab="Profile" navigation={navigation} />
    </Screen>
  );
}
