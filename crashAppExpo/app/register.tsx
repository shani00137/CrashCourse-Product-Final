import React, { useEffect, useState } from "react";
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
  Modal,
  FlatList,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { radii, shadows, type ThemePalette } from "@/constants/theme";
import { useTheme, useThemedStyles } from "@/context/ThemeContext";
import { useApp } from "@/context/AppContext";
import {
  registerApplicantWithAppUser,
  loginAppUser,
  getActiveCourses,
  getCountries,
  CourseInfo,
  CountryInfo,
} from "@/services/api";

export default function RegisterScreen() {
  const { colors, gradients } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { login } = useApp();
  // When the user picks a course on the public home page we arrive here with
  // ?courseId=…; pre-select it once the course list has loaded.
  const params = useLocalSearchParams<{ courseId?: string; plan?: string }>();
  const preselectedCourseId = Number(params.courseId) || 0;
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobile, setMobile] = useState("");
  const [otherMobile, setOtherMobile] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [courseId, setCourseId] = useState<number | null>(null);
  const [courseName, setCourseName] = useState("");
  // Trial vs Pro choice. Pro sends the user to the payment screen after the
  // account is created; Trial goes straight to the dashboard.
  const [plan, setPlan] = useState<"trial" | "pro">(params.plan === "pro" ? "pro" : "trial");
  const [durationDays, setDurationDays] = useState<30 | 45 | 60 | 90>(30);

  const [courses, setCourses] = useState<CourseInfo[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState("");
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [courseSearch, setCourseSearch] = useState("");

  const [countryId, setCountryId] = useState<number | null>(null);
  const [countryName, setCountryName] = useState("");

  const [countries, setCountries] = useState<CountryInfo[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(true);
  const [countriesError, setCountriesError] = useState("");
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await getActiveCourses();
        if (mounted) {
          setCourses(data);
          setCoursesError("");
        }
      } catch (e) {
        if (mounted) {
          setCoursesError(
            e instanceof Error ? e.message : "Unable to load courses."
          );
        }
      } finally {
        if (mounted) setCoursesLoading(false);
      }

      try {
        const data = await getCountries();
        if (mounted) {
          setCountries(data);
          setCountriesError("");
        }
      } catch (e) {
        if (mounted) {
          setCountriesError(
            e instanceof Error ? e.message : "Unable to load countries."
          );
        }
      } finally {
        if (mounted) setCountriesLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

const filteredCourses = courses.filter((c) => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.courseName ?? "").toLowerCase().includes(q) ||
      (c.courseCode ?? "").toLowerCase().includes(q)
    );
  });

  const filteredCountries = countries.filter((c) => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return true;
    return (c.coutryName ?? "").toLowerCase().includes(q);
  });

  // Apply the ?courseId= preselection once courses have loaded. Only fills an
  // empty selection so the user can still change it freely afterwards.
  useEffect(() => {
    if (preselectedCourseId <= 0) return;
    if (courseId != null) return;
    const match = courses.find((c) => c.courseId === preselectedCourseId);
    if (match) {
      setCourseId(match.courseId);
      setCourseName(match.courseName ?? "");
    }
  }, [preselectedCourseId, courses, courseId]);

  const validate = (): string | null => {
    if (!firstName.trim() || !lastName.trim()) return "Please enter your full name";
    if (!mobile.trim() || mobile.trim().replace(/\D/g, "").length < 10)
      return "Please enter a valid mobile number";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "Please enter a valid email address";
    if (!address.trim()) return "Please enter your address";
    if (countryId == null) return "Please select your country";
    if (!userName.trim() || userName.trim().length < 4)
      return "Username must be at least 4 characters";
    if (!password.trim() || password.trim().length < 6)
      return "Password must be at least 6 characters";
    if (password !== confirmPassword) return "Passwords do not match";
    if (courseId == null) return "Please select a course";
    return null;
  };

  const handleRegister = async () => {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (![30,45,60,90].includes(durationDays)) {
      setError("Please select a duration.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const { applicantId, appUserId, expiryDate } = await registerApplicantWithAppUser({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        mobile: mobile.trim(),
        otherMobile: otherMobile.trim(),
        address: address.trim(),
        email: email.trim(),
        userName: userName.trim(),
        password,
        courseId: courseId as number,
        courseName,
        countryId: countryId as number,
        applyForCountry: 0,
        durationDays,
        planType: plan,
      });

      let token = "";
      try {
        const auth = await loginAppUser({
          username: userName.trim(),
          password,
        });
        token = auth.userToken;
      } catch {
        // Registration succeeded; continue without a token on login failure.
      }

      const isTrialPlan = plan === "trial";
      login(
        {
          name: `${firstName.trim()} ${lastName.trim()}`,
          isGuest: false,
          applicantId,
          appUserId,
          courseId: courseId as number,
          courseName,
          isTrial: isTrialPlan,
          planStatus: isTrialPlan ? "trial" : "pending",
          planExpiry: isTrialPlan
            ? (expiryDate ? expiryDate.slice(0, 10) : undefined)
            : undefined,
          username: userName.trim(),
          email: email.trim(),
          phone: mobile.trim(),
          address: address.trim(),
          isAIAllowed: true,
          isPaymentComplete: false,
        },
        token
      );
      if (plan === "pro") {
        // Continue into the paywall for the single course the user selected at
        // registration: pass its id/name/rate so checkout prices that course.
        const selected = courses.find((c) => c.courseId === courseId);
        const durationRate =
          durationDays === 30 ? selected?.price30Days :
          durationDays === 45 ? selected?.price45Days :
          durationDays === 60 ? selected?.price60Days :
          durationDays === 90 ? selected?.price90Days : 0;
        router.replace({
          pathname: "/upgrade",
          params: {
            courseId: String(courseId),
            courseName,
            coursePrice: String(Number(durationRate) > 0 ? Number(durationRate) : Number(selected?.saleRate ?? 0)),
            durationDays: String(durationDays),
          },
        });
      } else {
        router.replace("/(tabs)/dashboard");
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const selectedCourse = courses.find((c) => c.courseId === courseId) || null;
  const durationOptions: { days: 30 | 45 | 60 | 90; price: number }[] = [
    { days: 30, price: Number(selectedCourse?.price30Days || 0) },
    { days: 45, price: Number(selectedCourse?.price45Days || 0) },
    { days: 60, price: Number(selectedCourse?.price60Days || 0) },
    { days: 90, price: Number(selectedCourse?.price90Days || 0) },
  ];

  const selectCourse = (id: number, name: string) => {
    setCourseId(id);
    setCourseName(name);
    setCourseModalOpen(false);
    setCourseSearch("");
  };

  const selectCountry = (id: number, name: string) => {
    setCountryId(id);
    setCountryName(name);
    setCountryModalOpen(false);
    setCountrySearch("");
  };

  const field = (
    label: string,
    value: string,
    onChangeText: (t: string) => void,
    placeholder: string,
    opts: Partial<{
      icon: keyof typeof Ionicons.glyphMap;
      keyboard: "default" | "email-address" | "phone-pad";
      secure: boolean;
      multiline: boolean;
    }> = {}
  ) => (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.inputWrapper, opts.multiline && styles.inputWrapperArea]}>
        {opts.icon && (
          <Ionicons name={opts.icon} size={18} color={colors.mutedForeground} />
        )}
        <TextInput
          style={[styles.input, opts.multiline && styles.inputArea]}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedForeground}
          value={value}
          onChangeText={onChangeText}
          keyboardType={opts.keyboard || "default"}
          secureTextEntry={opts.secure}
          multiline={opts.multiline}
          autoCapitalize={opts.secure ? "none" : "sentences"}
        />
      </View>
    </View>
  );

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
        {/* Header */}
        <LinearGradient
          colors={gradients.header}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={styles.header}
        >
          <View style={styles.headerGlow} />
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.navigate("/login")}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={18} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.pageTitle}>Create Account</Text>
          <Text style={styles.pageSubtitle}>
            Create your account — start a free trial or go Pro
          </Text>
        </LinearGradient>

        {/* Form */}
        <View style={styles.formCard}>
          <Text style={styles.formSectionTitle}>Personal Information</Text>
          <View style={styles.row}>
            <View style={styles.rowHalf}>
              {field("First Name", firstName, setFirstName, "John", { icon: "person-outline" })}
            </View>
            <View style={styles.rowHalf}>
              {field("Last Name", lastName, setLastName, "Doe", { icon: "person-outline" })}
            </View>
          </View>

          {field("Mobile Number", mobile, setMobile, "e.g. +1 234 567 8901", {
            icon: "call-outline",
            keyboard: "phone-pad",
          })}
          {field("Other Mobile (optional)", otherMobile, setOtherMobile, "e.g. +1 555 000 1111", {
            icon: "call-outline",
            keyboard: "phone-pad",
          })}
          {field("Email Address", email, setEmail, "you@example.com", {
            icon: "mail-outline",
            keyboard: "email-address",
          })}
          {field("Address", address, setAddress, "Street, City, Country", {
            icon: "location-outline",
            multiline: true,
          })}

          <Text style={[styles.formSectionTitle, styles.sectionSpacing]}>
            Select Country
          </Text>

          {/* Country searchable dropdown */}
          <TouchableOpacity
            style={[
              styles.inputWrapper,
              countryId != null && styles.courseFieldSelected,
            ]}
            onPress={() => setCountryModalOpen(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="globe-outline" size={18} color={colors.mutedForeground} />
            {countriesLoading ? (
              <ActivityIndicator color={colors.mutedForeground} style={styles.courseFieldSpinner} />
            ) : (
              <Text
                style={[
                  styles.courseFieldText,
                  countryId == null && styles.courseFieldPlaceholder,
                ]}
              >
                {countryName
                  ? countryName
                  : countriesError
                  ? "Unable to load countries"
                  : "Choose your country"}
              </Text>
            )}
            <Ionicons name="chevron-down" size={16} color={colors.mutedForeground} />
          </TouchableOpacity>

          {countriesError && !countriesLoading ? (
            <View style={styles.courseErrorBox}>
              <Ionicons name="cloud-offline-outline" size={15} color={colors.redDeepText} />
              <Text style={styles.courseErrorText}>{countriesError}</Text>
            </View>
          ) : null}

          {/* Country picker modal */}
          <Modal
            visible={countryModalOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setCountryModalOpen(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalCard}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Choose a Country</Text>
                  <TouchableOpacity
                    style={styles.modalClose}
                    onPress={() => setCountryModalOpen(false)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="close" size={18} color={colors.foreground} />
                  </TouchableOpacity>
                </View>

                <View style={styles.searchWrapper}>
                  <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search countries..."
                    placeholderTextColor={colors.mutedForeground}
                    value={countrySearch}
                    onChangeText={setCountrySearch}
                    autoCapitalize="words"
                  />
                </View>

                <FlatList
                  data={filteredCountries}
                  keyExtractor={(item) => String(item.countryId)}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.modalList}
                  ListEmptyComponent={
                    <View style={styles.modalEmpty}>
                      <Text style={styles.modalEmptyText}>
                        {countriesLoading
                          ? "Loading countries..."
                          : "No countries match your search"}
                      </Text>
                    </View>
                  }
                  renderItem={({ item }) => {
                    const selected = countryId === item.countryId;
                    return (
                      <TouchableOpacity
                        style={[styles.modalRow, selected && styles.modalRowSelected]}
                        onPress={() =>
                          selectCountry(item.countryId, item.coutryName)
                        }
                        activeOpacity={0.85}
                      >
                        <View style={styles.modalRowTextBlock}>
                          <Text
                            style={[
                              styles.modalRowName,
                              selected && styles.modalRowNameSelected,
                            ]}
                          >
                            {item.coutryName}
                          </Text>
                        </View>
                        {selected && (
                          <Ionicons
                            name="checkmark-circle"
                            size={18}
                            color={colors.primary}
                          />
                        )}
                      </TouchableOpacity>
                    );
                  }}
                />
              </View>
            </View>
          </Modal>

          <Text style={[styles.formSectionTitle, styles.sectionSpacing]}>
            Login Credentials
          </Text>
          {field("Username", userName, setUserName, "Choose a username", {
            icon: "person-circle-outline",
          })}
          {field("Password", password, setPassword, "At least 6 characters", {
            icon: "lock-closed-outline",
            secure: true,
          })}
          {field("Confirm Password", confirmPassword, setConfirmPassword, "Re-enter password", {
            icon: "lock-closed-outline",
            secure: true,
          })}

          <Text style={[styles.formSectionTitle, styles.sectionSpacing]}>
            Select Course
          </Text>

          {/* Course searchable dropdown */}
          <TouchableOpacity
            style={[
              styles.inputWrapper,
              courseId != null && styles.courseFieldSelected,
            ]}
            onPress={() => setCourseModalOpen(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="book-outline" size={18} color={colors.mutedForeground} />
            {coursesLoading ? (
              <ActivityIndicator color={colors.mutedForeground} style={styles.courseFieldSpinner} />
            ) : (
              <Text
                style={[
                  styles.courseFieldText,
                  courseId == null && styles.courseFieldPlaceholder,
                ]}
              >
                {courseName
                  ? courseName
                  : coursesError
                  ? "Unable to load courses"
                  : "Choose a course"}
              </Text>
            )}
            <Ionicons name="chevron-down" size={16} color={colors.mutedForeground} />
          </TouchableOpacity>

          {coursesError && !coursesLoading ? (
            <View style={styles.courseErrorBox}>
              <Ionicons name="cloud-offline-outline" size={15} color={colors.redDeepText} />
              <Text style={styles.courseErrorText}>{coursesError}</Text>
            </View>
          ) : null}

          {/* Course picker modal */}
          <Modal
            visible={courseModalOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setCourseModalOpen(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalCard}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Choose a Course</Text>
                  <TouchableOpacity
                    style={styles.modalClose}
                    onPress={() => setCourseModalOpen(false)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="close" size={18} color={colors.foreground} />
                  </TouchableOpacity>
                </View>

                <View style={styles.searchWrapper}>
                  <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search courses..."
                    placeholderTextColor={colors.mutedForeground}
                    value={courseSearch}
                    onChangeText={setCourseSearch}
                    autoCapitalize="none"
                  />
                </View>

                <FlatList
                  data={filteredCourses}
                  keyExtractor={(item) => String(item.courseId)}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={styles.modalList}
                  ListEmptyComponent={
                    <View style={styles.modalEmpty}>
                      <Text style={styles.modalEmptyText}>
                        {coursesLoading
                          ? "Loading courses..."
                          : "No courses match your search"}
                      </Text>
                    </View>
                  }
                  renderItem={({ item }) => {
                    const selected = courseId === item.courseId;
                    return (
                      <TouchableOpacity
                        style={[styles.modalRow, selected && styles.modalRowSelected]}
                        onPress={() =>
                          selectCourse(item.courseId, item.courseName ?? "")
                        }
                        activeOpacity={0.85}
                      >
                        <View style={styles.modalRowTextBlock}>
                          <Text
                            style={[
                              styles.modalRowName,
                              selected && styles.modalRowNameSelected,
                            ]}
                          >
                            {item.courseName ?? "Untitled"}
                          </Text>
                          {item.courseCode ? (
                            <Text style={styles.modalRowCode}>{item.courseCode}</Text>
                          ) : null}
                        </View>
                        {selected && (
                          <Ionicons
                            name="checkmark-circle"
                            size={18}
                            color={colors.primary}
                          />
                        )}
                      </TouchableOpacity>
                    );
                  }}
                />
              </View>
            </View>
          </Modal>

          <Text style={[styles.formSectionTitle, styles.sectionSpacing]}>
            Choose Duration
          </Text>
          <Text style={styles.durationHint}>
            Select access duration for {courseName || "your selected course"}. Prices are set by the course.
          </Text>
          <View style={styles.durationGrid}>
            {durationOptions.map((opt) => {
              const selected = durationDays === opt.days;
              return (
                <TouchableOpacity
                  key={opt.days}
                  style={[styles.durationCard, selected && styles.durationCardSelected]}
                  onPress={() => setDurationDays(opt.days)}
                  activeOpacity={0.9}
                >
                  <View style={styles.durationCardTop}>
                    <Text style={[styles.durationDays, selected && styles.durationDaysSelected]}>{opt.days} Days</Text>
                    {selected ? <Ionicons name="checkmark-circle" size={18} color={colors.primary} /> : <View style={styles.durationDot} />}
                  </View>
                  <Text style={styles.durationPrice}>{opt.price > 0 ? `$${opt.price.toFixed(2)}` : "—"}</Text>
                  <Text style={styles.durationSub}>{opt.price > 0 ? "Course price" : "Set by admin"}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Plan selection */}
          <Text style={[styles.formSectionTitle, styles.sectionSpacing]}>
            Choose Your Plan
          </Text>

          <View style={styles.planRow}>
            <TouchableOpacity
              style={[styles.planOption, plan === "trial" && styles.planOptionSelected]}
              onPress={() => setPlan("trial")}
              activeOpacity={0.9}
            >
              <View style={styles.planOptionHeader}>
                <Ionicons name="gift-outline" size={18} color={colors.green} />
                {plan === "trial" ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                ) : null}
              </View>
              <Text style={styles.planOptionTitle}>Trial</Text>
              <Text style={styles.planOptionPrice}>Free</Text>
              <Text style={styles.planOptionDesc}>5 days full access</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.planOption, plan === "pro" && styles.planOptionSelected]}
              onPress={() => setPlan("pro")}
              activeOpacity={0.9}
            >
              <View style={styles.planOptionHeader}>
                <Ionicons name="diamond-outline" size={18} color={colors.amber} />
                {plan === "pro" ? (
                  <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                ) : null}
              </View>
              <Text style={styles.planOptionTitle}>Pro</Text>
              <Text style={styles.planOptionPrice}>Subscribe</Text>
              <Text style={styles.planOptionDesc}>Unlimited access</Text>
            </TouchableOpacity>
          </View>

          {plan === "trial" ? (
            <View style={styles.trialBox}>
              <Ionicons name="gift-outline" size={18} color={colors.green} />
              <View style={styles.trialTextBlock}>
                <Text style={styles.trialTitle}>5-Day Free Trial</Text>
                <Text style={styles.trialSubtitle}>
                  Your account will be active for 5 days starting today.
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.trialBox}>
              <Ionicons name="card-outline" size={18} color={colors.amber} />
              <View style={styles.trialTextBlock}>
                <Text style={styles.trialTitle}>Continue to payment</Text>
                <Text style={styles.trialSubtitle}>
                  After creating your account you'll pick a Pro plan and pay
                  securely with Google Pay or card.
                </Text>
              </View>
            </View>
          )}

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={styles.submitButton}
            onPress={handleRegister}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.submitButtonText}>
                {plan === "pro" ? "Create Account & Continue" : "Create My Account"}
              </Text>
            )}
          </TouchableOpacity>

          <Text style={styles.loginLink}>
            Already have an account?{" "}
            <Text
              style={styles.loginLinkText}
              onPress={() => router.navigate("/login")}
            >
              Sign In
            </Text>
          </Text>
        </View>
      </ScrollView>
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
    paddingBottom: 40,
  },
  header: {
    paddingTop: 72,
    paddingBottom: 28,
    paddingHorizontal: 24,
    overflow: "hidden",
  },
  headerGlow: {
    position: "absolute",
    top: -40,
    right: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  pageTitle: {
    color: colors.white,
    fontSize: 22,
    fontWeight: "800",
  },
  pageSubtitle: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 13,
    marginTop: 4,
  },
  formCard: {
    flex: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -14,
    paddingHorizontal: 22,
    paddingTop: 28,
  },
  formSectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.foreground,
    marginBottom: 16,
  },
  sectionSpacing: {
    marginTop: 24,
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  rowHalf: {
    flex: 1,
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
  inputWrapperArea: {
    alignItems: "flex-start",
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.foreground,
    paddingVertical: 0,
  },
  inputArea: {
    minHeight: 44,
    textAlignVertical: "top",
  },
  courseFieldSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  courseFieldSpinner: {
    flex: 1,
    alignItems: "flex-start",
  },
  courseFieldText: {
    flex: 1,
    fontSize: 15,
    color: colors.foreground,
  },
  courseFieldPlaceholder: {
    color: colors.mutedForeground,
  },
  courseErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.redLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
  },
  courseErrorText: {
    flex: 1,
    color: colors.redDeepText,
    fontSize: 12,
  },
  durationHint: { fontSize: 12, color: colors.mutedForeground, marginTop: -8, marginBottom: 12 },
  durationGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  durationCard: {
    width: "48%",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 14,
    ...shadows.sm,
  },
  durationCardSelected: { borderColor: colors.primary, backgroundColor: colors.redLight },
  durationCardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  durationDays: { fontSize: 14, fontWeight: "700", color: colors.foreground },
  durationDaysSelected: { color: colors.primary },
  durationDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.borderStrong },
  durationPrice: { fontSize: 20, fontWeight: "800", color: colors.foreground },
  durationSub: { fontSize: 10, fontWeight: "600", color: colors.mutedForeground, marginTop: 4, textTransform: "uppercase" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalCard: {
    backgroundColor: colors.background,
    borderRadius: 24,
    padding: 20,
    maxHeight: "70%",
    ...shadows.md,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.foreground,
  },
  modalClose: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.foreground,
    paddingVertical: 0,
  },
  modalList: {
    paddingBottom: 8,
  },
  modalRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
    marginBottom: 6,
  },
  modalRowSelected: {
    backgroundColor: colors.primaryLight,
  },
  modalRowTextBlock: {
    flex: 1,
  },
  modalRowName: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.foreground,
  },
  modalRowNameSelected: {
    color: colors.primary,
  },
  modalRowCode: {
    fontSize: 12,
    color: colors.mutedForeground,
    marginTop: 2,
  },
  modalEmpty: {
    alignItems: "center",
    paddingVertical: 28,
  },
  modalEmptyText: {
    fontSize: 13,
    color: colors.mutedForeground,
  },
  trialBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.greenLight,
    borderWidth: 1,
    borderColor: colors.successBorder,
    borderRadius: radii.lg,
    padding: 14,
    marginTop: 20,
  },
  trialTextBlock: {
    flex: 1,
  },
  trialTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.green,
  },
  trialSubtitle: {
    fontSize: 12,
    color: colors.green,
    marginTop: 2,
  },
  planRow: {
    flexDirection: "row",
    gap: 12,
  },
  planOption: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 14,
    ...shadows.sm,
  },
  planOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  planOptionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  planOptionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.foreground,
  },
  planOptionPrice: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
    marginTop: 2,
  },
  planOptionDesc: {
    fontSize: 12,
    color: colors.mutedForeground,
    marginTop: 2,
  },
  errorBox: {
    backgroundColor: colors.redLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 16,
  },
  errorText: {
    color: colors.primary,
    fontSize: 13,
  },
  submitButton: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    ...shadows.md,
  },
  submitButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  loginLink: {
    textAlign: "center",
    marginTop: 20,
    fontSize: 13,
    color: colors.mutedForeground,
  },
  loginLinkText: {
    color: colors.primary,
    fontWeight: "600",
  },
});