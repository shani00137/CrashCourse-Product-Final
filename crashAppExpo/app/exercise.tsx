import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { radii, shadows, type ThemePalette } from "@/constants/theme";
import { medicalQuestions, allCourses } from "@/constants/data";
import { useApp, getEffectivePlanStatus } from "@/context/AppContext";
import { useTheme, useThemedStyles } from "@/context/ThemeContext";
import { ProgressBar } from "@/components/ProgressBar";
import { ScoreRing } from "@/components/ScoreRing";
import { HtmlText } from "@/components/HtmlText";
import { QuestionAiModal } from "@/components/QuestionAiModal";
import SwipeSheet from "@/components/SwipeSheet";
import ProctorViolationDialog from "@/components/ProctorViolationDialog";
import {
  takeExercise,
  getExerciseQuestionCount,
  getReadingTime,
  markExerciseComplete,
  blockAppUser,
  TakeQuestion,
} from "@/services/api";
import { useReadingTime } from "@/hooks/useReadingTime";
import ProctorMonitor from "@/components/ProctorMonitor";
import {
  readingPct,
  formatReadingTime,
  READING_TARGET_SECONDS,
} from "@/constants/readingTime";

const optionLabels = ["A", "B", "C", "D", "E", "F", "G", "H"];
const TRIAL_QUESTION_LIMIT = 10;

interface ExerciseQuestion {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

interface SavedProgress {
  current: number;
  answers: (number | null)[];
  checked: boolean;
  finished: boolean;
  questions: ExerciseQuestion[];
}

function mapRows(rows: TakeQuestion[]): ExerciseQuestion[] {
  return rows.map((r) => ({
    question: r.questionContent,
    options: r.options,
    correct: r.rightOption > 0 ? r.rightOption - 1 : 0,
    explanation:
      r.explanation ||
      "Check the course material and references for this topic to confirm the correct answer.",
  }));
}

const COUNT_CACHE_KEY = (courseId: number) => `exercise_qcount_${courseId}`;
const PROGRESS_KEY = (courseId: number, start: number, end: number) =>
  `exercise_progress_${courseId}_${start}_${end}`;

export default function ExerciseScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { courseId, courseName, start, end, trialLocked } = useLocalSearchParams<{
    courseId: string;
    courseName?: string;
    start?: string;
    end?: string;
    trialLocked?: string;
  }>();
  const course = allCourses.find((c) => c.id === Number(courseId)) || null;
  const { user, addTestResult, logout } = useApp();
  const planStatus = getEffectivePlanStatus(user);
  const isPaid = planStatus === "paid";
  const isTrial = planStatus === "trial";
  const noAccess = !isPaid && !isTrial;
  const aiAllowed = user?.isAIAllowed !== false;

  const cId = Number(courseId);
  const startN = Number(start || 0);
  const endN = Number(end || 0);
  const headerColor = course?.color || colors.primary;
  const headerCourseName = courseName || course?.title || "Medical Exercise";
  const forceTrialLockAll = isTrial && trialLocked === "1";
  const isQuestionLocked = (index: number) =>
    isTrial && (forceTrialLockAll || index >= TRIAL_QUESTION_LIMIT);

  // ── Anti-cheating watchdog ───────────────────────────────────────────────
  const [violation, setViolation] = useState(false);
  const handleViolation = useCallback(() => {
    setViolation(true);
    // Best-effort: immediately block the account server-side so the user
    // cannot log in again even if they force-quit the app.
    if (user?.appUserId) {
      void blockAppUser(user.appUserId);
    }
  }, [user?.appUserId]);

  const handleViolationAck = useCallback(() => {
    logout();
    router.replace("/login");
  }, [logout]);

  // ── Phase state ──────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<"count" | "exercise" | "loading-questions">("count");
  const [questionCount, setQuestionCount] = useState<number | null>(null);
  const [countError, setCountError] = useState("");

