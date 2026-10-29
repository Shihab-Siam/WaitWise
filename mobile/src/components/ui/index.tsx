import React, { useState } from "react";
import {
  View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet,
  ViewStyle, TextInputProps, Platform,
} from "react-native";
import { SafeAreaView, Edge } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../ThemeProvider";
import { S, R } from "../../theme";
import { LogoMark, LogoWordmark } from "./Logo";

export type IconName = keyof typeof Ionicons.glyphMap;

// ─── Layout ────────────────────────────────────────────────
export function Screen({ children, edges = ["top"], bg }: { children: React.ReactNode; edges?: Edge[]; bg?: string }) {
  const { C } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg ?? C.bg }} edges={edges}>
      {children}
    </SafeAreaView>
  );
}

export function BackButton({ onPress }: { onPress: () => void }) {
  const { C } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      android_ripple={{ color: C.primaryTintStrong, borderless: true, radius: 20 }}
      style={({ pressed }) => [{
        width: 40, height: 40, borderRadius: 20, marginLeft: -8,
        alignItems: "center", justifyContent: "center",
        backgroundColor: pressed ? C.primaryTint : "transparent",
      }]}
    >
      <Ionicons name="chevron-back" size={24} color={C.ink} />
    </Pressable>
  );
}

export function ThemeToggle() {
  const { mode, toggle, C } = useTheme();
  return (
    <Pressable
      onPress={toggle}
      hitSlop={8}
      android_ripple={{ color: C.primaryTintStrong, borderless: true, radius: 18 }}
      style={({ pressed }) => [{
        width: 36, height: 36, borderRadius: 18,
        alignItems: "center", justifyContent: "center",
        backgroundColor: pressed ? C.primaryTint : "transparent",
      }]}
    >
      <Ionicons name={mode === "dark" ? "sunny-outline" : "moon-outline"} size={20} color={C.ink2} />
    </Pressable>
  );
}

export function Header({
  brand, title, subtitle, onBack, right, compact,
}: {
  brand?: boolean; title: string; subtitle?: string;
  onBack?: () => void; right?: React.ReactNode; compact?: boolean;
}) {
  const { C, T } = useTheme();
  return (
    <View style={{
      paddingHorizontal: S.lg, paddingTop: S.sm,
      paddingBottom: compact ? S.md : S.lg,
      backgroundColor: C.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.border,
    }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: 40 }}>
        {onBack && <BackButton onPress={onBack} />}
        
        {/* Compact Layout */}
        {compact && (
          <View style={{ flexDirection: "row", alignItems: "center", flex: 1, marginLeft: onBack ? 4 : 0, gap: 8 }}>
            <LogoMark size={32} /> {/* This will be 32x32 */}
            <View style={{ flex: 1 }}>
              <Text style={T.h3} numberOfLines={1}>{title}</Text>
              {subtitle && <Text style={[T.caption, { fontSize: 12 }]} numberOfLines={1}>{subtitle}</Text>}
            </View>
          </View>
        )}
        
        <View style={{ flex: 1 }} />
        {right}
      </View>
      
      {/* Large Layout with LogoWordmark */}
      {!compact && (
        <View style={{ marginTop: S.xs }}>
          {brand ? (
            <LogoWordmark width={160} /> // Pass width instead of size
          ) : null}
          <Text style={[T.h1, brand ? { marginTop: S.md } : null]}>{title}</Text>
          {subtitle && <Text style={[T.caption, { marginTop: 2 }]}>{subtitle}</Text>}
        </View>
      )}
    </View>
  );
}

