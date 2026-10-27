
import React from "react";
import { View, Text } from "react-native";
import Svg, {
  Rect,
  Path,
  Circle,
  Defs,
  LinearGradient,
  Stop,
} from "react-native-svg";
import { useTheme } from "../../ThemeProvider";

type LogoMarkProps = {
  size?: number;
  appIcon?: boolean;
};

export function LogoMark({
  size = 48,
  appIcon = false,
}: LogoMarkProps) {
  const { C } = useTheme();

  // Keep the clock legible on both theme backgrounds.
  const clockColor = appIcon ? "#FFFFFF" : C.ink;

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
    >
      <Defs>
        {/* Signature cyan-to-electric-blue gradient */}
        <LinearGradient
          id="wwLogoGradient"
          x1="12"
          y1="25"
          x2="91"
          y2="72"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#48F5E2" />
          <Stop offset="0.32" stopColor="#13D9F4" />
          <Stop offset="0.68" stopColor="#079CFF" />
          <Stop offset="1" stopColor="#0755F5" />
        </LinearGradient>

        {/* Blue launcher background */}
        <LinearGradient
          id="wwIconBackground"
          x1="10"
          y1="5"
          x2="90"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor="#0869F9" />
          <Stop offset="1" stopColor="#071CCB" />
        </LinearGradient>
      </Defs>

      {/* Optional rounded-square launcher background */}
      {appIcon && (
        <Rect
          x="0"
          y="0"
          width="100"
          height="100"
          rx="23"
          fill="url(#wwIconBackground)"
        />
      )}

      {/*
        THE W
        Curved strokes create a continuous ribbon-like W.
        The valleys are rounded, not sharp zigzags.
      */}
      <Path
        d="
          M 12 34
          C 18 33, 21 36, 24 42
          L 31 61
          C 33 67, 37 68, 40 62
          L 46 48
          C 48 43, 51 39, 54 43
          C 56 45, 57 48, 59 52
          L 65 62
          C 68 68, 72 67, 75 61
          L 85 34
        "
        stroke="url(#wwLogoGradient)"
        strokeWidth="11.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/*
        ARROWHEAD
        A filled, diagonal arrow rather than a stroked corner.
        It overlaps the final W stroke to form one visual mark.
      */}
      <Path
        d="
          M 76 27
          L 87.5 20.5
          Q 90.5 18.8, 90.8 22.2
          L 91.8 36.5
          Q 92 39.5, 89.4 37.8
          L 84.3 34.1
          L 78.5 41
          L 72.5 35.8
          L 79 29.5
          Z
        "
        fill="url(#wwLogoGradient)"
      />

      {/*
        THE CLOCK
        Circular outline with a transparent center, so the
        current screen background shows through.
      */}
      <Circle
        cx="50"
        cy="30"
        r="13"
        stroke="url(#wwLogoGradient)"
        strokeWidth="3.2"
      />

      {/* Clock hands */}
      <Path
        d="M 50 23 L 50 30 L 56 34"
        stroke={clockColor}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <Circle
        cx="50"
        cy="30"
        r="1.7"
        fill={clockColor}
      />

      {/*
        PROGRESS DOTS
        Follow the upper-right clock arc.
      */}
      <Circle cx="51.5" cy="13.8" r="1.8" fill="#36EDE9" />
      <Circle cx="59.1" cy="15.8" r="1.7" fill="#18D6F4" />
      <Circle cx="65.4" cy="20.8" r="1.6" fill="#0BAEFF" />
    </Svg>
  );
}

/**
 * Horizontal logo for headers, onboarding and splash screens.
 * Uses your existing theme for text contrast.
 */
export function LogoWordmark({ size = 32 }: { size?: number }) {
  const { C } = useTheme();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: size * 0.28,
      }}
    >
      <LogoMark size={size * 1.45} />

      <View
        style={{
          flexDirection: "row",
          alignItems: "baseline",
        }}
      >
        <Text
          style={{
            color: C.ink,
            fontSize: size,
            fontWeight: "800",
            letterSpacing: -0.9,
          }}
        >
          Wait
        </Text>

        <Text
          style={{
            color: "#079CFF",
            fontSize: size,
            fontWeight: "800",
            letterSpacing: -0.9,
          }}
        >
          Wise
        </Text>
      </View>
    </View>
  );
}
