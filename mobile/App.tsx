import "react-native-reanimated";

import { useEffect, useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";

import LoginScreen from "./src/screens/LoginScreen";
import HomeScreen from "./src/screens/HomeScreen";
import CommunityScreen from "./src/screens/CommunityScreen";
import PostDetailScreen from "./src/screens/PostDetailScreen";
import BookAppointmentScreen from "./src/screens/BookAppointmentScreen";
import ClinicDetailsScreen from "./src/screens/ClinicDetailsScreen";
import { getToken } from "./src/store/auth";

const Stack = createNativeStackNavigator();

export default function App() {
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    (async () => {
      const token = await getToken();
      setLoggedIn(!!token);
      setReady(true);
    })();
  }, []);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {loggedIn ? (
            <>
              <Stack.Screen name="Home">
                {({ navigation }) => (
                  <HomeScreen
                    onLogout={() => setLoggedIn(false)}
                    onOpenCommunity={() => navigation.navigate("Community" as never)}
                    onOpenBooking={() => navigation.navigate("BookAppointment" as never)}
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="Community">
                {({ navigation }) => (
                  <CommunityScreen
                    onOpenPost={(id) =>
                      navigation.navigate("PostDetail" as never, { postId: id } as never)
                    }
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="PostDetail">
                {({ navigation, route }) => (
                  <PostDetailScreen
                    postId={(route.params as any).postId}
                    onBack={() => navigation.goBack()}
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="BookAppointment">
                {({ navigation }) => (
                  <BookAppointmentScreen
                    onBack={() => navigation.goBack()}
                    onOpenClinic={(clinicId) =>
                      navigation.navigate("ClinicDetails" as never, { clinicId } as never)
                    }
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="ClinicDetails">
                {({ route }) => (
                  <ClinicDetailsScreen clinicId={(route.params as any).clinicId} />
                )}
              </Stack.Screen>
            </>
          ) : (
            <Stack.Screen name="Login">
              {() => <LoginScreen onLogin={() => setLoggedIn(true)} />}
            </Stack.Screen>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