  // ── Exercise state ───────────────────────────────────────────────────────
  const [questions, setQuestions] = useState<ExerciseQuestion[]>([]);
  const [loadError, setLoadError] = useState("");
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [finished, setFinished] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [readSeconds, setReadSeconds] = useState(0);
  const [readLoaded, setReadLoaded] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);

  // ── Load question count on mount ─────────────────────────────────────────
  useEffect(() => {
    if (noAccess) return;
    let mounted = true;
    (async () => {
      if (cId <= 0) {
        if (mounted) {
          setQuestionCount(medicalQuestions.length);
          setCountError("");
        }
        return;
      }

      // Try cache first
      try {
        const cached = await AsyncStorage.getItem(COUNT_CACHE_KEY(cId));
        if (cached !== null && mounted) {
          setQuestionCount(Number(cached));
          setCountError("");
          return;
        }
      } catch {}

      // Fetch from API
      try {
        const result = await getExerciseQuestionCount(cId);
        if (mounted) {
          const count = result.questionCount;
          setQuestionCount(count);
          setCountError("");
          // Cache it
          try {
            await AsyncStorage.setItem(COUNT_CACHE_KEY(cId), String(count));
          } catch {}
        }
      } catch (e) {
        if (mounted) {
          setCountError(
            e instanceof Error ? e.message : "Unable to load question count."
          );
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [cId, noAccess]);

  // ── Load the user's reading time for this exercise ──────────────────────
  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!user?.appUserId || cId <= 0) return;
      try {
        const row = await getReadingTime(user.appUserId, cId, startN, endN);
        if (mounted && row) setReadSeconds(row.totalSeconds);
      } catch {
        // Reading time is a nice-to-have; ignore fetch failures.
      } finally {
        if (mounted) setReadLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [user?.appUserId, cId, startN, endN]);

  // ── Track active reading seconds and sync to the backend ────────────────
  const readingActive =
    (phase === "loading-questions" || phase === "exercise") && !finished;
  useReadingTime({
    appUserId: user?.appUserId,
    courseId: cId,
    start: startN,
    end: endN,
    active: readingActive,
  });

  // ── Fetch questions when exercise starts ─────────────────────────────────
  const fetchQuestions = useCallback(async () => {
    if (noAccess) return;
    setPhase("loading-questions");
    setLoadError("");
    try {
      let rows: TakeQuestion[];
      if (cId > 0 && startN > 0 && endN > 0) {
        rows = await takeExercise(startN, endN, cId);
      } else {
        // Fallback: use hardcoded questions
        rows = medicalQuestions.map((q, i) => ({
          questionId: i + 1,
          questionContent: q.question,
          rightOption: q.correct,
          options: q.options,
          explanation: q.explanation,
        }));
      }

      if (rows.length === 0) {
        setLoadError("No questions found for this exercise.");
        setPhase("count");
        return;
      }

      const qs = mapRows(rows);
      setQuestions(qs);
      setAnswers(qs.map(() => null));
      setCurrent(0);
      setSelected(null);
      setChecked(false);
      setFinished(false);
      setPhase("exercise");
      if (forceTrialLockAll) setShowPaywall(true);
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Unable to load questions."
      );
      setPhase("count");
    }
  }, [cId, startN, endN, noAccess]);

  const resumeFromSaved = useCallback(
    async (saved: SavedProgress) => {
      if (noAccess) return;
      setPhase("loading-questions");
      setLoadError("");
      let qs = saved.questions;
      try {
        if (cId > 0 && startN > 0 && endN > 0) {
          const rows = await takeExercise(startN, endN, cId);
          if (rows.length > 0) qs = mapRows(rows);
        }
      } catch {
        // Keep using the saved questions if the API is unreachable.
      }

      const restoredAnswers: (number | null)[] = qs.map(
        (_, i) => saved.answers[i] ?? null
      );
      const maxIdx = isTrial && !forceTrialLockAll
        ? Math.min(qs.length, TRIAL_QUESTION_LIMIT) - 1
        : qs.length - 1;
      const restoreIdx = Math.min(Math.max(saved.current, 0), Math.max(maxIdx, 0));

      setQuestions(qs);
      setAnswers(restoredAnswers);
      setCurrent(restoreIdx);
      setSelected(forceTrialLockAll ? null : (restoredAnswers[restoreIdx] ?? null));
      setChecked(forceTrialLockAll ? false : (saved.checked && restoredAnswers[restoreIdx] !== null));
      setFinished(saved.finished);
      setPhase("exercise");
      if (forceTrialLockAll) setShowPaywall(true);
    },
    [cId, startN, endN, noAccess]
  );

  // ── Auto-resume a saved exercise when reopening ──────────────────────────
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (cId <= 0) return;
        const raw = await AsyncStorage.getItem(PROGRESS_KEY(cId, startN, endN));
        if (!raw || !mounted) return;
        const saved = JSON.parse(raw) as SavedProgress;
        if (
          !saved ||
          !Array.isArray(saved.answers) ||
          !Array.isArray(saved.questions) ||
          saved.questions.length === 0
        ) {
          return;
        }
        await resumeFromSaved(saved);
      } catch {}
    })();
    return () => {
      mounted = false;
    };
  }, [cId, startN, endN, resumeFromSaved]);

  const totalQ = questions.length;

  const score = useMemo(
    () =>
      answers.reduce<number>(
        (sum, ans, i) => sum + (ans === questions[i]?.correct ? 1 : 0),
        0
      ),
    [answers, questions]
  );

  const sweepRef = useRef<ScrollView>(null);
  useEffect(() => {
    sweepRef.current?.scrollTo({
      x: Math.max(0, current * 42 - 60),
      animated: true,
    });
  }, [current]);

  const handleCheck = () => {
    if (selected === null) return;
    setChecked(true);
    setAnswers((prev) => {
      const next = [...prev];
      next[current] = selected;
      return next;
    });
  };

  const handleNext = () => {
    if (isTrial && forceTrialLockAll) {
      if (current + 1 >= totalQ) return;
      const nextIdx = current + 1;
      setCurrent(nextIdx);
      setSelected(null);
      setChecked(false);
      return;
    }
    if (isTrial && current + 1 >= TRIAL_QUESTION_LIMIT && current + 1 < totalQ) {
      setShowPaywall(true);
      return;
    }
    if (current + 1 >= totalQ) {
      setFinished(true);
      return;
    }
    const nextIdx = current + 1;
    setCurrent(nextIdx);
    setSelected(answers[nextIdx] ?? null);
    setChecked(answers[nextIdx] !== null && answers[nextIdx] !== undefined);
  };

  const jumpTo = (i: number) => {
    if (i === current) return;
    if (isTrial && !forceTrialLockAll && i >= TRIAL_QUESTION_LIMIT) return;
    setCurrent(i);
    setSelected(answers[i] ?? null);
    setChecked(answers[i] !== null && answers[i] !== undefined);
  };

  // ── Persist progress so reopening resumes at the last question ──────────
  useEffect(() => {
    if (phase !== "exercise") return;
    AsyncStorage.setItem(
      PROGRESS_KEY(cId, startN, endN),
      JSON.stringify({ current, answers, checked, finished, questions })
    ).catch(() => {});
  }, [phase, cId, startN, endN, current, answers, checked, finished, questions]);

  const handleComplete = () => {
    addTestResult({ name: headerCourseName, score, total: totalQ });
    // Record the completion server-side so it counts towards the user's KPI.
    if (user?.appUserId && cId > 0 && startN > 0 && endN > 0) {
      void markExerciseComplete({
        appUserId: user.appUserId,
        courseId: cId,
        exerciseStart: startN,
        exerciseEnd: endN,
        questions: totalQ,
        rightQuestions: score,
      });
    }
    AsyncStorage.removeItem(PROGRESS_KEY(cId, startN, endN)).catch(() => {});
    router.replace("/(tabs)/dashboard");
  };

  // ── Payment required screen (pending / expired / blocked) ────────────────
  if (noAccess) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background }]}>
        <LinearGradient
          colors={[headerColor, headerColor + "CC"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <View style={styles.headerTopRow}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.back()}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={18} color={colors.white} />
            </TouchableOpacity>
            <View style={styles.headerTitleBlock}>
              <Text style={styles.headerCourseTitle}>{headerCourseName}</Text>
              <Text style={styles.headerQuestionCount}>Access locked</Text>
            </View>
          </View>
        </LinearGradient>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 28 }}>
          <View style={styles.countIconCircle}>
            <Ionicons name="lock-closed" size={48} color={headerColor} />
          </View>
          <Text style={styles.countTitle}>
            {planStatus === "pending" ? "Payment Required" : planStatus === "expired" ? "Plan Expired" : "Subscription Inactive"}
          </Text>
          <Text style={[styles.countSubtitle, { textAlign: "center", marginBottom: 24 }]}>
            {planStatus === "pending"
              ? "Exercises unlock as soon as Stripe confirms your payment. Complete your checkout to start studying."
              : planStatus === "expired"
                ? "Your subscription has expired. Renew with Pro to continue this exercise."
                : "An active subscription is required to access exercises."}
          </Text>
          {planStatus !== "blocked" && (
            <TouchableOpacity
              style={styles.blurUpgradeButton}
              onPress={() =>
                router.push({
                  pathname: "/upgrade",
                  params: cId > 0 ? { courseId: String(cId), courseName: headerCourseName } : {},
                })
              }
              activeOpacity={0.9}
            >
              <Ionicons name="sparkles" size={16} color={colors.white} />
              <Text style={styles.blurUpgradeText}>
                {planStatus === "pending" ? "Complete Payment" : "Renew Pro"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  // ── Count screen ─────────────────────────────────────────────────────────
  if (phase === "count" || phase === "loading-questions") {
    const isLoadingQs = phase === "loading-questions";
    return (
      <SwipeSheet
        onClose={() => router.back()}
        style={styles.modalScreen}
        handle={
          <LinearGradient
            colors={[headerColor, headerColor + "CC"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.header}
          >
            <View style={styles.headerTopRow}>
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => router.back()}
                activeOpacity={0.8}
              >
                <Ionicons name="arrow-back" size={18} color={colors.white} />
              </TouchableOpacity>
              <View style={styles.headerTitleBlock}>
                <Text style={styles.headerCourseTitle}>{headerCourseName}</Text>
                <Text style={styles.headerQuestionCount}>Exercise</Text>
              </View>
            </View>
          </LinearGradient>
        }
      >
        <View style={styles.flex}>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.countContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Icon */}
          <View style={styles.countIconCircle}>
            <Ionicons name="document-text-outline" size={52} color={headerColor} />
          </View>

          <Text style={styles.countTitle}>Exercise Questions</Text>
          <Text style={styles.countSubtitle}>{headerCourseName}</Text>

          {/* Count card */}
          {questionCount !== null && !countError && (
            <View style={styles.countCard}>
              <Text style={styles.countNumber}>{questionCount}</Text>
              <Text style={styles.countLabel}>Total Questions Available</Text>
              <View style={styles.countDivider} />
              <Text style={styles.countDetail}>
                Start from Q{startN || 1} → Q{endN || questionCount}
              </Text>
            </View>
          )}

          {/* Reading progress */}
          {user?.appUserId && readLoaded && (
            <View style={styles.readingCard}>
              <View style={styles.readingHeaderRow}>
                <Ionicons name="time-outline" size={18} color={colors.primary} />
                <Text style={styles.readingTitle}>Reading Progress</Text>
              </View>
              <View style={styles.readingBarRow}>
                <View style={styles.readingBarTrack}>
                  <View
                    style={[
                      styles.readingBarFill,
                      { width: `${readingPct(readSeconds)}%` },
                    ]}
                  />
                </View>
                <Text style={styles.readingTimeText}>
                  {formatReadingTime(readSeconds)}
                </Text>
              </View>
              <Text style={styles.readingTargetText}>
                Target: {Math.round(READING_TARGET_SECONDS / 60)} minutes of
                study for this exercise
              </Text>
            </View>
          )}

          {/* Loading */}
          {questionCount === null && !countError && (
            <View style={styles.countLoadingRow}>
              <ActivityIndicator color={colors.primary} size="small" />
              <Text style={styles.loadingText}>Loading question count...</Text>
            </View>
          )}

          {/* Error */}
          {countError ? (
            <View style={styles.countErrorBox}>
              <Ionicons name="alert-circle-outline" size={24} color={colors.primary} />
              <Text style={styles.countErrorText}>{countError}</Text>
            </View>
          ) : null}

          {/* Load error from phase 2 */}
          {loadError ? (
            <View style={styles.countErrorBox}>
              <Ionicons name="alert-circle-outline" size={24} color={colors.primary} />
              <Text style={styles.countErrorText}>{loadError}</Text>
            </View>
          ) : null}
        </ScrollView>

        {/* Start button */}
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={[
              styles.ctaButton,
              (isLoadingQs || questionCount === null || questionCount === 0)
                ? { backgroundColor: colors.borderStrong }
                : { backgroundColor: colors.primary, ...shadows.md },
            ]}
            onPress={fetchQuestions}
            disabled={isLoadingQs || questionCount === null || questionCount === 0}
            activeOpacity={0.9}
          >
            {isLoadingQs ? (
              <>
                <ActivityIndicator color={colors.white} size="small" />
                <Text style={styles.ctaButtonText}>Loading...</Text>
              </>
            ) : (
              <>
                <Ionicons name="play" size={18} color={colors.white} />
                <Text style={styles.ctaButtonText}>Start Exercise</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
        </View>
      </SwipeSheet>
    );
  }

  // ── Results ──────────────────────────────────────────────────────────────
  if (finished) {
const pct = Math.round((score / totalQ) * 100);
      const passed = pct >= 70;
      return (
        <SwipeSheet onClose={() => router.back()} style={styles.modalScreen}>
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.resultsContent}
            showsVerticalScrollIndicator={false}
          >
        <View
          style={[
            styles.resultIconCircle,
            { backgroundColor: passed ? colors.successBg : colors.redLight },
          ]}
        >
          <Ionicons
            name={passed ? "checkmark-circle" : "close-circle"}
            size={52}
            color={passed ? "#16A34A" : colors.primary}
          />
        </View>

        <Text style={styles.resultTitle}>
          {passed ? "Excellent Work!" : "Keep Studying!"}
        </Text>
        <Text style={styles.resultSubtitle}>
          {headerCourseName} · {score} of {totalQ} correct
        </Text>

        <ScoreRing pct={pct} color={passed ? colors.green : colors.primary} />

        <View style={styles.resultStatsRow}>
          <View style={styles.resultStatCard}>
            <Text style={[styles.resultStatValue, { color: "#16A34A" }]}>
              {score}
            </Text>
            <Text style={styles.resultStatLabel}>Correct</Text>
          </View>
          <View style={styles.resultStatCard}>
            <Text style={[styles.resultStatValue, { color: colors.primary }]}>
              {totalQ - score}
            </Text>
            <Text style={styles.resultStatLabel}>Incorrect</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={handleComplete}
          activeOpacity={0.9}
        >
          <Text style={styles.primaryButtonText}>Back to Dashboard</Text>
          </TouchableOpacity>
        </ScrollView>
      </SwipeSheet>
    );
  }

  // ── Question ─────────────────────────────────────────────────────────────
  const q = questions[current];
  const progress =
    totalQ > 0 ? ((current + (checked ? 1 : 0)) / totalQ) * 100 : 0;

  return (
    <SwipeSheet
      onClose={() => router.back()}
      style={styles.modalScreen}
      handle={
        <LinearGradient
          colors={[headerColor, headerColor + "CC"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <View style={styles.headerTopRow}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.back()}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={18} color={colors.white} />
            </TouchableOpacity>
            <View style={styles.headerTitleBlock}>
              <Text style={styles.headerCourseTitle}>{headerCourseName}</Text>
              <Text style={styles.headerQuestionCount}>
                Question {current + 1} of {totalQ}
              </Text>
            </View>
            <View style={styles.practiceBadge}>
              <Ionicons
                name="time-outline"
                size={13}
                color="rgba(255,255,255,0.8)"
              />
              <Text style={styles.practiceText}>Practice</Text>
            </View>
          </View>
          <ProgressBar
            progress={progress}
            color={colors.white}
            bgColor="rgba(255,255,255,0.2)"
            height={8}
          />
        </LinearGradient>
      }
    >
      <View style={styles.flex}>
        <ProctorMonitor
          active={phase === "exercise" && !finished}
          onViolation={handleViolation}
          questionNumber={current + 1}
        />

      {/* Question sweep */}
      <View style={styles.sweepWrap}>
        <ScrollView
          ref={sweepRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sweepRow}
        >
          {questions.map((_, i) => {
            const answered = answers[i] !== null && answers[i] !== undefined;
            const isRight = answered && answers[i] === questions[i].correct;
            const isCurrent = i === current;
            const locked = isQuestionLocked(i);
            return (
              <TouchableOpacity
                key={i}
                style={[
                  styles.sweepChip,
                  answered
                    ? isRight
                      ? styles.sweepChipRight
                      : styles.sweepChipWrong
                    : styles.sweepChipTodo,
                  isCurrent && styles.sweepChipCurrent,
                  locked && styles.sweepChipLocked,
                ]}
                onPress={() => jumpTo(i)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.sweepChipText,
                    answered
                      ? isRight
                        ? styles.sweepChipTextRight
                        : styles.sweepChipTextWrong
                      : styles.sweepChipTextTodo,
                    isCurrent && styles.sweepChipTextCurrent,
                    locked && styles.sweepChipTextLocked,
                  ]}
                >
                  {i + 1}
                </Text>
                {locked && (
                  <Ionicons
                    name="lock-closed"
                    size={8}
                    color={colors.mutedForeground}
                    style={styles.sweepLockIcon}
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* AI Tutor popup (read-only) */}
      <QuestionAiModal
        visible={aiOpen && isPaid}
        questionText={q.question}
        options={q.options}
        correct={q.correct}
        questionNumber={current + 1}
        onClose={() => setAiOpen(false)}
      />

      {/* Phone-detected violation dialog */}
      <ProctorViolationDialog
        visible={violation}
        onAcknowledge={handleViolationAck}
      />

      {/* Question body */}
      <View style={styles.questionBodyWrap}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.questionContent}
          showsVerticalScrollIndicator={false}
        >
        {/* Question card */}
        <View style={styles.questionCard}>
          <View style={styles.questionLabelRow}>
            <View style={styles.questionLabelGroup}>
              <Ionicons name="locate" size={14} color={headerColor} />
              <Text style={[styles.questionLabel, { color: headerColor }]}>
                Question {current + 1}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.aiButton, (!isPaid || !aiAllowed) && styles.aiButtonLocked]}
              onPress={() =>
                !isPaid
                  ? Alert.alert(
                      "Premium feature",
                      isTrial
                        ? "AI question explanations are available after upgrading from the trial."
                        : "AI question explanations require an active Pro subscription."
                    )
                  : aiAllowed
                    ? setAiOpen(true)
                    : Alert.alert(
                        "AI Access Restricted",
                        "You are not allowed to use AI. Please contact the administrator."
                      )
              }
              activeOpacity={0.85}
            >
              <Ionicons
                name={!isPaid || !aiAllowed ? "lock-closed" : "sparkles"}
                size={14}
                color={!isPaid || !aiAllowed ? colors.textSecondary : colors.brown}
              />
              <Text
                style={[
                  styles.aiButtonText,
                  (!isPaid || !aiAllowed) && styles.aiButtonTextLocked,
                ]}
              >
                Ask AI
              </Text>
            </TouchableOpacity>
          </View>
          <HtmlText
            html={q.question}
            fontSize={16}
            color={colors.foreground}
            style={styles.questionHtml}
          />
        </View>

        {/* Options */}
        <View style={styles.optionsContainer}>
          {q.options.map((opt, idx) => {
            let state: "default" | "selected" | "correct" | "wrong" =
              "default";
            if (checked) {
              if (idx === q.correct) state = "correct";
              else if (idx === selected) state = "wrong";
            } else if (idx === selected) {
              state = "selected";
            }

            const s = {
              default: {
                bg: colors.card,
                border: colors.border,
                text: colors.foreground,
                badge: colors.textSecondary,
                badgeBg: colors.muted,
              },
              selected: {
                bg: colors.redLight,
                border: colors.primary,
                text: colors.foreground,
                badge: colors.primary,
                badgeBg: colors.pinkTint,
              },
              correct: {
                bg: colors.successBg,
                border: "#22C55E",
                text: colors.green,
                badge: colors.green,
                badgeBg: colors.successTint,
              },
              wrong: {
                bg: colors.redLight,
                border: "#F87171",
                text: colors.redDeepText,
                badge: colors.red,
                badgeBg: colors.redTint,
              },
            }[state];

            return (
              <TouchableOpacity
                key={idx}
                style={[
                  styles.optionRow,
                  { backgroundColor: s.bg, borderColor: s.border },
                ]}
                onPress={() => !checked && setSelected(idx)}
                activeOpacity={checked ? 1 : 0.9}
              >
                <View
                  style={[
                    styles.optionBadge,
                    { backgroundColor: s.badgeBg },
                  ]}
                >
                  <Text
                    style={[
                      styles.optionBadgeText,
                      { color: s.badge },
                    ]}
                  >
                    {state === "correct"
                      ? "✓"
                      : state === "wrong"
                        ? "✗"
                        : optionLabels[idx]}
                  </Text>
                </View>
                <Text style={[styles.optionText, { color: s.text }]}>
                  {opt}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Explanation */}
        {checked && (
          <View
            style={[
              styles.explanationBox,
              {
                backgroundColor:
                  selected === q.correct ? colors.successBg : colors.warningSoftBg,
                borderColor:
                  selected === q.correct ? colors.successBorder : colors.warningSoftBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.explanationTitle,
                {
                  color:
                    selected === q.correct ? colors.green : colors.brown,
                },
              ]}
            >
              {selected === q.correct
                ? "✓ Correct — Explanation"
                : "✗ Incorrect — Explanation"}
            </Text>
            <HtmlText
              html={q.explanation}
              fontSize={13}
              color={selected === q.correct ? colors.green : colors.warningText}
              style={styles.explanationHtml}
            />
          </View>
        )}
        </ScrollView>

        {isTrial && (showPaywall || forceTrialLockAll) && (
          <View style={styles.blurOverlay} pointerEvents="auto">
            <View style={styles.blurFakeContent}>
              <View style={styles.blurFakeLineLong} />
              <View style={styles.blurFakeLineMid} />
              <View style={styles.blurFakeLineShort} />
              <View style={styles.blurFakeOption} />
              <View style={styles.blurFakeOption} />
              <View style={styles.blurFakeOption} />
              <View style={styles.blurFakeOption} />
            </View>
            <View style={styles.blurSheet}>
              <View style={styles.blurIconWrap}>
                <Ionicons name="lock-closed" size={28} color={colors.white} />
              </View>
              <Text style={styles.blurTitle}>Pro questions are locked</Text>
              <Text style={styles.blurSubtitle}>
                {forceTrialLockAll
                  ? "This exercise is locked on the 5-day trial. All questions and options are blurred. Buy Pro to unlock all exercises and questions."
                  : `You’ve used your ${TRIAL_QUESTION_LIMIT} free trial questions. The remaining ${Math.max(totalQ - TRIAL_QUESTION_LIMIT, 0)} questions and options are blurred. Buy Pro to continue.`}
              </Text>
              {!forceTrialLockAll && (
                <>
                  <View style={styles.blurProgressTrack}>
                    <View style={styles.blurProgressFill} />
                  </View>
                  <Text style={styles.blurProgressText}>
                    {TRIAL_QUESTION_LIMIT} of {totalQ} questions unlocked
                  </Text>
                </>
              )}
              <TouchableOpacity
                style={styles.blurUpgradeButton}
                onPress={() => router.push("/upgrade")}
                activeOpacity={0.9}
              >
                <Ionicons name="sparkles" size={16} color={colors.white} />
                <Text style={styles.blurUpgradeText}>Buy Pro Plan</Text>
              </TouchableOpacity>
              {!forceTrialLockAll && (
                <TouchableOpacity onPress={() => setShowPaywall(false)} activeOpacity={0.8}>
                  <Text style={styles.blurFootnote}>Back to trial questions</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      </View>

      {/* Bottom CTA */}
      <View style={styles.bottomBar}>
        {forceTrialLockAll ? (
          <View style={styles.lockedBottomRow}>
            <TouchableOpacity
              style={[styles.ctaButton, styles.nextButton, { flex: 1, backgroundColor: colors.borderStrong }]}
              onPress={handleNext}
              activeOpacity={0.9}
              disabled={current + 1 >= totalQ}
            >
              <Text style={styles.ctaButtonText}>Next (Locked)</Text>
              <Ionicons name="chevron-forward" size={20} color={colors.white} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.ctaButton, styles.upgradeCtaButton, { flex: 1.2 }]}
              onPress={() => router.push("/upgrade")}
              activeOpacity={0.9}
            >
              <Ionicons name="lock-closed" size={18} color={colors.white} />
              <Text style={styles.ctaButtonText}>Buy Pro</Text>
            </TouchableOpacity>
          </View>
        ) : !checked ? (
          <TouchableOpacity
            style={[
              styles.ctaButton,
              {
                backgroundColor:
                  selected !== null ? colors.primary : colors.borderStrong,
                ...(selected !== null ? shadows.md : {}),
              },
            ]}
            onPress={handleCheck}
            disabled={selected === null}
            activeOpacity={0.9}
          >
            <Text style={styles.ctaButtonText}>Check Answer</Text>
          </TouchableOpacity>
        ) : isTrial && current + 1 >= Math.min(TRIAL_QUESTION_LIMIT, totalQ) && totalQ > TRIAL_QUESTION_LIMIT ? (
          <TouchableOpacity
            style={[styles.ctaButton, styles.upgradeCtaButton]}
            onPress={() => setShowPaywall(true)}
            activeOpacity={0.9}
          >
            <Ionicons name="lock-closed" size={18} color={colors.white} />
            <Text style={styles.ctaButtonText}>Unlock remaining questions</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.ctaButton, styles.nextButton]}
            onPress={handleNext}
            activeOpacity={0.9}
          >
            <Text style={styles.ctaButtonText}>
              {current + 1 >= totalQ ? "See Results" : "Next Question"}
            </Text>
            <Ionicons name="chevron-forward" size={20} color={colors.white} />
          </TouchableOpacity>
        )}
      </View>
      </View>
    </SwipeSheet>
  );
}

const makeStyles = ({ colors }: ThemePalette) => StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
modalScreen: {
    flex: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    overflow: "hidden",
    ...shadows.lg,
  },
  flexCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
    padding: 32,
    gap: 12,
  },
  loadingText: {
    color: colors.mutedForeground,
    fontSize: 14,
    textAlign: "center",
  },
  errorTitle: {
    color: colors.foreground,
    fontSize: 16,
    fontWeight: "700",
  },
  retryButton: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingHorizontal: 24,
    paddingVertical: 14,
    marginTop: 8,
    ...shadows.md,
  },
  retryText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
  },
  // ── Question sweep ───────────────────────────────────────────────────────
  sweepWrap: {
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 4,
  },
  sweepRow: {
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sweepChip: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  sweepChipTodo: {
    backgroundColor: colors.muted,
    borderColor: colors.border,
  },
  sweepChipRight: {
    backgroundColor: colors.successTint,
    borderColor: "#22C55E",
  },
  sweepChipWrong: {
    backgroundColor: colors.redTint,
    borderColor: "#F87171",
  },
  sweepChipCurrent: {
    borderColor: colors.primary,
  },
  sweepChipLocked: {
    backgroundColor: colors.muted,
    borderColor: colors.border,
    opacity: 0.55,
  },
  sweepChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  sweepChipTextLocked: {
    color: colors.mutedForeground,
    fontSize: 10,
  },
  sweepLockIcon: {
    position: "absolute",
    bottom: -2,
    right: -2,
  },
  sweepChipTextTodo: {
    color: colors.textMuted,
  },
  sweepChipTextRight: {
    color: colors.green,
  },
  sweepChipTextWrong: {
    color: colors.redDeeperText,
  },
  sweepChipTextCurrent: {
    color: colors.primary,
  },
  header: {
    paddingTop: 64,
    paddingBottom: 16,
    paddingHorizontal: 20,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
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
  },
  headerTitleBlock: {
    flex: 1,
  },
  headerCourseTitle: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
  },
  headerQuestionCount: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
    marginTop: 2,
  },
  practiceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  practiceText: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 12,
  },
  // ── Count screen styles ────────────────────────────────────────────────
  countContent: {
    flexGrow: 1,
    alignItems: "center",
    padding: 24,
    paddingTop: 32,
  },
  countIconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.muted,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  countTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.foreground,
    marginBottom: 4,
  },
  countSubtitle: {
    fontSize: 14,
    color: colors.mutedForeground,
    marginBottom: 28,
  },
  countCard: {
    width: "100%",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 28,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    ...shadows.sm,
  },
  countNumber: {
    fontSize: 52,
    fontWeight: "800",
    color: colors.primary,
    lineHeight: 60,
  },
  countLabel: {
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 4,
    marginBottom: 16,
  },
  countDivider: {
    width: "100%",
    height: 1,
    backgroundColor: colors.border,
    marginBottom: 16,
  },
  countDetail: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.foreground,
  },
  readingCard: {
    width: "100%",
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  readingHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  readingTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.foreground,
  },
  readingBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  readingBarTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.muted,
    overflow: "hidden",
  },
  readingBarFill: {
    height: "100%",
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  readingTimeText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
  },
  readingTargetText: {
    fontSize: 12,
    color: colors.mutedForeground,
    marginTop: 8,
  },
  countLoadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 20,
  },
  countErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.warningSoftBg,
    borderRadius: radii.lg,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.warningSoftBorder,
    width: "100%",
  },
  countErrorText: {
    flex: 1,
    fontSize: 13,
    color: colors.warningText,
    lineHeight: 18,
  },
  // ── Exercise styles ────────────────────────────────────────────────────
  questionBodyWrap: {
    flex: 1,
    position: "relative",
  },
  questionContent: {
    padding: 20,
    paddingBottom: 100,
  },
  blurOverlay: {
    position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(245,241,236,0.88)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  blurFakeContent: {
    position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0,
    padding: 24,
    gap: 14,
    opacity: 0.35,
  },
  blurFakeLineLong: {
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.borderStrong,
    width: "92%",
    marginTop: 8,
  },
  blurFakeLineMid: {
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.borderStrong,
    width: "78%",
  },
  blurFakeLineShort: {
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.borderStrong,
    width: "55%",
    marginBottom: 10,
  },
  blurFakeOption: {
    height: 54,
    borderRadius: radii.md,
    backgroundColor: colors.border,
    width: "100%",
  },
  blurSheet: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.lg,
  },
  blurIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  blurTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.foreground,
    textAlign: "center",
    marginBottom: 8,
  },
  blurSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.mutedForeground,
    textAlign: "center",
    marginBottom: 16,
  },
  blurProgressTrack: {
    width: "100%",
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.muted,
    overflow: "hidden",
    marginBottom: 8,
  },
  blurProgressFill: {
    width: "20%",
    height: "100%",
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  blurProgressText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textSecondary,
    marginBottom: 18,
  },
  blurUpgradeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    paddingVertical: 14,
    paddingHorizontal: 22,
    width: "100%",
    ...shadows.md,
  },
  blurUpgradeText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
  },
  blurFootnote: {
    marginTop: 10,
    fontSize: 11,
    color: colors.mutedForeground,
  },
  upgradeCtaButton: {
    backgroundColor: colors.primary,
    gap: 8,
    ...shadows.md,
  },
  lockedBottomRow: {
    flexDirection: "row",
    gap: 10,
  },
  questionCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  questionLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  questionLabelGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  aiButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.warningSoftBg,
    borderWidth: 1,
    borderColor: colors.warningSoftBorder,
    borderRadius: radii.round,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  aiButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.brown,
  },
  aiButtonLocked: {
    backgroundColor: colors.muted,
    borderColor: colors.border,
  },
  aiButtonTextLocked: {
    color: colors.textSecondary,
  },
  questionLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  questionText: {
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 25,
    color: colors.foreground,
    textAlign: "left",
  },
  questionHtml: {
    minHeight: 25,
  },
  optionsContainer: {
    gap: 12,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    borderRadius: radii.lg,
    padding: 16,
    borderWidth: 2,
  },
  optionBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  optionBadgeText: {
    fontWeight: "700",
    fontSize: 13,
  },
  optionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 20,
    textAlign: "left",
  },
  explanationBox: {
    marginTop: 16,
    borderRadius: radii.lg,
    padding: 16,
    borderWidth: 1,
  },
  explanationTitle: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 4,
  },
  explanationText: {
    fontSize: 13,
    lineHeight: 20,
  },
  explanationHtml: {
    minHeight: 20,
  },
  // ── Bottom bar ─────────────────────────────────────────────────────────
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  ctaButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 18,
    borderRadius: radii.lg,
  },
  nextButton: {
    backgroundColor: colors.greenSolid,
  },
  ctaButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  // ── Results ────────────────────────────────────────────────────────────
  resultsContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.background,
  },
  resultIconCircle: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  resultTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.foreground,
    marginBottom: 4,
  },
  resultSubtitle: {
    fontSize: 14,
    color: colors.mutedForeground,
    marginBottom: 24,
  },
  resultStatsRow: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
    marginTop: 24,
    marginBottom: 24,
  },
  resultStatCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  resultStatValue: {
    fontSize: 22,
    fontWeight: "700",
  },
  resultStatLabel: {
    fontSize: 12,
    color: colors.mutedForeground,
    marginTop: 2,
  },
  primaryButton: {
    width: "100%",
    paddingVertical: 18,
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
    alignItems: "center",
    ...shadows.md,
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
});
