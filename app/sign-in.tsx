import { useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  AppleSignInButton,
  EmailSignIn,
  GoogleSignInButton,
  isAppleSignInPlatform,
} from "@/components/auth";

type AuthTab = "social" | "email";

const SOCIAL_TAB_LABEL = isAppleSignInPlatform ? "Apple or Google" : "Google";

export default function SignInScreen() {
  const [activeTab, setActiveTab] = useState<AuthTab>("social");

  return (
    <SafeAreaView className="flex-1 bg-background">
      <LinearGradient
        colors={["#FFEAD4", "#FFF7EE", "#FFFBF5"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: "absolute", inset: 0 }}
      />

      {/* Decorative blobs */}
      <View
        className="absolute w-72 h-72 rounded-full"
        style={{ backgroundColor: "rgba(255, 107, 53, 0.12)", top: -80, left: -70 }}
      />
      <View
        className="absolute w-64 h-64 rounded-full"
        style={{ backgroundColor: "rgba(214, 158, 46, 0.10)", bottom: -90, right: -50 }}
      />

      <KeyboardAvoidingView
        className="flex-1"
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 24}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingVertical: 24 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >

          {/* Brand mark — same for both tabs */}
          <View className="items-center" style={{ marginBottom: 28, marginTop: -24 }}>
            <Image
              source={require("@/assets/images/icon.png")}
              style={{ width: 64, height: 64, borderRadius: 16, marginBottom: 14 }}
            />
            <Text
              className="text-[17px] uppercase tracking-[3px] text-[#A56A4C]"
              style={{ fontFamily: "SpaceMono" }}
            >
              Sapta Gita
            </Text>
            <Text className="text-[11px] text-[#A56A4C]/60 tracking-[1px] mt-1.5">
              A Mahagathe Foundation Initiative
            </Text>
          </View>

          {/* Auth card */}
          <View
            className="rounded-3xl p-5"
            style={{
              backgroundColor: "rgba(255, 255, 255, 0.86)",
              borderWidth: 1,
              borderColor: "rgba(255, 255, 255, 0.95)",
              shadowColor: "#D65C29",
              shadowOpacity: 0.15,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 12 },
              elevation: 4,
            }}
          >
            {/* Pill toggle */}
            <View
              className="flex-row rounded-xl p-1 mb-4"
              style={{ backgroundColor: "#F5EDE4" }}
            >
              <Pressable
                onPress={() => setActiveTab("social")}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === "social" }}
                className="flex-1 rounded-lg py-2.5 items-center"
                style={{
                  backgroundColor: activeTab === "social" ? "#FF6B35" : "transparent",
                }}
              >
                <Text
                  className="text-sm font-semibold"
                  style={{ color: activeTab === "social" ? "#FFFFFF" : "#A56A4C" }}
                >
                  {SOCIAL_TAB_LABEL}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setActiveTab("email")}
                accessibilityRole="tab"
                accessibilityState={{ selected: activeTab === "email" }}
                className="flex-1 rounded-lg py-2.5 items-center"
                style={{
                  backgroundColor: activeTab === "email" ? "#FF6B35" : "transparent",
                }}
              >
                <Text
                  className="text-sm font-semibold"
                  style={{ color: activeTab === "email" ? "#FFFFFF" : "#A56A4C" }}
                >
                  Email
                </Text>
              </Pressable>
            </View>

            {/* Apple (iOS) and Google */}
            {activeTab === "social" && (
              <View>
                {isAppleSignInPlatform && (
                  <View className="mb-3">
                    <AppleSignInButton />
                  </View>
                )}
                <GoogleSignInButton />
                <Text className="text-xs leading-5 text-[#8C7B68] text-center mt-4 px-1">
                  Returning reader? Use the same option you signed up with to
                  keep your streak and history.
                </Text>
              </View>
            )}

            {/* Email tab content */}
            {activeTab === "email" && <EmailSignIn />}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
