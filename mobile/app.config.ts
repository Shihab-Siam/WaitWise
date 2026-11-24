import { ExpoConfig, ConfigContext } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "WaitWise",
  slug: "waitwise",
  scheme: "waitwise",
  android: {
    ...config.android,
    config: {
      googleMaps: {
        apiKey: "AIzaSyDsEnP1Ogmi2koZec81SqmEY35iiukztPo",
      },
    },
  },
  ios: {
    ...config.ios,
    usesAppleSignIn: true, // <-- ADD THIS
  },
  plugins: [
    "expo-secure-store",
    "@react-native-community/datetimepicker",
    "expo-sharing",
    "expo-file-system",
    "expo-web-browser",
    "expo-apple-authentication",   
    [
      "expo-location",
      {
        locationWhenInUsePermission: "WaitWise uses your location to show travel time to clinics.",
      },
    ],
  ],
});
