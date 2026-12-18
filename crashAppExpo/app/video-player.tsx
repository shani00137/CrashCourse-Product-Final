import React, { useMemo, useRef, useState } from "react";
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
import { useEvent } from "expo";
import { VideoView, useVideoPlayer } from "expo-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ThemePalette } from "@/constants/theme";
import { useTheme, useThemedStyles } from "@/context/ThemeContext";

/**
 * Full-screen course video player. Built on `expo-video` so the user gets the
 * platform's native controls (play/pause, scrubber, volume, fullscreen, AirPlay
 * / Picture-in-Picture) plus an expand button. The playable URL (usually a short
 * -lived presigned R2 link) and any auth headers are passed in from the courses
 * tab.
 */
export default function VideoPlayerScreen() {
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
  const fileName = params.fileName || "Course video";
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
    () =>
      headers
        ? { uri: url, headers, metadata: { title: fileName } }
        : url,
    [url, headers, fileName]
  );

  const videoRef = useRef<VideoView>(null);
  const [firstFrame, setFirstFrame] = useState(false);

  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.play();
  });

  const { status } = useEvent(player, "statusChange", { status: player.status });
  const failed = status === "error";
  const loading = !firstFrame && !failed && status !== "readyToPlay";

  if (!url) {
    return (
      <View style={[styles.flex, { paddingTop: insets.top }]}>
        <View style={styles.center}>
          <Ionicons name="videocam-off-outline" size={40} color={colors.mutedForeground} />
          <Text style={styles.errorTitle}>No video to play</Text>
          <TouchableOpacity style={styles.backTextButton} onPress={() => router.back()}>
            <Text style={styles.retryText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const retry = async () => {
    setFirstFrame(false);
    try {
      await player.replaceAsync(source);
      player.play();
    } catch {
      // stay in the failed state; the overlay keeps the retry option available
    }
  };

  return (
    <View style={styles.flex}>
      <LinearGradient
        colors={gradients.darkRedGrad}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { paddingTop: insets.top + 8 }]}
      >
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={18} color={colors.white} />
        </TouchableOpacity>
        <View style={styles.headerTextBlock}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {fileName}
          </Text>
          {courseName ? (
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {courseName}
            </Text>
          ) : null}
        </View>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => videoRef.current?.enterFullscreen()}
          activeOpacity={0.8}
        >
          <Ionicons name="expand-outline" size={18} color={colors.white} />
        </TouchableOpacity>
      </LinearGradient>

      <View style={styles.stage}>
        <VideoView
          ref={videoRef}
          player={player}
          style={styles.video}
          contentFit="contain"
          nativeControls
          allowsPictureInPicture
          fullscreenOptions={{ enable: true }}
          onFirstFrameRender={() => setFirstFrame(true)}
        />

        {loading && (
          <View style={styles.overlay} pointerEvents="none">
            <ActivityIndicator color={colors.white} size="large" />
            <Text style={styles.overlayText}>Loading video…</Text>
          </View>
        )}

        {failed && (
          <View style={styles.overlay}>
            <Ionicons name="cloud-offline-outline" size={40} color={colors.white} />
            <Text style={styles.overlayTitle}>Couldn't play this video</Text>
            <TouchableOpacity style={styles.retryButton} onPress={retry} activeOpacity={0.85}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const makeStyles = ({ colors }: ThemePalette) => StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: "#000000",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTextBlock: {
    flex: 1,
  },
  headerTitle: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
  },
  headerSubtitle: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 11,
    marginTop: 2,
  },
  stage: {
    flex: 1,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
  video: {
    width: "100%",
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  overlayText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
  },
  overlayTitle: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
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
  backTextButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
});
