import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  LayoutAnimation,
  Platform,
  UIManager,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radii, shadows, type ThemePalette } from "@/constants/theme";
import { useTheme, useThemedStyles } from "@/context/ThemeContext";
import { useApp } from "@/context/AppContext";
import { getActiveCourses, courseImageUrl, type CourseInfo } from "@/services/api";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const logoSource = require("@/assets/logo/logo.jpg");

function formatPrice(value?: number): string {
  const amount = Number(value) || 0;
  if (amount <= 0) return "Free";
  const hasDecimals = Math.round(amount * 100) % 100 !== 0;
  const [whole, decimal] = amount.toFixed(hasDecimals ? 2 : 0).split(".");
  const withSeparators = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${withSeparators}${decimal ? `.${decimal}` : ""}`;
}

function courseDiscount(course: CourseInfo): number {
  const discount = Number(course.discount) || 0;
  if (discount <= 0) return 0;
  return Math.min(discount, 100);
}

function effectiveRate(course: CourseInfo): number {
  const rate = Number(course.saleRate) || 0;
  const discount = courseDiscount(course);
  if (discount <= 0) return rate;
  return Math.round(rate * (1 - discount / 100) * 100) / 100;
}

function stripHtml(value?: string): string {
  if (!value) return "";
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

const INCLUDES = [
  "Full course material in the mobile app",
  "Practice exercises and timed tests",
  "Access on any Android device",
  "One account for web and app",
];

export default function HomeScreen() {
  const { colors, gradients } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { user } = useApp();

  const [courses, setCourses] = useState<CourseInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await getActiveCourses();
      setCourses(data.filter((c) => c.isForMobile !== false));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load courses.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    load();
  };

  const loggedIn = !!user && !user.isGuest;

  const openAccount = () => {
    if (loggedIn) router.push("/(tabs)/dashboard");
    else router.push("/login");
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/courses");
  };

  const enroll = (course: CourseInfo) => {
    if (loggedIn) {
      router.push({
        pathname: "/upgrade",
        params: {
          courseId: String(course.courseId),
          courseName: course.courseName ?? "",
          coursePrice: String(effectiveRate(course)),
        },
      });
      return;
    }
    router.push({ pathname: "/register", params: { courseId: String(course.courseId), plan: "pro" } });
  };

  const toggle = (courseId: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedId((prev) => (prev === courseId ? null : courseId));
  };

  const showEmpty = !loading && !error && courses.length === 0;

  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        <LinearGradient colors={gradients.header} start={{ x: 0, y: 0 }} end={{ x: 0.85, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 14 }]}>
          <View style={styles.heroGlowA} />
          <View style={styles.heroGlowB} />
          <View style={styles.topRow}>
            {loggedIn ? (
              <TouchableOpacity style={styles.backBtn} onPress={goBack} activeOpacity={0.85}>
                <Ionicons name="arrow-back" size={16} color={colors.white} />
              </TouchableOpacity>
            ) : null}
            <View style={styles.brand}>
              <View style={styles.brandLogo}>
                <Image source={logoSource} style={styles.brandLogoImg} contentFit="contain" />
              </View>
              <View style={styles.brandText}>
                <Text style={styles.brandTitle}>Crash Course</Text>
                <Text style={styles.brandSub}>Health Care Professionals</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.loginBtn} onPress={openAccount} activeOpacity={0.85}>
              <Ionicons name={loggedIn ? "grid-outline" : "log-in-outline"} size={15} color={colors.white} />
              <Text style={styles.loginBtnText}>{loggedIn ? "Dashboard" : "Login"}</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.heroTitle}>Choose Your Course</Text>
          <Text style={styles.heroSubtitle}>Enroll in a program, study smarter and excel in your medical career.</Text>
          <View style={styles.heroBadges}>
            <View style={styles.heroBadge}>
              <Ionicons name="shield-checkmark-outline" size={14} color={colors.white} />
              <Text style={styles.heroBadgeText}>Verified Content</Text>
            </View>
            <View style={styles.heroBadge}>
              <Ionicons name="phone-portrait-outline" size={14} color={colors.white} />
              <Text style={styles.heroBadgeText}>Learn on Mobile</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Available Courses</Text>
            {!loading && !error && courses.length > 0 && (
              <Text style={styles.sectionCount}>{courses.length} {courses.length === 1 ? "course" : "courses"}</Text>
            )}
          </View>

          {loading && (
            <View style={styles.stateCard}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.stateText}>Loading courses…</Text>
            </View>
          )}

          {!loading && !!error && (
            <View style={styles.stateCard}>
              <Ionicons name="cloud-offline-outline" size={30} color={colors.dangerBright} />
              <Text style={styles.errorTitle}>{error}</Text>
              <Text style={styles.stateText}>Pull down to try again.</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={onRefresh} activeOpacity={0.85}>
                <Ionicons name="refresh" size={15} color={colors.white} />
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}

          {showEmpty && (
            <View style={styles.stateCard}>
              <Ionicons name="albums-outline" size={30} color={colors.mutedForeground} />
              <Text style={styles.errorTitle}>No courses available</Text>
              <Text style={styles.stateText}>Check back soon — new programs are added regularly.</Text>
            </View>
          )}

          {!loading && !error && courses.map((course) => {
            const image = courseImageUrl(course.coursePhotoUrl);
            const discount = courseDiscount(course);
            const discounted = discount > 0;
            const expanded = expandedId === course.courseId;
            const description = stripHtml(course.courseDescription);
            return (
              <TouchableOpacity key={course.courseId} style={[styles.card, expanded && styles.cardExpanded]} activeOpacity={0.92} onPress={() => toggle(course.courseId)}>
                <View style={styles.cardTop}>
                  <View style={styles.thumbWrap}>
                    {image ? (
                      <Image source={{ uri: image }} style={styles.thumb} contentFit="cover" transition={200} />
                    ) : (
                      <View style={styles.thumbFallback}>
                        <Ionicons name="school-outline" size={26} color={colors.primary} />
                      </View>
                    )}
                    {discounted ? (
                      <View style={styles.discountBadge}><Text style={styles.discountBadgeText}>-{discount}%</Text></View>
                    ) : null}
                  </View>

                  <View style={styles.cardBody}>
                    {!!course.courseCode && (
                      <View style={styles.codeChip}><Text style={styles.codeChipText}>{course.courseCode}</Text></View>
                    )}
                    <Text style={styles.cardTitle} numberOfLines={expanded ? undefined : 2}>
                      {course.courseName || "Untitled Course"}
                    </Text>
                    <View style={styles.metaRow}>
                      <Ionicons name="checkmark-circle" size={12} color={colors.green} />
                      <Text style={styles.metaText}>Verified</Text>
                      {course.courseLevel ? <Text style={styles.metaDot}>• {course.courseLevel}</Text> : null}
                    </View>
                    <View style={styles.cardFooter}>
                      <View>
                        <Text style={styles.priceLabel}>Price</Text>
                        {discounted ? (
                          <View style={styles.priceRow}>
                            <Text style={styles.priceValueDiscount}>{formatPrice(effectiveRate(course))}</Text>
                            <Text style={styles.priceWas}>{formatPrice(course.saleRate)}</Text>
                          </View>
                        ) : (
                          <Text style={styles.priceValue}>{formatPrice(course.saleRate)}</Text>
                        )}
                      </View>
                      <View style={styles.expandHint}>
                        <Text style={styles.expandHintText}>{expanded ? "Hide" : "Details"}</Text>
                        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={14} color={colors.primary} />
                      </View>
                    </View>
                  </View>
                </View>

                {expanded ? (
                  <View style={styles.expanded}>
                    <View style={styles.divider} />

                    {(course.courseLevel || course.courseDuration || course.instructorName) ? (
                      <View style={styles.detailGrid}>
                        {course.courseLevel ? (
                          <View style={styles.detailCell}>
                            <Text style={styles.detailLabel}>LEVEL</Text>
                            <Text style={styles.detailValue}>{course.courseLevel}</Text>
                          </View>
                        ) : null}
                        {course.courseDuration ? (
                          <View style={styles.detailCell}>
                            <Text style={styles.detailLabel}>DURATION</Text>
                            <Text style={styles.detailValue}>{course.courseDuration}</Text>
                          </View>
                        ) : null}
                        {course.instructorName ? (
                          <View style={styles.detailCell}>
                            <Text style={styles.detailLabel}>INSTRUCTOR</Text>
                            <Text style={styles.detailValue}>{course.instructorName}</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}

                    <Text style={styles.sectionLabel}>ABOUT THIS COURSE</Text>
                    <Text style={styles.descriptionText}>
                      {description || "Build confidence with a structured crash course designed for busy health care professionals. Study the full material, review exercises, and prepare with timed tests."}
                    </Text>

                    <Text style={styles.sectionLabel}>WHAT'S INCLUDED</Text>
                    {INCLUDES.map((item) => (
                      <View key={item} style={styles.includeRow}>
                        <Ionicons name="checkmark-circle" size={16} color={colors.green} />
                        <Text style={styles.includeText}>{item}</Text>
                      </View>
                    ))}

                    <View style={styles.purchaseBox}>
                      <Text style={styles.priceLabel}>ONE-TIME PAYMENT</Text>
                      {discounted ? (
                        <View style={styles.priceRow}>
                          <Text style={styles.modalPriceDiscount}>{formatPrice(effectiveRate(course))}</Text>
                          <Text style={styles.priceWasLarge}>{formatPrice(course.saleRate)}</Text>
                        </View>
                      ) : (
                        <Text style={styles.modalPrice}>{formatPrice(course.saleRate)}</Text>
                      )}
                      {discounted ? (
                        <View style={styles.savePill}>
                          <Ionicons name="sparkles" size={12} color={colors.green} />
                          <Text style={styles.savePillText}>Save {discount}% today</Text>
                        </View>
                      ) : null}
                      <Text style={styles.purchaseNote}>Secure checkout by Stripe. You will create your account and get mobile access after payment.</Text>
                      <TouchableOpacity style={styles.enrollBtnFull} activeOpacity={0.9} onPress={() => enroll(course)}>
                        <Text style={styles.enrollBtnFullText}>{loggedIn ? "Buy Now" : "Enroll Now"}</Text>
                        <Ionicons name="arrow-forward" size={16} color={colors.white} />
                      </TouchableOpacity>
                      <View style={styles.secureRow}>
                        <Ionicons name="shield-checkmark-outline" size={13} color={colors.mutedForeground} />
                        <Text style={styles.secureText}>Safe & secure payment</Text>
                      </View>
                    </View>
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}

          {!loading && !error && courses.length > 0 && (
            <Text style={styles.footerNote}>Tap a course to view details and enroll.</Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = ({ colors }: ThemePalette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.background },
    scrollContent: { paddingBottom: 40 },
    hero: { paddingHorizontal: 20, paddingBottom: 30, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: "hidden" },
    heroGlowA: { position: "absolute", top: -70, right: -50, width: 200, height: 200, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.06)" },
    heroGlowB: { position: "absolute", bottom: -60, left: -40, width: 160, height: 160, borderRadius: 80, backgroundColor: "rgba(255,255,255,0.05)" },
    topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
    brand: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
    backBtn: { width: 34, height: 34, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", alignItems: "center", justifyContent: "center" },
    brandLogo: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.card, overflow: "hidden", alignItems: "center", justifyContent: "center" },
    brandLogoImg: { width: 36, height: 36 },
    brandText: { flex: 1 },
    brandTitle: { color: colors.white, fontSize: 15, fontWeight: "800" },
    brandSub: { color: "rgba(255,255,255,0.6)", fontSize: 9, letterSpacing: 0.6, textTransform: "uppercase", marginTop: 1 },
    loginBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radii.round, backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)" },
    loginBtnText: { color: colors.white, fontSize: 13, fontWeight: "700" },
    heroTitle: { color: colors.white, fontSize: 26, fontWeight: "900", marginTop: 22, lineHeight: 31 },
    heroSubtitle: { color: "rgba(255,255,255,0.72)", fontSize: 13, lineHeight: 19, marginTop: 6 },
    heroBadges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
    heroBadge: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 11, paddingVertical: 6, borderRadius: radii.round, backgroundColor: "rgba(255,255,255,0.12)", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
    heroBadgeText: { color: "rgba(255,255,255,0.9)", fontSize: 11, fontWeight: "600" },
    body: { paddingHorizontal: 20, marginTop: 22 },
    sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
    sectionTitle: { fontSize: 17, fontWeight: "800", color: colors.foreground },
    sectionCount: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
    stateCard: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 40, paddingHorizontal: 24, backgroundColor: colors.card, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, ...shadows.sm },
    stateText: { fontSize: 13, color: colors.textSecondary, textAlign: "center" },
    errorTitle: { fontSize: 14, fontWeight: "700", color: colors.foreground, textAlign: "center" },
    retryBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6, paddingHorizontal: 18, paddingVertical: 10, borderRadius: radii.md, backgroundColor: colors.primary, ...shadows.sm },
    retryText: { color: colors.white, fontSize: 13, fontWeight: "700" },

    card: { padding: 12, backgroundColor: colors.card, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, marginBottom: 14, ...shadows.sm },
    cardExpanded: { borderColor: colors.primaryBorder },
    cardTop: { flexDirection: "row", gap: 14 },
    thumbWrap: { width: 98, height: 98, borderRadius: radii.md, overflow: "hidden", backgroundColor: colors.primaryLight },
    thumb: { width: "100%", height: "100%" },
    thumbFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
    discountBadge: { position: "absolute", top: 6, right: 6, backgroundColor: colors.primary, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999 },
    discountBadgeText: { color: colors.white, fontSize: 10, fontWeight: "800" },
    cardBody: { flex: 1, justifyContent: "space-between" },
    codeChip: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.sm, backgroundColor: colors.primaryLight, borderWidth: 1, borderColor: colors.primaryBorder, marginBottom: 6 },
    codeChipText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5, color: colors.primary, textTransform: "uppercase" },
    cardTitle: { fontSize: 15, fontWeight: "700", color: colors.foreground, lineHeight: 20 },
    metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4, flexWrap: "wrap" },
    metaText: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
    metaDot: { fontSize: 11, color: colors.textSecondary },
    cardFooter: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 10, gap: 8 },
    priceLabel: { fontSize: 10, fontWeight: "600", color: colors.mutedForeground, textTransform: "uppercase", letterSpacing: 0.4 },
    priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 1, flexWrap: "wrap" },
    priceValue: { fontSize: 16, fontWeight: "800", color: colors.green, marginTop: 1 },
    priceValueDiscount: { fontSize: 16, fontWeight: "800", color: colors.primary },
    priceWas: { fontSize: 12, fontWeight: "600", color: colors.mutedForeground, textDecorationLine: "line-through" },
    expandHint: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radii.md, backgroundColor: colors.primaryLight },
    expandHintText: { fontSize: 12, fontWeight: "700", color: colors.primary },

    expanded: { marginTop: 14 },
    divider: { height: 1, backgroundColor: colors.border, marginBottom: 14 },
    detailGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 4 },
    detailCell: { minWidth: 96, flex: 1, padding: 12, borderRadius: 12, backgroundColor: colors.muted, borderWidth: 1, borderColor: colors.border },
    detailLabel: { fontSize: 10, fontWeight: "800", color: colors.mutedForeground, letterSpacing: 0.8 },
    detailValue: { fontSize: 14, fontWeight: "700", color: colors.foreground, marginTop: 4 },
    sectionLabel: { marginTop: 14, marginBottom: 8, fontSize: 11, fontWeight: "800", color: colors.mutedForeground, letterSpacing: 1 },
    descriptionText: { fontSize: 14, lineHeight: 22, color: colors.textSecondary },
    includeRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 10 },
    includeText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
    purchaseBox: { marginTop: 10, padding: 16, borderRadius: 18, backgroundColor: colors.muted, borderWidth: 1, borderColor: colors.border },
    modalPrice: { fontSize: 30, fontWeight: "900", color: colors.foreground, marginTop: 4 },
    modalPriceDiscount: { fontSize: 30, fontWeight: "900", color: colors.primary },
    priceWasLarge: { fontSize: 15, fontWeight: "700", color: colors.mutedForeground, textDecorationLine: "line-through" },
    savePill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, marginTop: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: "#ECFDF5" },
    savePillText: { fontSize: 12, fontWeight: "700", color: colors.green },
    purchaseNote: { marginTop: 12, fontSize: 13, lineHeight: 19, color: colors.textSecondary },
    enrollBtnFull: { marginTop: 16, height: 50, borderRadius: 14, backgroundColor: colors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, ...shadows.sm },
    enrollBtnFullText: { color: colors.white, fontSize: 15, fontWeight: "800" },
    secureRow: { marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
    secureText: { fontSize: 12, color: colors.mutedForeground, fontWeight: "600" },
    footerNote: { textAlign: "center", fontSize: 12, color: colors.mutedForeground, marginTop: 6, marginBottom: 8 },
  });
