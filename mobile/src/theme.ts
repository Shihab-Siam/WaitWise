export type ThemeMode = "light" | "dark";

export function palette(mode: ThemeMode) {
  const dark = mode === "dark";
  return {
    mode,
    // ─── Brand (blue) ───
    primary:       dark ? "#3B82F6" : "#0055FF",   
    primaryText:   dark ? "#60A5FA" : "#0055FF",   
    primaryPressed:dark ? "#2563EB" : "#0044CC",   
    primaryTint:   dark ? "rgba(59,130,246,0.16)" : "rgba(0,85,255,0.06)",
    primaryTintStrong: dark ? "rgba(59,130,246,0.26)" : "rgba(0,85,255,0.12)",
    primaryBorder: dark ? "rgba(96,165,250,0.42)" : "#B3D4FF",
    onPrimary:     "#FFFFFF",

    // ─── Surfaces ───
    bg:            dark ? "#0B1220" : "#F7F9FC",
    surface:       dark ? "#111827" : "#FFFFFF",
    surfaceMuted:  dark ? "#1E293B" : "#EEF2F7",
    border:        dark ? "#1F2937" : "#E4E9F0",
    borderStrong:  dark ? "#334155" : "#CBD5E1",

    // ─── Text ───
    ink:  dark ? "#F1F5F9" : "#0F172A",
    ink2: dark ? "#CBD5E1" : "#475569",
    ink3: dark ? "#94A3B8" : "#8896AB",
    ink4: dark ? "#64748B" : "#CBD5E1",

    // ─── Semantic ───
    success: dark ? "#34D399" : "#059669",
    successTint: dark ? "rgba(52,211,153,0.16)" : "#ECFDF5",
    warning: dark ? "#FBBF24" : "#D97706",
    warningTint: dark ? "rgba(251,191,36,0.16)" : "#FFFBEB",
    danger:  dark ? "#F87171" : "#DC2626",
    dangerTint:  dark ? "rgba(248,113,113,0.16)" : "#FEF2F2",
    night:   dark ? "#A78BFA" : "#7C3AED",
    nightTint: dark ? "rgba(167,139,250,0.16)" : "#F5F3FF",

    // ─── Utility ───
    overlay: dark ? "rgba(0,0,0,0.65)" : "rgba(15,23,42,0.45)",
    white: "#FFFFFF",
    shadow: dark ? "rgba(0,0,0,0.45)" : "rgba(15,23,42,0.06)",
  };
}

export type Palette = ReturnType<typeof palette>;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, xxxxl: 40 };
export const R = { sm: 8, md: 12, lg: 16, xl: 20, full: 999 };

export function typeScale(C: Palette) {
  return {
    display: { fontSize: 32, lineHeight: 38, fontWeight: "700" as const, letterSpacing: -0.6, color: C.ink },
    h1:      { fontSize: 22, lineHeight: 28, fontWeight: "700" as const, letterSpacing: -0.3, color: C.ink },
    h2:      { fontSize: 18, lineHeight: 24, fontWeight: "700" as const, letterSpacing: -0.2, color: C.ink },
    h3:      { fontSize: 16, lineHeight: 22, fontWeight: "600" as const, color: C.ink },
    body:    { fontSize: 15, lineHeight: 22, fontWeight: "400" as const, color: C.ink },
    bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: "600" as const, color: C.ink },
    caption: { fontSize: 13, lineHeight: 18, fontWeight: "400" as const, color: C.ink2 },
    captionStrong: { fontSize: 13, lineHeight: 18, fontWeight: "600" as const, color: C.ink2 },
    micro:   { fontSize: 11, lineHeight: 14, fontWeight: "600" as const, letterSpacing: 0.6,
               textTransform: "uppercase" as const, color: C.ink3 },
  };
}
export type TypeScale = ReturnType<typeof typeScale>;
