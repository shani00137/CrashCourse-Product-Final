import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Linking,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { radii, shadows, type ThemePalette } from "@/constants/theme";
import { useTheme, useThemedStyles } from "@/context/ThemeContext";
import { useApp, planStatusFromDetail, normalizePlanStatus, type PlanStatus } from "@/context/AppContext";
import {
  loginAppUser,
  getUserDetailById,
} from "@/services/api";

const logoSource = require("@/assets/logo/logo.jpg");
const WHATSAPP_NUMBER = "923439506618";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hi Crash Course! I'd like to know more about your courses.")}`;

export default function LoginScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { login } = useApp();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setError("Please fill in all fields");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await loginAppUser({
        username: username.trim(),
        password,
      });
      let courseId: number | undefined;
      let courseName: string | undefined;
      let planStatus: PlanStatus =
        normalizePlanStatus(result.planStatus) ?? (result.isTrial ? "trial" : "paid");
      let planExpiry: string | undefined;
      let isPaymentComplete: boolean | undefined = result.isPaymentComplete;
      try {
        const detail = result.appUserId
          ? await getUserDetailById(result.appUserId)
          : null;
        if (detail && detail.courseId > 0) {
          courseId = detail.courseId;
          courseName = detail.courseName;
        }
        if (detail) {
          planStatus = planStatusFromDetail(detail);
          if (detail.expiryDate) planExpiry = detail.expiryDate.slice(0, 10);
          if (typeof detail.isPaymentComplete === "boolean") {
            isPaymentComplete = detail.isPaymentComplete;
          }
        }
      } catch {
        // Course details are a nice-to-have; login still succeeds without them.
      }
      const isTrial = planStatus === "trial";
      login(
        {
          name: result.name || username.trim(),
          isGuest: false,
          appUserId: result.appUserId,
          applicantId: result.applicantId,
          courseId,
          courseName,
          isTrial,
          planStatus,
          planExpiry,
          username: result.username || username.trim(),
          email: result.email || "",
          phone: result.mobile || "",
          address: result.address || "",
          isAIAllowed: result.isAIAllowed,
          isPaymentComplete,
        },
        result.userToken
      );
      if (
        planStatus !== "blocked" &&
        !isTrial &&
        (planStatus === "pending" || isPaymentComplete === false)
      ) {
        router.replace({
          pathname: "/upgrade",
          params:
            courseId && courseId > 0
              ? { courseId: String(courseId), courseName: courseName || "" }
              : {},
        });
      } else {
        router.replace("/(tabs)/dashboard");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Return to the public course list. `dismissTo` pops back to /home when it
  // is on the stack (the normal entry point) and replaces this screen with it
  // otherwise (for example when login was opened via a deep link).
  const goToCourses = () => {
    router.dismissTo("/home");
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior="padding"
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Hero header */}
        <LinearGradient
          colors={["#C41E3A", "#8B0000", "#166534"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroTopGlow} />
          <View style={styles.heroBottomGlow} />

          <TouchableOpacity
            style={styles.backButton}
            onPress={goToCourses}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={16} color={colors.white} />
            <Text style={styles.backButtonText}>Courses</Text>
          </TouchableOpacity>

          <View style={styles.brandRow}>
            <View style={styles.brandLogo}>
              <Image source={logoSource} style={styles.brandLogoImg} contentFit="contain" />
            </View>
            <View>
              <Text style={styles.brandTitle}>Crash Course</Text>
              <Text style={styles.brandSubtitle}>Health Care Professionals</Text>
            </View>
          </View>

          <View style={styles.heroTextBlock}>
            <Text style={styles.heroTitle}>Welcome Back 👋</Text>
            <Text style={styles.heroSubtitle}>Sign in to continue your medical journey</Text>
          </View>
        </LinearGradient>

        {/* Form card */}
        <View style={[styles.formCard, { marginTop: -24 }]}>
          <Text style={styles.formTitle}>Sign In</Text>

          {/* Username */}
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Username</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="person-outline" size={18} color={colors.mutedForeground} />
              <TextInput
                style={styles.input}
                placeholder="Enter your username"
                placeholderTextColor={colors.mutedForeground}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
              />
            </View>
          </View>

          {/* Password */}
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Password</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.mutedForeground} />
              <TextInput
                style={styles.input}
                placeholder="Enter your password"
                placeholderTextColor={colors.mutedForeground}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={18}
                  color={colors.mutedForeground}
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.forgotRow}>
            <TouchableOpacity>
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* Login button */}
          <TouchableOpacity
            style={styles.loginButton}
            onPress={handleLogin}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.loginButtonText}>Sign In</Text>
            )}
          </TouchableOpacity>

          <Text style={styles.signupText}>
            New to Crash Course?{" "}
            <Text
              style={styles.signupLink}
              onPress={() => router.push("/register")}
            >
              Create Account
            </Text>
          </Text>
        </View>
      </ScrollView>
      <TouchableOpacity
        style={styles.whatsappFab}
        onPress={() => Linking.openURL(WHATSAPP_URL)}
        activeOpacity={0.85}
        accessibilityRole="link"
        accessibilityLabel="Chat with us on WhatsApp"
      >
        <Ionicons name="logo-whatsapp" size={28} color="#FFFFFF" />
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

const makeStyles = ({ colors }: ThemePalette) => StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 32,
  },
  hero: {
    paddingTop: 96,
    paddingBottom: 64,
    paddingHorizontal: 24,
    overflow: "hidden",
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.round,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    marginBottom: 18,
  },
  backButtonText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
  },
  heroTopGlow: {
    position: "absolute",
    top: -60,
    right: -60,
    width: 192,
    height: 192,
    borderRadius: 96,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  heroBottomGlow: {
    position: "absolute",
    bottom: -30,
    left: -30,
    width: 144,
    height: 144,
    borderRadius: 72,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  brandLogo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: colors.card,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    ...shadows.md,
  },
  brandLogoImg: {
    width: 56,
    height: 56,
  },
  brandTitle: {
    color: colors.white,
    fontSize: 28,
    fontWeight: "900",
    lineHeight: 31,
  },
  brandSubtitle: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginTop: 4,
  },
  heroTextBlock: {
    marginTop: 20,
  },
  heroTitle: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "700",
  },
  heroSubtitle: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 14,
    marginTop: 4,
  },
  formCard: {
    flex: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 32,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.foreground,
    marginBottom: 24,
  },
  field: {
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "500",
    color: "rgba(26,31,26,0.7)",
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 16,
    paddingVertical: 14,
    ...shadows.sm,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.foreground,
    paddingVertical: 0,
  },
  forgotRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 24,
  },
  forgotText: {
    fontSize: 13,
    fontWeight: "500",
    color: colors.primary,
  },
  errorBox: {
    backgroundColor: colors.redLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  errorText: {
    color: colors.primary,
    fontSize: 13,
  },
  loginButton: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.md,
  },
  loginButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    fontSize: 12,
    color: colors.mutedForeground,
  },
  signupText: {
    textAlign: "center",
    marginTop: 24,
    fontSize: 13,
    color: colors.mutedForeground,
  },
  signupLink: {
    color: colors.primary,
    fontWeight: "600",
  },
  whatsappFab: {
    position: "absolute",
    right: 20,
    bottom: 28,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#25D366",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
    zIndex: 50,
  },
});
