import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../ThemeProvider";
import { useLanguage } from "../../LanguageProvider"; // <-- Import the hook
import { S } from "../../theme";

export function BottomTabBar({ currentTab, navigation }: { currentTab: "Home" | "Clips" | "Profile" | "More", navigation: any }) {
  const { C } = useTheme();
  const { t } = useLanguage(); // <-- Initialize the hook
  const insets = useSafeAreaInsets();

  const Tab = ({ icon, label, tabName }: { icon: any, label: string, tabName: any }) => {
    const active = currentTab === tabName;
    return (
      <Pressable onPress={() => navigation.navigate(tabName)} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 4 }}>
        <Ionicons name={icon} size={24} color={active ? C.primary : C.ink3} />
        <Text style={{ fontSize: 11, fontWeight: active ? "700" : "500", color: active ? C.primary : C.ink3 }}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={{
      position: "absolute", bottom: 0, left: 0, right: 0,
      backgroundColor: C.surface, flexDirection: "row",
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border,
      paddingBottom: insets.bottom, height: 60 + insets.bottom,
      alignItems: "center",
    }}>
      <Tab icon="home" label={t("home")} tabName="Home" />
      <Tab icon="play-circle" label={t("clips")} tabName="Clips" />

      {/* CENTER SCAN BUTTON */}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Pressable onPress={() => navigation.navigate("AiAssistant", { appointmentId: 0, openCamera: true })} style={{
          width: 56, height: 56, borderRadius: 28, backgroundColor: C.primary,
          alignItems: "center", justifyContent: "center", marginBottom: 20,
          shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 5,
        }}>
          <Ionicons name="scan" size={28} color="white" />
        </Pressable>
      </View>

      <Tab icon="person" label={t("profile")} tabName="Profile" />
      <Tab icon="ellipsis-horizontal" label={t("more")} tabName="More" />
    </View>
  );
}
