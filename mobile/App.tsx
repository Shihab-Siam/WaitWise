import "react-native-reanimated";

import { useEffect, useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider } from "./src/ThemeProvider";
import { LanguageProvider } from "./src/LanguageProvider";

import NotificationListener from "./src/components/common/NotificationListener";
import LoginScreen from "./src/screens/LoginScreen";
import SignupScreen from "./src/screens/SignupScreen";
import RegistrationVerifyScreen from "./src/screens/RegistrationVerifyScreen";
import PatientHomeScreen from "./src/screens/PatientHomeScreen";
import StaffHomeScreen from "./src/screens/StaffHomeScreen";
import ClinicSearchScreen from "./src/screens/ClinicSearchScreen";
import BookingScreen from "./src/screens/BookingScreen";
import AppointmentConfirmScreen from "./src/screens/AppointmentConfirmScreen";
import DoctorQueueScreen from "./src/screens/DoctorQueueScreen";
import CommunityScreen from "./src/screens/CommunityScreen";
import PostDetailScreen from "./src/screens/PostDetailScreen";
import ClinicDetailsScreen from "./src/screens/ClinicDetailsScreen";
import StaffAnnouncementsScreen from "./src/screens/StaffAnnouncementsScreen";
import ClinicMapScreen from "./src/screens/ClinicMapScreen";
import ClinicLocationScreen from "./src/screens/ClinicLocationScreen";
import AiAssistantScreen from "./src/screens/AiAssistantScreen";
import ForgotPasswordScreen from "./src/screens/ForgotPasswordScreen";
import { getToken, getUser, clearToken } from "./src/store/auth";
import VerifyScreen from "./src/screens/VerifyScreen";
import ClipsScreen from "./src/screens/ClipsScreen";
import MoreScreen from "./src/screens/MoreScreen";
import ProfileScreen from "./src/screens/ProfileScreen";
import StaffClipsScreen from "./src/screens/StaffClipsScreen";

const Stack = createNativeStackNavigator();

