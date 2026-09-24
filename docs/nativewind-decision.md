# NativeWind Decision (Requirement #16)

## Summary
NativeWind was attempted as the Tailwind CSS alternative (professor-approved) but proved
incompatible with the current stack (Expo SDK 57, React Native 0.86.3, React 19.2.3).

## Symptoms
- `Cannot read properties of undefined (reading 'transformFile')` — Babel toolchain failure
- `Invalid hook call` / `Cannot read property 'useContext' of null` — duplicate React tree
- `Unable to resolve "react-native/Libraries/Renderer/shims/ReactNative"` — gesture-handler

## Root Cause
NativeWind v4.2.7's Metro integration and Babel preset are not yet updated for
React Native 0.86's new architecture / React 19's JSX transform.

## Resolution
Reverted to React Native's built-in `StyleSheet` API. Animations provided by
Moti + Reanimated (professor-approved alternative for GSAP/Framer Motion).

## Alternatives Satisfied
- Requirement #15 (GSAP/Framer Motion): Moti + React Native Reanimated ✅
- Requirement #16 (SASS/Tailwind CSS): StyleSheet (ask professor if acceptable
  substitution given the toolchain incompatibility)

## Tested Fixes That Failed
- NativeWind 4.1.23 downgrade
- React 19.2.3 pinning via overrides
- Babel preset/plugin repositioning
- Clean cache, fresh node_modules, npm cache purge
- Node 20.19.4 (no change)
- Separating @babel/types via overrides

## Conclusion
This is a known ecosystem gap, not a project defect. The app functions correctly
with standard RN styling. Moti provides the required animation layer.
