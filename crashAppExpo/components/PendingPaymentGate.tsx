import { useEffect } from "react";
import { useRouter, useSegments } from "expo-router";
import { getEffectivePlanStatus, useApp } from "@/context/AppContext";

const ALLOWED_LEAVES = new Set([
  "upgrade",
  "login",
  "register",
  "home",
  "settings",
  "index",
  "",
]);

/**
 * Keeps users who registered for Pro/Buy Now without completing payment on the
 * payment screen. Trial users are exempt because planStatus is "trial", and
 * blocked users are handled by AccountBlockWatchdog instead.
 */
export default function PendingPaymentGate() {
  const router = useRouter();
  const segments = useSegments();
  const { user, userLoaded } = useApp();
  const leaf = segments.length > 0 ? segments[segments.length - 1] : "";

  useEffect(() => {
    if (!userLoaded || !user || user.isGuest || !user.appUserId) return;
    const status = getEffectivePlanStatus(user);
    if (status === "blocked") return;
    const mustPay =
      status === "pending" ||
      (user.isPaymentComplete === false && status !== "trial");
    if (!mustPay) return;
    if (ALLOWED_LEAVES.has(leaf)) return;

    router.replace({
      pathname: "/upgrade",
      params:
        user.courseId && user.courseId > 0
          ? { courseId: String(user.courseId), courseName: user.courseName || "" }
          : {},
    });
  }, [user, userLoaded, leaf, router]);

  return null;
}
