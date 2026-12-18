import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  useAudioPlayer,
  useAudioPlayerStatus,
  setAudioModeAsync,
} from "expo-audio";
import Slider from "@react-native-community/slider";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ThemePalette } from "@/constants/theme";
import { useTheme, useThemedStyles } from "@/context/ThemeContext";

const RATES = [0.5, 1, 1.25, 1.5, 2];

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/**
 * Full-featured audio player for course lecture audio. expo-audio ships no
 * view, so the controls (play/pause, scrub, ±15s, speed, loop, lock-screen
 * controls) are built on top of `useAudioPlayer` + `useAudioPlayerStatus`.
 */
export default function AudioPlayerScreen() {
  const { colors, gradients } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();

  const params = useLocalSearchParams<{
    url: string;
    headers?: string;
    fileName?: string;
    courseName?: string;
  }>();

  const url = params.url;
  const fileName = params.fileName || "Course audio";
  const courseName = params.courseName || "";

  const headers = useMemo(() => {
    if (!params.headers) return undefined;
    try {
      const parsed = JSON.parse(params.headers) as unknown;
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, string>)
        : undefined;
    } catch {
      return undefined;
    }
  }, [params.headers]);

  const source = useMemo(
    () => (headers ? { uri: url, headers } : url),
    [url, headers]
  );

  const player = useAudioPlayer(url ? source : null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);

  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: false,
      interruptionMode: "doNotMix",
    });
  }, []);

  // Keep the system lock-screen / notification controls in sync with playback.
  useEffect(() => {
    player.setActiveForLockScreen(status.playing, {
      title: fileName,
      artist: courseName || "Crash Course",
    });
  }, [player, status.playing, fileName, courseName]);

  if (!url) {
    return (
      <View style={[styles.flex, { paddingTop: insets.top }]}>
        <View style={styles.center}>
          <Ionicons name="musical-notes-outline" size={40} color={colors.mutedForeground} />
          <Text style={styles.errorTitle}>No audio to play</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => router.back()}>
            <Text style={styles.retryText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const duration = status.duration > 0 ? status.duration : 0;
  const currentTime = drag ?? status.currentTime ?? 0;
  const canSeek = duration > 0;

  const togglePlay = () => {
    if (status.playing) player.pause();
    else player.play();
  };

  const skip = (seconds: number) => {
    const target = Math.min(Math.max(0, (status.currentTime || 0) + seconds), duration || Infinity);
    player.seekTo(target);
  };

  const changeRate = (r: number) => {
    player.playbackRate = r;
    setRate(r);
  };

  const toggleLoop = () => {
    const next = !loop;
    player.loop = next;
    setLoop(next);
  };

  return (
    <View style={styles.flex}>
      <LinearGradient
        colors={gradients.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={[styles.header, { paddingTop: insets.top + 8 }]}
      >
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={18} color={colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Audio Lecture
        </Text>
        <View style={styles.headerSpacer} />
      </LinearGradient>

      <View style={styles.body}>
        <View style={styles.artWrap}>
          <LinearGradient
            colors={gradients.header}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.art}
          >
            <Ionicons
              name={status.isBuffering && !status.playing ? "hourglass-outline" : "musical-notes"}
              size={54}
              color={colors.white}
            />
          </LinearGradient>
        </View>

        <Text style={styles.title} numberOfLines={2}>
          {fileName}
        </Text>
        {courseName ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {courseName}
          </Text>
        ) : null}

        {status.error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={16} color={colors.warningText} />
            <Text style={styles.errorText}>{status.error}</Text>
          </View>
        ) : null}

        <View style={styles.sliderRow}>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={Math.max(1, duration)}
            value={canSeek ? Math.min(currentTime, duration) : 0}
            disabled={!canSeek}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.primary}
            onSlidingStart={() => setDrag(currentTime)}
            onValueChange={(v) => setDrag(v)}
            onSlidingComplete={(v) => {
              player.seekTo(v);
              setDrag(null);
            }}
          />
        </View>
        <View style={styles.timeRow}>
          <Text style={styles.timeText}>{formatTime(currentTime)}</Text>
          <Text style={styles.timeText}>
            {status.isBuffering ? "Buffering…" : formatTime(duration)}
          </Text>
        </View>

        <View style={styles.controls}>
          <TouchableOpacity style={styles.sideButton} onPress={toggleLoop} activeOpacity={0.8}>
            <Ionicons
              name={loop ? "repeat" : "repeat-outline"}
              size={22}
              color={loop ? colors.primary : colors.mutedForeground}
            />
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipButton} onPress={() => skip(-15)} activeOpacity={0.8}>
            <Ionicons name="play-back" size={20} color={colors.foreground} />
            <Text style={styles.skipLabel}>15</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.playButton} onPress={togglePlay} activeOpacity={0.85}>
            {status.isBuffering && !status.playing ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Ionicons
                name={status.playing ? "pause" : "play"}
                size={30}
                color={colors.white}
              />
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipButton} onPress={() => skip(15)} activeOpacity={0.8}>
            <Ionicons name="play-forward" size={20} color={colors.foreground} />
            <Text style={styles.skipLabel}>15</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.sideButton}
            onPress={() => player.seekTo(0)}
            activeOpacity={0.8}
            disabled={!canSeek}
          >
            <Ionicons name="refresh-outline" size={22} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>

        <View style={styles.rateRow}>
          {RATES.map((r) => {
            const active = rate === r;
            return (
              <TouchableOpacity
                key={r}
                style={[styles.rateChip, active && styles.rateChipActive]}
                onPress={() => changeRate(r)}
                activeOpacity={0.85}
              >
                <Text style={[styles.rateText, active && styles.rateTextActive]}>
                  {r}x
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const makeStyles = ({ colors }: ThemePalette) => StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    color: colors.white,
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center",
  },
  headerSpacer: {
    width: 36,
  },
  body: {
    flex: 1,
    alignItems: "center",
    padding: 24,
  },
  artWrap: {
    marginTop: 12,
    marginBottom: 20,
  },
  art: {
    width: 160,
    height: 160,
    borderRadius: 80,
    alignItems: "center",
    justifyContent: "center",
    ...{ shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.foreground,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: colors.mutedForeground,
    marginTop: 4,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.warningSoftBg,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: colors.warningText,
  },
  sliderRow: {
    width: "100%",
    marginTop: 24,
  },
  slider: {
    width: "100%",
    height: 36,
  },
  timeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    marginTop: -2,
  },
  timeText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.mutedForeground,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
    marginTop: 18,
  },
  sideButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  skipButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.subtleBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  skipLabel: {
    position: "absolute",
    bottom: 12,
    fontSize: 8,
    fontWeight: "800",
    color: colors.mutedForeground,
  },
  playButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    ...{ shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  },
  rateRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 28,
  },
  rateChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  rateChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  rateText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.mutedForeground,
  },
  rateTextActive: {
    color: colors.white,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 12,
    backgroundColor: colors.background,
  },
  errorTitle: {
    color: colors.foreground,
    fontSize: 16,
    fontWeight: "800",
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "700",
  },
});