// ─── Button (blue ripple / pale-tint press) ────────────────
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export function Button({
  title, onPress, variant = "primary", loading, disabled, icon, style,
}: {
  title: string; onPress: () => void; variant?: ButtonVariant;
  loading?: boolean; disabled?: boolean; icon?: IconName; style?: ViewStyle;
}) {
  const { C } = useTheme();
  const isDisabled = disabled || loading;
  const v = {
    primary:   { bg: C.primary,        bgPressed: C.primaryPressed, fg: C.onPrimary, border: "transparent",  borderWidth: 0, ripple: "rgba(255,255,255,0.18)" },
    secondary: { bg: C.surface,        bgPressed: C.primaryTint,    fg: C.ink,       border: C.border,       borderWidth: 1, ripple: C.primaryTintStrong },
    ghost:     { bg: "transparent",    bgPressed: C.primaryTint,    fg: C.primaryText, border: "transparent", borderWidth: 0, ripple: C.primaryTintStrong },
    danger:    { bg: C.danger,         bgPressed: C.danger,         fg: C.white,     border: "transparent",  borderWidth: 0, ripple: "rgba(255,255,255,0.18)" },
  }[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      android_ripple={{ color: v.ripple }}
      style={({ pressed }) => [{
        backgroundColor: pressed && !isDisabled ? v.bgPressed : v.bg,
        opacity: isDisabled ? 0.45 : 1,
        borderWidth: v.borderWidth,
        borderColor: v.border,
        height: 52, borderRadius: R.md,
        alignItems: "center", justifyContent: "center",
        flexDirection: "row", gap: 8,
        overflow: "hidden",
      }, style]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : (
        <>
          {icon && <Ionicons name={icon} size={18} color={v.fg} />}
          <Text style={{ color: v.fg, fontWeight: "600", fontSize: 15 }}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

// ─── Card (optional press + selected pale-blue) ────────────
export function Card({
  children, style, padded = true, onPress, selected,
}: {
  children: React.ReactNode; style?: ViewStyle | ViewStyle[];
  padded?: boolean; onPress?: () => void; selected?: boolean;
}) {
  const { C } = useTheme();
  const base: ViewStyle = {
    backgroundColor: selected ? C.primaryTint : C.surface,
    borderRadius: R.lg,
    borderWidth: selected ? 1.5 : 1,
    borderColor: selected ? C.primary : C.border,
    padding: padded ? S.lg : 0,
    overflow: "hidden",
  };
  if (!onPress) return <View style={[base, style as any]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: C.primaryTintStrong }}
      style={({ pressed }) => [base, style as any, pressed && { opacity: 0.94 }]}
    >
      {children}
    </Pressable>
  );
}

// ─── Avatar (initials on blue tint) ────────────────────────
export function Avatar({ name, size = 44, tone = "primary" }: {
  name: string; size?: number; tone?: "primary" | "night";
}) {
  const { C } = useTheme();
  const initials = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
  const bg = tone === "night" ? C.nightTint : C.primaryTint;
  const fg = tone === "night" ? C.night : C.primaryText;
  return (
    <View style={{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: bg, alignItems: "center", justifyContent: "center",
    }}>
      <Text style={{ color: fg, fontWeight: "700", fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
}

// ─── Badge ─────────────────────────────────────────────────
export function Badge({
  label, variant = "neutral", dot,
}: {
  label: string;
  variant?: "neutral" | "primary" | "success" | "warning" | "danger" | "night";
  dot?: boolean;
}) {
  const { C } = useTheme();
  const v = {
    neutral: { bg: C.surfaceMuted, fg: C.ink2, dc: C.ink3 },
    primary: { bg: C.primaryTint, fg: C.primaryText, dc: C.primary },
    success: { bg: C.successTint, fg: C.success, dc: C.success },
    warning: { bg: C.warningTint, fg: C.warning, dc: C.warning },
    danger:  { bg: C.dangerTint,  fg: C.danger,  dc: C.danger  },
    night:   { bg: C.nightTint,   fg: C.night,   dc: C.night   },
  }[variant];
  return (
    <View style={{
      backgroundColor: v.bg, paddingHorizontal: 10, paddingVertical: 4,
      borderRadius: R.full, flexDirection: "row", alignItems: "center",
      gap: 6, alignSelf: "flex-start",
    }}>
      {dot && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: v.dc }} />}
      <Text style={{ color: v.fg, fontWeight: "600", fontSize: 11, letterSpacing: 0.2 }}>{label}</Text>
    </View>
  );
}

export function Section({ title, action }: { title: string; action?: React.ReactNode }) {
  const { T } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: S.md }}>
      <Text style={T.micro}>{title}</Text>
      {action}
    </View>
  );
}

// ─── Input (pale-blue focus ring) ──────────────────────────
// Inside src/components/ui/index.tsx

