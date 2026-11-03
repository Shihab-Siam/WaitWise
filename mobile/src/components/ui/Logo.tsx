import React from "react";
import { Image } from "react-native";
import { useTheme } from "../../ThemeProvider";

const DARK_LOGO = require("../../../assets/logos/waitwise-dark.png");
const LIGHT_LOGO = require("../../../assets/logos/waitwise-light.png");

type LogoProps = {
  width?: number;
};

export function LogoWordmark({ width = 260 }: LogoProps) {
  const { mode } = useTheme(); // Use the exact mode from ThemeProvider
  const isDark = mode === "dark";

  return (
    <Image
      source={isDark ? DARK_LOGO : LIGHT_LOGO}
      style={{
        width,
        height: width, // Since the PNG is 1:1 square
      }}
      resizeMode="contain"
      accessibilityLabel="WaitWise logo"
    />
  );
}

// Displays the complete logo
export function LogoMark({ size = 48 }: { size?: number }) {
  // If you have a version of the logo that is ONLY the icon (no text),
  // you would swap it here. For now, it scales the full logo.
  return <LogoWordmark width={size} />;
}