export default function App() {
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const token = await getToken();
      const user = await getUser();
      if (token && user) {
        if (user.role === "PATIENT" && user.emailVerified !== true) {
          await clearToken();
        } else {
          setRole(user.role);
        }
      }
      setReady(true);
    })();
  }, []);

  async function logout() {
    await clearToken();
    setRole(null);
  }

  if (!ready) return null;

  const isStaff = role === "STAFF" || role === "ADMIN";

  return (
  <LanguageProvider>
   <ThemeProvider>
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!role ? (
            <>
              <Stack.Screen name="Login">
                {({ navigation }) => (
                  <LoginScreen
                    onLogin={(r: string) => setRole(r)}
                    onGoSignup={() => navigation.navigate("Signup" as never)}
                    onForgotPassword={() => navigation.navigate("ForgotPassword" as never)}
                    onVerifyEmail={(email: string) => navigation.navigate("RegistrationVerify" as never, { email, emailSent: true } as never)}
                  />
                )}
              </Stack.Screen>

		<Stack.Screen name="ForgotPassword">
		  {({ navigation }) => (
		    <ForgotPasswordScreen
		      onBack={() => navigation.goBack()}
		      onDone={() => navigation.navigate("Login" as never)}
		    />
		  )}
		</Stack.Screen>

              <Stack.Screen name="Signup">
                {({ navigation }) => (
                  <SignupScreen
                    onBack={() => navigation.goBack()}
                    onPendingVerification={(email: string, emailSent: boolean) =>
                      navigation.navigate("RegistrationVerify" as never, { email, emailSent } as never)
                    }
                    onSignedUp={(r: string) => setRole(r)}
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="RegistrationVerify">
                {({ navigation, route }) => (
                  <RegistrationVerifyScreen
                    email={(route.params as any)?.email || ""}
                    emailSent={(route.params as any)?.emailSent ?? false}
                    onBack={() => navigation.goBack()}
                    onVerified={() => navigation.navigate("Login" as never)}
                  />
                )}
              </Stack.Screen>
            </>
          ) : isStaff ? (
            <>
              <Stack.Screen name="StaffHome">
                {({ navigation }) => (
                  <StaffHomeScreen
                    onLogout={logout}
                    onOpenAnnouncements={() => navigation.navigate("StaffAnnouncements" as never)}
	            onOpenClips={() => navigation.navigate("StaffClips" as never)}
                  />
                )}
              </Stack.Screen>

		<Stack.Screen name="StaffClips">
		  {({ navigation }) => (
		    <StaffClipsScreen onBack={() => navigation.goBack()} />
		  )}
		</Stack.Screen>

              <Stack.Screen name="StaffAnnouncements">
                {({ navigation }) => (
                  <StaffAnnouncementsScreen onBack={() => navigation.goBack()} />
                )}
              </Stack.Screen>
            </>
          ) : (
            <>
	<Stack.Screen name="Home">
	  {({ navigation }) => (
	    <PatientHomeScreen
	      navigation={navigation} 
	      onLogout={logout}
	      onBook={() => navigation.navigate("ClinicSearch" as never)}
	      onOpenCommunity={() => navigation.navigate("Community" as never)}
	      onOpenAppointment={(id: number) =>
	        navigation.navigate("AppointmentConfirm" as never, { appointmentId: id } as never)
	      }
	      onOpenSearch={() => navigation.navigate("ClinicSearch" as never)}
	      onOpenMap={() => navigation.navigate("ClinicMap" as never)}
	      onOpenAi={() =>
	        navigation.navigate("AiAssistant" as never, { appointmentId: 0 } as never)
	      }                                     // <-- ADD THIS CLOSING BRACKET
	      onOpenVerify={() => navigation.navigate("Verify" as never)} 
	    />
	  )}
	</Stack.Screen>

	<Stack.Screen name="Clips">
	  {({ navigation }) => (
	    <ClipsScreen navigation={navigation} />
	  )}
	</Stack.Screen>

	<Stack.Screen name="More">
	  {({ navigation }) => (
	    <MoreScreen navigation={navigation} onLogout={logout} />
	  )}
	</Stack.Screen>

	<Stack.Screen name="Profile">
	  {({ navigation }) => (
	    <ProfileScreen navigation={navigation} />
	  )}
	</Stack.Screen>

	<Stack.Screen name="Verify">
	  {({ navigation }) => (
	    <VerifyScreen onBack={() => navigation.goBack()} />
	  )}
	</Stack.Screen>

              <Stack.Screen name="ClinicSearch">
                {({ navigation }) => (
                  <ClinicSearchScreen
                    onBack={() => navigation.goBack()}
                    onOpenMap={() => navigation.navigate("ClinicMap" as never)}
                    onSelectClinic={(clinicId: number) =>
                      navigation.navigate("Booking" as never, { clinicId } as never)
                    }
                    onSelectDoctor={(doctorId: number) =>
                      navigation.navigate("Booking" as never, { doctorId } as never)
                    }
                    onViewClinic={(clinicId: number) =>
                      navigation.navigate("ClinicDetails" as never, { clinicId } as never)
                    }
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="ClinicMap">
                {({ navigation }) => (
                  <ClinicMapScreen
                    onBack={() => navigation.goBack()}
                    onBookClinic={(clinicId: number) =>
                      navigation.navigate("Booking" as never, { clinicId } as never)
                    }
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="ClinicLocation">
                {({ navigation, route }) => (
                  <ClinicLocationScreen
                    clinicId={(route.params as any).clinicId}
                    onBack={() => navigation.goBack()}
                    onBook={() =>
                      navigation.navigate(
                        "Booking" as never,
                        { clinicId: (route.params as any).clinicId } as never
                      )
                    }
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="Booking">
                {({ navigation, route }) => (
                  <BookingScreen
                    clinicId={(route.params as any)?.clinicId}
                    doctorId={(route.params as any)?.doctorId}
                    onBack={() => navigation.goBack()}
                    onBooked={(appointmentId: number) =>
                      navigation.replace("AppointmentConfirm" as never, { appointmentId } as never)
                    }
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="AppointmentConfirm">
                {({ navigation, route }) => (
                  <AppointmentConfirmScreen
                    appointmentId={(route.params as any).appointmentId}
                    onViewQueue={(doctorId: number) =>
                      navigation.navigate("DoctorQueue" as never, { doctorId } as never)
                    }
                    onOpenAi={() =>
                      navigation.navigate(
                        "AiAssistant" as never,
                        { appointmentId: (route.params as any).appointmentId } as never
                      )
                    }
                    onDone={() => navigation.navigate("Home" as never)}
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="AiAssistant">
                {({ navigation, route }) => (
                  <AiAssistantScreen
                    appointmentId={(route.params as any).appointmentId}
	            openCamera={(route.params as any).openCamera}
                    doctorName="your doctor"
                    onBack={() => navigation.goBack()}
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="DoctorQueue">
                {({ navigation, route }) => (
                  <DoctorQueueScreen
                    doctorId={(route.params as any).doctorId}
                    onBack={() => navigation.goBack()}
                  />
                )}
              </Stack.Screen>

              <Stack.Screen name="Community">
                {({ navigation }) => (
                  <CommunityScreen
                    onBack={() => navigation.goBack()}
                    onOpenPost={(id: number) =>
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

              <Stack.Screen name="ClinicDetails">
                {({ navigation, route }) => (
                  <ClinicDetailsScreen
                    clinicId={(route.params as any).clinicId}
                    onBack={() => navigation.goBack()}
                    onOpenLocation={() =>
                      navigation.navigate(
                        "ClinicLocation" as never,
                        { clinicId: (route.params as any).clinicId } as never
                      )
                    }
                  />
                )}
              </Stack.Screen>
            </>
          )}
        </Stack.Navigator>
        <NotificationListener />
      </NavigationContainer>
    </SafeAreaProvider>
   </ThemeProvider>
  </LanguageProvider>
  );
}
