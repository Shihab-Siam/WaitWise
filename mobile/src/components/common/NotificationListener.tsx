import * as Notifications from "expo-notifications";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
import { useEffect, useRef, useState } from "react";
import {
  View, Text, Pressable, Animated, Dimensions, Platform,
} from "react-native";
import { io, Socket } from "socket.io-client";
import { getToken } from "../../store/auth";
import { SOCKET_URL } from "../../config";

const { width: SCREEN_W } = Dimensions.get("window");
const BANNER_W = Math.min(340, SCREEN_W - 24);

type Notif = {
  id: number;
  title: string;
  body: string;
  type: string;
  appointmentId: number | null;
};

const STYLE_MAP: Record<string, { bg: string; icon: string; accent: string }> = {
  YOUR_TURN:      { bg: "#16A34A", icon: "🏥", accent: "#BBF7D0" },
  DOCTOR_ARRIVED: { bg: "#7C3AED", icon: "📢", accent: "#E9D5FF" },
  TOKEN_REISSUED: { bg: "#F59E0B", icon: "🔄", accent: "#FDE68A" },
  QUEUE_UPDATED:  { bg: "#2563EB", icon: "🔔", accent: "#BFDBFE" },
  GENERAL:        { bg: "#374151", icon: "🔔", accent: "#E5E7EB" },
};

export default function NotificationListener() {
  const [current, setCurrent] = useState<Notif | null>(null);
  const slideX = useRef(new Animated.Value(BANNER_W + 24)).current;
  const timerRef = useRef<any>(null);
  const socketRef = useRef<Socket | null>(null);

  function show(payload: Notif) {
    setCurrent(payload);
    slideX.setValue(BANNER_W + 24);
    Animated.spring(slideX, {
      toValue: 0,
      useNativeDriver: true,
      friction: 8,
      tension: 70,
    }).start();

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(hide, 6000);
  }

  function hide() {
    if (timerRef.current) clearTimeout(timerRef.current);
    Animated.timing(slideX, {
      toValue: BANNER_W + 24,
      duration: 220,
      useNativeDriver: true,
    }).start(() => setCurrent(null));
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await getToken();
      if (!token || cancelled) return;

      const perm = await Notifications.requestPermissionsAsync();
      if (perm.status !== "granted") {
         console.log("[notif] OS notifications not permitted");
      }

      console.log("[notif] connecting to", SOCKET_URL);
      socketRef.current = io(SOCKET_URL, {
        auth: { token },
        transports: ["websocket"],
      });

      socketRef.current.on("connect", () => console.log("[notif] socket connected"));
      socketRef.current.on("connect_error", (err) =>
        console.log("[notif] connect error:", err.message)
      );
      socketRef.current.on("notification:new", async (payload: Notif) => {
        console.log("[notif] received:", payload);
        show(payload);

        try {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: payload.title,
              body: payload.body,
              sound: true,
            },
            trigger: null,
          });
        } catch (err) {
          console.log("[notif] OS schedule failed:", (err as Error).message);
        }
      });
    })();

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      socketRef.current?.disconnect();
    };
  }, []);

  if (!current) return null;

  const s = STYLE_MAP[current.type] ?? STYLE_MAP.GENERAL;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: Platform.OS === "ios" ? 60 : 40,
        right: 12,
        width: BANNER_W,
        transform: [{ translateX: slideX }],
        zIndex: 99999,
        elevation: 9999,
      }}
    >
      <Pressable
        onPress={hide}
        style={{
          backgroundColor: s.bg,
          borderRadius: 14,
          padding: 14,
          flexDirection: "row",
          alignItems: "flex-start",
          shadowColor: "#000",
          shadowOpacity: 0.35,
          shadowRadius: 18,
          shadowOffset: { width: -6, height: 8 },
        }}
      >
        <Text style={{ fontSize: 22, marginRight: 10 }}>{s.icon}</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ color: "white", fontWeight: "700", fontSize: 14 }}>
            {current.title}
          </Text>
          <Text style={{ color: s.accent, fontSize: 12, marginTop: 4, lineHeight: 16 }}>
            {current.body}
          </Text>
        </View>
        <Pressable onPress={hide} hitSlop={12} style={{ padding: 4 }}>
          <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 16, fontWeight: "700" }}>
            ✕
          </Text>
        </Pressable>
      </Pressable>

      <View
        style={{
          height: 3,
          backgroundColor: s.accent,
          opacity: 0.55,
          borderBottomLeftRadius: 14,
          borderBottomRightRadius: 14,
        }}
      />
    </Animated.View>
  );
}