export function Input({ label, error, style, secureTextEntry, ...props }: TextInputProps & { label?: string; error?: string; style?: any }) {
  const { C, T } = useTheme();
  const [focused, setFocused] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);

  // If secureTextEntry is passed, we handle the toggle
  const isPassword = secureTextEntry === true;
  const actualSecureTextEntry = isPassword ? !isPasswordVisible : false;

  return (
    <View style={{ marginBottom: S.md }}>
      {label && <Text style={[T.captionStrong, { color: C.ink, marginBottom: 6 }]}>{label}</Text>}
      
      <View style={{ position: 'relative', justifyContent: 'center' }}>
        <TextInput
          {...props}
          secureTextEntry={actualSecureTextEntry}
          onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
          placeholderTextColor={C.ink3}
          style={[{
            borderWidth: 1,
            borderColor: error ? C.danger : focused ? C.primary : C.border,
            backgroundColor: focused ? C.primaryTint : C.surface,
            borderRadius: R.md,
            paddingHorizontal: S.lg,
            paddingVertical: Platform.OS === "ios" ? 14 : 12,
            paddingRight: isPassword ? 48 : S.lg, // Make room for the icon
            fontSize: 15, color: C.ink,
          }, style]}
        />
        
        {isPassword && (
          <Pressable
            onPress={() => setIsPasswordVisible(!isPasswordVisible)}
            hitSlop={8}
            style={{ position: 'absolute', right: 12, padding: 4 }}
          >
            <Ionicons 
              name={isPasswordVisible ? "eye-off-outline" : "eye-outline"} 
              size={20} 
              color={C.ink3} 
            />
          </Pressable>
        )}
      </View>

      {error && <Text style={[T.caption, { color: C.danger, marginTop: 4 }]}>{error}</Text>}
    </View>
  );
}

// ─── Empty state / loading ─────────────────────────────────
export function EmptyState({ icon, title, description }: { icon: IconName; title: string; description?: string }) {
  const { C, T } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: S.xxxl, paddingHorizontal: S.xl }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.primaryTint, alignItems: "center", justifyContent: "center", marginBottom: S.lg }}>
        <Ionicons name={icon} size={28} color={C.primaryText} />
      </View>
      <Text style={[T.h3, { textAlign: "center", marginBottom: 4 }]}>{title}</Text>
      {description && <Text style={[T.caption, { textAlign: "center" }]}>{description}</Text>}
    </View>
  );
}

export function LoadingScreen() {
  const { C } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg }}>
      <ActivityIndicator color={C.primary} />
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: "row", alignItems: "center" }, style]}>{children}</View>;
}

// ─── Pagination ─────────────────────────────────
export function Pagination({ 
  currentPage, 
  totalPages, 
  onPageChange 
}: { 
  currentPage: number; 
  totalPages: number; 
  onPageChange: (page: number) => void; 
}) {
  const { C, T } = useTheme();
  
  if (totalPages <= 1) return null;

  return (
    <View style={{ 
      flexDirection: "row", 
      alignItems: "center", 
      justifyContent: "space-between", 
      marginTop: S.md, 
      paddingVertical: S.sm 
    }}>
      <Pressable
        onPress={() => onPageChange(currentPage - 1)}
        disabled={currentPage <= 1}
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingVertical: 8,
          paddingHorizontal: 16,
          borderRadius: R.md,
          backgroundColor: currentPage <= 1 ? "transparent" : C.surface,
          borderWidth: 1,
          borderColor: currentPage <= 1 ? "transparent" : C.border,
          opacity: currentPage <= 1 ? 0.3 : 1,
        }}
      >
        <Ionicons name="chevron-back" size={16} color={C.ink} />
        <Text style={[T.captionStrong, { marginLeft: 4 }]}>Prev</Text>
      </Pressable>

      <Text style={T.caption}>
        Page <Text style={{ color: C.ink, fontWeight: "700" }}>{currentPage}</Text> of {totalPages}
      </Text>

      <Pressable
        onPress={() => onPageChange(currentPage + 1)}
        disabled={currentPage >= totalPages}
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingVertical: 8,
          paddingHorizontal: 16,
          borderRadius: R.md,
          backgroundColor: currentPage >= totalPages ? "transparent" : C.surface,
          borderWidth: 1,
          borderColor: currentPage >= totalPages ? "transparent" : C.border,
          opacity: currentPage >= totalPages ? 0.3 : 1,
        }}
      >
        <Text style={[T.captionStrong, { marginRight: 4 }]}>Next</Text>
        <Ionicons name="chevron-forward" size={16} color={C.ink} />
      </Pressable>
    </View>
  );
}
