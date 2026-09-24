/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./App.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: "#2563EB",
        primaryLight: "#DBEAFE",
        success: "#16A34A",
        warning: "#F59E0B",
        danger: "#DC2626",
        muted: "#6B7280",
        surface: "#F9FAFB",
        card: "#FFFFFF",
        border: "#E5E7EB",
      },
    },
  },
  plugins: [],
};
