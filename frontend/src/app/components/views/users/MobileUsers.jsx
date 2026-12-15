import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Lock, LockOpen, Trash2, Search, X, ChevronLeft, ChevronRight, AlertCircle, Users, RefreshCw, Eye, EyeOff, Check, Wand2, Zap, Ban, Sparkles, Gauge, Timer, Award, TrendingUp, BookOpen, ClipboardList, Target, MoreHorizontal, GraduationCap } from "lucide-react";
import { Avatar, Btn, BouncingDots, Card, ConfirmDialog, Input, Modal, SearchableSelect, StatusBadge } from "../../shared/ui";
import { getAppUsers, saveAppUser, deleteAppUser, resetAppUserPassword, resetAppUserDeviceId, getAppUserDetail, changeAppUserPlan, blockAppUser, unblockAppUser, changeAIAllowed, getUserKpi, getAppUserCourses, addAppUserCourse, deleteAppUserCourse } from "../../../../services/appUserService";
import { getActiveApplicants } from "../../../../services/applicantService";
import { getAllCourses } from "../../../../services/courseService";

const todayISO = () => new Date().toISOString().slice(0, 10);
/** 5400 seconds → "1h 30m" / "45m" / "<1m" */
const formatDuration = (totalSeconds) => {
  const s = Math.max(0, Number(totalSeconds) || 0);
  if (s < 60) return "<1m";
  const minutes = Math.floor(s / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};
const addYearsISO = (n) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + n);
  return d.toISOString().slice(0, 10);
};
const fmtISO = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Today + n days (local, so it never shifts a day at UTC boundaries). */
const addDaysISO = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return fmtISO(d);
};
/** base date + n years, falling back to today when base is invalid. */
const addYearsFromISO = (base, n) => {
  const d = parseDate(base) ?? new Date();
  d.setFullYear(d.getFullYear() + n);
  return fmtISO(d);
};
/** Trial ⇢ Pro presets: 5 free days vs. a full year. */
const PLAN_PRESETS = {
  trial: { label: "Trial", hint: "5 days free", color: "#F59E0B" },
  pro: { label: "Pro", hint: "1 year", color: "#16A34A" },
};
const parseDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((s || "").trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
};
/** Server rule: a plan window longer than 6 days is Pro, otherwise Trial. */
const planOf = (detail) => {
  const from = parseDate(String(detail?.registrationDate ?? "").slice(0, 10));
  const to = parseDate(String(detail?.expiryDate ?? "").slice(0, 10));
  if (!from || !to) return null;
  return (to.getTime() - from.getTime()) / 86400000 > 6 ? "pro" : "trial";
};

/** Single figure inside the User KPI modal. */
function KpiTile({ icon, label, value, sub, color = "#C41E3A" }) {
  return (
    <div className="rounded-xl border border-[rgba(0,0,0,0.07)] bg-[#F7FAFC] px-3 py-3">
      <span
        className="inline-flex items-center justify-center w-7 h-7 rounded-lg mb-2"
        style={{ backgroundColor: `${color}1F`, color }}
      >
        {icon}
      </span>
      <p className="text-lg font-semibold text-[#1A202C] leading-tight">{value}</p>
      <p className="text-[11px] font-semibold text-[#718096] uppercase tracking-wide mt-0.5">{label}</p>
      {sub && <p className="text-[11px] text-[#A0AEC0] mt-1">{sub}</p>}
    </div>
  );
}

function PlanBadge({ plan, pending = false }) {
  if (pending) {
    return <span className="inline-flex h-4 w-12 animate-pulse rounded-full bg-gray-100" />;
  }
  if (!plan) return <span className="text-xs text-[#A0AEC0]">—</span>;
  const pro = plan === "pro";
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${pro ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
      {pro ? <Zap size={11} /> : <Timer size={11} />} {pro ? "Pro" : "Trial"}
    </span>
  );
}

/** Label/value pair used in the user side pane. */
function InfoItem({ label, value, mono = false }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <span className="text-[10px] font-semibold text-[#A0AEC0] uppercase tracking-wide">{label}</span>
      <span className={`text-sm text-[#1A202C] break-words ${mono ? "font-mono text-xs" : ""}`}>
        {value || value === 0 ? value : "—"}
      </span>
    </div>
  );
}

/** One action tile inside the user side pane. */
function PaneAction({ icon, iconColor = "#C41E3A", label, hint, onClick, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={hint}
      className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[rgba(0,0,0,0.07)] bg-white px-2 py-3.5 text-center hover:bg-[#F7FAFC] hover:border-[rgba(0,0,0,0.12)] hover:shadow-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
    >
      <span
        className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${iconColor}1F`, color: iconColor }}
      >{icon}</span>
      <span className="text-xs font-medium text-[#1A202C] leading-tight">{label}</span>
    </button>
  );
}

export function MobileUsersScreen() {
  const pageSize = 20;
  const [rows, setRows] = useState([]);
  const [planMap, setPlanMap] = useState({});
  const planMapRef = useRef({});
  const [totalRecords, setTotalRecords] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showAddModal, setShowAddModal] = useState(false);
  const [applicants, setApplicants] = useState([]);
  const [applicantId, setApplicantId] = useState(null);
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [blockTarget, setBlockTarget] = useState(null);
  const [blocking, setBlocking] = useState(false);
  const [deviceResetTarget, setDeviceResetTarget] = useState(null);
  const [deviceResetting, setDeviceResetting] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [resetSaving, setResetSaving] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetDone, setResetDone] = useState("");
  const resetCloseTimer = useRef(null);
  const newPwdRef = useRef(null);
  const [planTarget, setPlanTarget] = useState(null);
  const [planFrom, setPlanFrom] = useState(todayISO());
  const [planTo, setPlanTo] = useState(addYearsISO(1));
  const [planSaving, setPlanSaving] = useState(false);
  const [planError, setPlanError] = useState("");
  const [planSuccess, setPlanSuccess] = useState("");
  const [kpiTarget, setKpiTarget] = useState(null);
  const [kpi, setKpi] = useState(null);
  const [kpiLoading, setKpiLoading] = useState(false);
  const [kpiError, setKpiError] = useState("");
  const planCloseTimer = useRef(null);
  const [paneUser, setPaneUser] = useState(null);
  const [courseTarget, setCourseTarget] = useState(null);
  const [userCourses, setUserCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState("");
  const [allCourses, setAllCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [courseBusy, setCourseBusy] = useState(false);
  const [courseMessage, setCourseMessage] = useState("");
  const [deleteCourseTarget, setDeleteCourseTarget] = useState(null);

  const planPreview = (() => {
    const from = parseDate(planFrom);
    const to = parseDate(planTo);
    if (!to) return null;
    const trial =
      !!from &&
      to.getTime() > Date.now() &&
      to.getTime() - from.getTime() <= 6 * 24 * 60 * 60 * 1000;
    return trial ? "trial" : "pro";
  })();

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getAppUsers({ pageNumber: page, pageSize, searchTerm: debouncedSearch })
      .then((res) => {
        if (cancelled) return;
        const next = res.data ?? [];
        setRows(next);
        setTotalRecords(res.totalRecords ?? 0);
        setPaneUser((prev) => (prev ? next.find((r) => r.appUserId === prev.appUserId) ?? prev : prev));
        const missing = next.filter((u) => !(u.appUserId in planMapRef.current));
        if (missing.length) {
          Promise.all(missing.map(async (u) => {
            try {
              const detail = await getAppUserDetail(u.appUserId);
              return [u.appUserId, detail && typeof detail === "object" ? detail : null];
            } catch {
              return [u.appUserId, null];
            }
          })).then((entries) => {
            if (cancelled) return;
            planMapRef.current = { ...planMapRef.current, ...Object.fromEntries(entries) };
            setPlanMap(planMapRef.current);
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load mobile users.");
        setRows([]);
        setTotalRecords(0);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, debouncedSearch]);

  useEffect(() => load(), [load]);

  /** Opens the KPI panel for one mobile user and calculates it server-side. */
  async function openKpi(u) {
    setKpiTarget(u);
    setKpi(null);
    setKpiError("");
    setKpiLoading(true);
    try {
      const data = await getUserKpi(u.appUserId);
      if (data && typeof data === "object") {
        setKpi(data);
      } else {
        setKpiError("No KPI data available for this user yet.");
      }
    } catch (err) {
      setKpiError(err instanceof Error ? err.message : "Failed to calculate KPI.");
    } finally {
      setKpiLoading(false);
    }
  }

  async function openAddModal() {
    setShowAddModal(true);
    setMessage("");
    setFormError("");
    setApplicantId(null);
    setUserName("");
    setPassword("");
    if (applicants.length === 0) {
      try {
        const data = await getActiveApplicants();
        setApplicants(Array.isArray(data) ? data : []);
      } catch {
        // applicant list unavailable; the picker stays empty
      }
    }
  }

  async function handleSubmit() {
    if (!applicantId || !userName.trim() || !password.trim()) {
      setFormError("Please select an applicant, enter a username and a password.");
      return;
    }
    setSaving(true);
    setFormError("");
    setMessage("");
    try {
      const msg = await saveAppUser({ applicantId, userName: userName.trim(), password: password.trim() });
      setMessage(msg);
      setApplicantId(null);
      setUserName("");
      setPassword("");
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const msg = await deleteAppUser(deleteTarget.appUserId);
      setMessage(msg || "User deleted successfully.");
      if (paneUser?.appUserId === deleteTarget.appUserId) setPaneUser(null);
      setDeleteTarget(null);
      load();
    } catch (err) {
      setMessage(err.message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleBlock() {
    if (!blockTarget) return;
    setBlocking(true);
    try {
      const res = await blockAppUser(blockTarget.appUserId);
      const msg = res && typeof res === "object" && typeof res.message === "string"
        ? res.message
        : typeof res === "string"
          ? res
          : "User blocked successfully.";
      setMessage(msg);
      setBlockTarget(null);
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to block the user.");
      setBlockTarget(null);
    } finally {
      setBlocking(false);
    }
  }

  async function handleUnblock() {
    if (!blockTarget) return;
    setBlocking(true);
    try {
      const res = await unblockAppUser(blockTarget.appUserId);
      const msg = res && typeof res === "object" && typeof res.message === "string"
        ? res.message
        : typeof res === "string"
          ? res
          : "User unlocked successfully.";
      setMessage(msg);
      setBlockTarget(null);
      load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to unlock the user.");
      setBlockTarget(null);
    } finally {
      setBlocking(false);
    }
  }

  async function handleToggleAI(u) {
    const next = u.isAIAllowed === false;
    setMessage("");
    try {
      const res = await changeAIAllowed({ appUserId: u.appUserId, isAIAllowed: next });
      const ok = res && typeof res === "object" ? res.succeeded !== false : true;
      const msg = res && typeof res === "object" && typeof res.message === "string" && res.message
        ? res.message
        : next ? "AI access enabled." : "AI access disabled.";
      if (ok) {
        setMessage(msg);
        load();
      } else {
        setMessage(msg);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to update AI access.");
    }
  }

  function openReset(target) {
    setResetTarget(target);
    setNewPassword("");
    setConfirmPassword("");
    setShowNewPwd(false);
    setShowConfirmPwd(false);
    setResetError("");
    setResetDone("");
    if (resetCloseTimer.current) {
      clearTimeout(resetCloseTimer.current);
      resetCloseTimer.current = null;
    }
    setTimeout(() => newPwdRef.current?.focus(), 60);
  }

  useEffect(() => () => {
    if (resetCloseTimer.current) clearTimeout(resetCloseTimer.current);
    if (planCloseTimer.current) clearTimeout(planCloseTimer.current);
  }, []);

  const pwdStrength = newPassword.length === 0 ? 0 : newPassword.length < 6 ? 1 : newPassword.length < 10 ? 2 : newPassword.length < 14 ? 3 : 4;
  const pwdStrengthColors = ["bg-gray-200", "bg-red-400", "bg-amber-400", "bg-blue-400", "bg-emerald-400"];
  const pwdStrengthLabels = ["", "Weak", "Fair", "Good", "Strong"];
  const pwdTooShort = newPassword.length > 0 && newPassword.length < 8;
  const pwdMatchHint = confirmPassword.length === 0 ? null : confirmPassword === newPassword;
  const canSubmit = newPassword.length >= 8 && confirmPassword.length > 0 && confirmPassword === newPassword && !resetSaving;

  function generatePassword() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%&*";
    const arr = new Uint32Array(14);
    if (crypto?.getRandomValues) crypto.getRandomValues(arr);
    else for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 0xffffffff);
    const pwd = Array.from(arr, (n) => chars[n % chars.length]).join("");
    setNewPassword(pwd);
    setConfirmPassword(pwd);
    setResetError("");
    setResetDone("");
  }

  async function handleResetPassword() {
    if (!resetTarget) return;
    if (newPassword.length < 8) {
      setResetError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError("Passwords do not match.");
      return;
    }
    setResetSaving(true);
    setResetError("");
    setResetDone("");
    try {
      const msg = await resetAppUserPassword({ appUserId: resetTarget.appUserId, password: newPassword });
      setResetDone(msg || "Password updated successfully.");
      setNewPassword("");
      setConfirmPassword("");
      setShowNewPwd(false);
      setShowConfirmPwd(false);
      resetCloseTimer.current = setTimeout(() => setResetTarget(null), 1500);
    } catch (err) {
      setResetError(err.message);
    } finally {
      setResetSaving(false);
    }
  }

  function closeReset() {
    if (resetCloseTimer.current) {
      clearTimeout(resetCloseTimer.current);
      resetCloseTimer.current = null;
    }
    setResetTarget(null);
  }

  async function handleResetDevice() {
    if (!deviceResetTarget) return;
    setDeviceResetting(true);
    try {
      const msg = await resetAppUserDeviceId(deviceResetTarget.appUserId);
      setMessage(msg || "Device id reset successfully.");
      setDeviceResetTarget(null);
      load();
    } catch (err) {
      setMessage(err.message);
      setDeviceResetTarget(null);
    } finally {
      setDeviceResetting(false);
    }
  }

  async function openPlan(u) {
    setPlanTarget(u);
    setPlanError("");
    setPlanSuccess("");
    setPlanFrom(todayISO());
    setPlanTo(addYearsISO(1));
    try {
      const detail = await getAppUserDetail(u.appUserId);
      if (detail && typeof detail === "object") {
        const r = detail;
        if (typeof r.registrationDate === "string" && r.registrationDate) {
          setPlanFrom(r.registrationDate.slice(0, 10));
        }
        if (typeof r.expiryDate === "string" && r.expiryDate) {
          setPlanTo(r.expiryDate.slice(0, 10));
        }
      }
    } catch {
      // detail lookup is best-effort; keep default dates
    }
  }

  /** Explicit Trial / Pro choice: presets the matching date window. */
  function pickPlanType(type) {
    setPlanError("");
    setPlanSuccess("");
    if (planCloseTimer.current) {
      clearTimeout(planCloseTimer.current);
      planCloseTimer.current = null;
    }
    if (type === "trial") {
      // A trial is recognised by the app when the window is ≤ 6 days and has
      // not expired yet, so it always starts today.
      const from = todayISO();
      setPlanFrom(from);
      setPlanTo(addDaysISO(5));
      return;
    }
    // Pro keeps the existing start date (registration date) and runs 1 year.
    const from = parseDate(planFrom) ? planFrom : todayISO();
    setPlanFrom(from);
    setPlanTo(addYearsFromISO(from, 1));
  }

  async function handleApplyPlan() {
    if (!planTarget) return;
    const fromDate = parseDate(planFrom);
    const toDate = parseDate(planTo);
    if (!toDate) {
      setPlanError("Use a valid To date in YYYY-MM-DD format.");
      return;
    }
    setPlanSaving(true);
    setPlanError("");
    setPlanSuccess("");
    try {
      const res = await changeAppUserPlan({
        appUserId: planTarget.appUserId,
        fromDate: fromDate ? planFrom : undefined,
        toDate: planTo,
      });
      const ok = res && typeof res === "object" && res.succeeded !== false;
      if (ok) {
        setPlanSuccess(
          res && typeof res.message === "string" && res.message
            ? res.message
            : "Plan updated."
        );
        if (planCloseTimer.current) clearTimeout(planCloseTimer.current);
        planCloseTimer.current = setTimeout(() => {
          setPlanTarget(null);
          delete planMapRef.current[planTarget.appUserId];
          setPlanMap({ ...planMapRef.current });
          load();
        }, 1500);
      } else {
        setPlanError(
          res && typeof res.message === "string" && res.message
            ? res.message
            : "Failed to update the plan."
        );
      }
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : "Failed to update the plan.");
    } finally {
      setPlanSaving(false);
    }
  }

  function closePlan() {
    if (planCloseTimer.current) {
      clearTimeout(planCloseTimer.current);
      planCloseTimer.current = null;
    }
    setPlanTarget(null);
  }

  async function refreshUserCourses(appUserId) {
    const res = await getAppUserCourses(appUserId);
    setUserCourses(Array.isArray(res?.courses) ? res.courses : []);
  }

  /** Opens the courses manager for one user and loads the catalogue once. */
  async function openCourses(u) {
    setCourseTarget(u);
    setUserCourses([]);
    setCoursesError("");
    setCourseMessage("");
    setSelectedCourseId(null);
    setDeleteCourseTarget(null);
    setCoursesLoading(true);
    try {
      const [enrolled, catalogue] = await Promise.all([
        getAppUserCourses(u.appUserId),
        allCourses.length ? Promise.resolve(null) : getAllCourses({ pageNumber: 1, pageSize: 500, searchTerm: "" })
      ]);
      if (enrolled && enrolled.succeeded === false && enrolled.message) {
        setCoursesError(enrolled.message);
      } else {
        setUserCourses(Array.isArray(enrolled?.courses) ? enrolled.courses : []);
      }
      if (Array.isArray(catalogue?.data)) setAllCourses(catalogue.data);
    } catch (err) {
      setCoursesError(err instanceof Error ? err.message : "Failed to load courses.");
    } finally {
      setCoursesLoading(false);
    }
  }

  async function handleAddCourse() {
    if (!courseTarget || !selectedCourseId) return;
    setCourseBusy(true);
    setCourseMessage("");
    try {
      const res = await addAppUserCourse(courseTarget.appUserId, selectedCourseId);
      const ok = res && typeof res === "object" ? res.succeeded !== false : true;
      if (!ok) {
        setCourseMessage(res?.message || "Failed to assign the course.");
        return;
      }
      setSelectedCourseId(null);
      setCourseMessage(res?.message || "Course assigned.");
      await refreshUserCourses(courseTarget.appUserId);
      load();
    } catch (err) {
      setCourseMessage(err instanceof Error ? err.message : "Failed to assign the course.");
    } finally {
      setCourseBusy(false);
    }
  }

  async function handleDeleteCourse() {
    if (!courseTarget || !deleteCourseTarget) return;
    setCourseBusy(true);
    setCourseMessage("");
    try {
      const res = await deleteAppUserCourse(courseTarget.appUserId, deleteCourseTarget.courseId);
      const ok = res && typeof res === "object" ? res.succeeded !== false : true;
      if (!ok) {
        setCourseMessage(res?.message || "Failed to remove the course.");
        return;
      }
      setCourseMessage(res?.message || "Course removed.");
      setDeleteCourseTarget(null);
      await refreshUserCourses(courseTarget.appUserId);
      load();
    } catch (err) {
      setCourseMessage(err instanceof Error ? err.message : "Failed to remove the course.");
      setDeleteCourseTarget(null);
    } finally {
      setCourseBusy(false);
    }
  }

  const availableCourses = allCourses
    .filter((c) => !userCourses.some((uc) => Number(uc.courseId) === Number(c.courseId)))
    .map((c) => ({
      id: c.courseId,
      label: `${c.courseName || "Untitled course"}${c.courseCode ? ` · ${c.courseCode}` : ""}`
    }));

  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const goToPage = (p) => setPage(Math.max(1, Math.min(p, totalPages)));
  const initials = (u) => (((u.firstName?.[0] ?? "") + (u.lastName?.[0] ?? "")).toUpperCase()) || (u.userName?.[0] ?? "").toUpperCase() || "NA";
  const displayName = (u) => (u.firstName || u.lastName) ? `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() : (u.userName ?? "—");
  const applicantOptions = applicants.map((a) => ({
    id: a.applicantId,
    label: `${a.firstName ?? ""} ${a.lastName ?? ""}`.trim() + (a.registrationNo ? ` · ${a.registrationNo}` : "")
  }));
  const searching = search.trim() !== debouncedSearch;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-[#1A202C]">Mobile Users</h1>
        <Btn variant="primary" icon={<Plus size={14} />} onClick={openAddModal}>Add User</Btn>
      </div>
      {message && <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2">{message}</div>}
      <Card className="p-4">
        <div className="relative max-w-sm">
          {searching ? (
            <span className="absolute left-3 top-1/2 -translate-y-1/2">
              <span className="block h-3.5 w-3.5 rounded-full border-2 border-gray-300 border-t-transparent animate-spin" />
            </span>
          ) : (
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          )}
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or username…"
            className="h-9 w-full pl-9 pr-8 rounded-lg border border-[rgba(0,0,0,0.12)] bg-white text-sm focus:outline-none focus:border-[#C41E3A] focus:ring-1 focus:ring-[#C41E3A] transition"
          />
          {searching && <span className="absolute right-8 top-1/2 -translate-y-1/2 text-[10px] font-medium text-[#718096] pointer-events-none">Searching…</span>}
          {search && !searching && <button
            onClick={() => setSearch("")}
            title="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 transition"
          >
            <X size={13} />
          </button>}
        </div>
      </Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[rgba(0,0,0,0.06)] bg-[#F7FAFC]">
                {["Name", "Username", "Registration No.", "Source", "Course", "Plan", "Device", "Status", "AI Access", "Last Login", "Details"].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[11px] font-semibold text-[#718096] uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(u => (
                <tr
                  key={u.appUserId}
                  onClick={() => setPaneUser(u)}
                  className={`border-b border-[rgba(0,0,0,0.04)] cursor-pointer transition-colors ${paneUser?.appUserId === u.appUserId ? "bg-[#FFF5F6]" : "hover:bg-[#F7FAFC]"}`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar initials={initials(u)} />
                      <div className="flex flex-col">
                        <span className="font-medium text-[#1A202C]">{u.firstName || "—"}</span>
                        <span className="text-xs text-[#718096]">{u.lastName || "—"}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#718096]">{u.userName || "—"}</td>
                  <td className="px-4 py-3 text-xs text-[#718096]">{u.registrationNo || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full ${u.source === "Staff" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
                      {u.source || "Self"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#718096] max-w-52 truncate">{u.course || "—"}</td>
                  <td className="px-4 py-3">
                    <PlanBadge plan={planOf(planMap[u.appUserId])} pending={!(u.appUserId in planMap)} />
                  </td>
                  <td className="px-4 py-3 text-[#718096] max-w-40 truncate">{u.deviceId || "—"}</td>
                  <td className="px-4 py-3"><StatusBadge status={u.status ? "Active" : "Inactive"} /></td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${u.isAIAllowed === false ? "bg-gray-100 text-gray-500" : "bg-violet-50 text-violet-600"}`}>
                      <Sparkles size={11} /> {u.isAIAllowed === false ? "Restricted" : "Allowed"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#718096] text-xs font-mono">{u.loginOn ? new Date(u.loginOn).toLocaleString() : "—"}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => setPaneUser(u)}
                      className="p-1.5 text-[#718096] hover:text-[#C41E3A] hover:bg-red-50 rounded-lg transition"
                      title="Open details and actions"
                    ><MoreHorizontal size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading && <BouncingDots label={rows.length ? "Refreshing results…" : "Loading mobile users…"} />}
          {!loading && error && <div className="py-10 text-center">
            <AlertCircle size={28} className="mx-auto text-red-400 mb-2" />
            <p className="text-sm text-red-600 font-medium">{error}</p>
            <p className="text-xs text-gray-400 mt-1">Make sure you are logged in and the API is running.</p>
          </div>}
          {!loading && !error && totalRecords === 0 && <div className="py-16 text-center">
            <Users size={36} className="mx-auto text-gray-300 mb-3" />
            <p className="text-[#718096] font-medium">No mobile users found</p>
            <p className="text-xs text-gray-400 mt-1">{search.trim() ? "Try clearing your search" : "No mobile users registered yet"}</p>
          </div>}
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-[rgba(0,0,0,0.06)]">
          <span className="text-xs text-[#718096]">
            {loading ? "Loading…" : totalRecords === 0 ? "No results" : `Showing ${start + 1}–${Math.min(start + pageSize, totalRecords)} of ${totalRecords} user${totalRecords === 1 ? "" : "s"}`}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => goToPage(safePage - 1)}
              disabled={safePage <= 1}
              className="w-7 h-7 rounded-md text-xs font-medium text-[#718096] hover:bg-gray-100 transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={14} className="mx-auto" />
            </button>
            <span className="px-2 text-xs text-[#718096] whitespace-nowrap">Page {safePage} of {totalPages}</span>
            <button
              onClick={() => goToPage(safePage + 1)}
              disabled={safePage >= totalPages}
              className="w-7 h-7 rounded-md text-xs font-medium text-[#718096] hover:bg-gray-100 transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight size={14} className="mx-auto" />
            </button>
          </div>
        </div>
      </Card>
      {/* ── User side pane ───────────────────────────────────────── */}
      {paneUser && (
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setPaneUser(null)} />
          <aside className="absolute right-0 top-0 h-full w-full sm:w-[430px] bg-white shadow-2xl overflow-y-auto flex flex-col">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 px-5 py-4 bg-white border-b border-[rgba(0,0,0,0.08)]">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar initials={initials(paneUser)} size="md" />
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-[#1A202C] truncate">{displayName(paneUser)}</h2>
                  <p className="text-xs text-[#718096] font-mono truncate">{paneUser.userName || "—"}</p>
                </div>
              </div>
              <button
                onClick={() => setPaneUser(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition"
                title="Close details"
              ><X size={18} /></button>
            </div>
            <div className="px-5 py-5 flex flex-col gap-6">
              <section className="flex flex-col gap-2.5">
                <h3 className="text-[11px] font-semibold text-[#718096] uppercase tracking-wide">Basic information</h3>
                <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-[rgba(0,0,0,0.07)] bg-[#F7FAFC] p-4">
                  <InfoItem label="Registration No" value={paneUser.registrationNo} />
                  <InfoItem label="Source" value={paneUser.source || "Self"} />
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-[#A0AEC0] uppercase tracking-wide">Plan</span>
                    <div><PlanBadge plan={planOf(planMap[paneUser.appUserId])} pending={!(paneUser.appUserId in planMap)} /></div>
                  </div>
                  <InfoItem label="Mobile" value={paneUser.mobile} />
                  <InfoItem label="Email" value={paneUser.email} />
                  <div className="col-span-2"><InfoItem label="Course" value={paneUser.course} /></div>
                  <div className="col-span-2"><InfoItem label="Device" value={paneUser.deviceId} mono /></div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-[#A0AEC0] uppercase tracking-wide">Status</span>
                    <div><StatusBadge status={paneUser.status ? "Active" : "Inactive"} /></div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold text-[#A0AEC0] uppercase tracking-wide">AI Access</span>
                    <span className={`inline-flex w-fit items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${paneUser.isAIAllowed === false ? "bg-gray-100 text-gray-500" : "bg-violet-50 text-violet-600"}`}>
                      <Sparkles size={11} /> {paneUser.isAIAllowed === false ? "Restricted" : "Allowed"}
                    </span>
                  </div>
                  <div className="col-span-2"><InfoItem label="Last Login" value={paneUser.loginOn ? new Date(paneUser.loginOn).toLocaleString() : "—"} /></div>
                </div>
              </section>
              <section className="flex flex-col gap-2.5">
                <h3 className="text-[11px] font-semibold text-[#718096] uppercase tracking-wide">Actions</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <PaneAction
                    icon={<GraduationCap size={16} />}
                    iconColor="#2563EB"
                    label="Registered courses"
                    hint="View, add or remove courses"
                    onClick={() => openCourses(paneUser)}
                  />
                  <PaneAction
                    icon={<Gauge size={16} />}
                    iconColor="#0891B2"
                    label="View KPI"
                    hint="Reading time, exercises and tests"
                    onClick={() => openKpi(paneUser)}
                  />
                  <PaneAction
                    icon={<Lock size={16} />}
                    iconColor="#2563EB"
                    label="Change password"
                    hint="Set a new mobile login password"
                    onClick={() => { setMessage(""); openReset(paneUser); }}
                  />
                  <PaneAction
                    icon={<RefreshCw size={16} />}
                    iconColor="#C41E3A"
                    label="Reset device id"
                    hint={paneUser.deviceId ? "Unlink the currently bound device" : "No device bound"}
                    disabled={!paneUser.deviceId}
                    onClick={() => { setMessage(""); setDeviceResetTarget(paneUser); }}
                  />
                  <PaneAction
                    icon={<Zap size={16} />}
                    iconColor="#16A34A"
                    label="Change plan"
                    hint="Set trial or pro dates"
                    onClick={() => { setMessage(""); openPlan(paneUser); }}
                  />
                  <PaneAction
                    icon={<Sparkles size={16} />}
                    iconColor="#7C3AED"
                    label={paneUser.isAIAllowed === false ? "Allow AI access" : "Restrict AI access"}
                    hint={paneUser.isAIAllowed === false ? "AI features are currently blocked" : "AI features are currently allowed"}
                    onClick={() => handleToggleAI(paneUser)}
                  />
                  <PaneAction
                    icon={paneUser.status ? <Ban size={16} /> : <LockOpen size={16} />}
                    iconColor={paneUser.status ? "#C41E3A" : "#16A34A"}
                    label={paneUser.status ? "Block user" : "Unlock user"}
                    hint={paneUser.status ? "Suspend this account immediately" : "Restore access to this account"}
                    onClick={() => { setMessage(""); setBlockTarget(paneUser); }}
                  />
                  <PaneAction
                    icon={<Trash2 size={16} />}
                    iconColor="#DC2626"
                    label="Delete user"
                    hint="Permanently remove this account"
                    onClick={() => { setMessage(""); setDeleteTarget(paneUser); }}
                  />
                </div>
              </section>
            </div>
          </aside>
        </div>
      )}
      {/* ── User KPI ─────────────────────────────────────────────── */}
      {kpiTarget && (
        <Modal title={`KPI — ${displayName(kpiTarget)}`} onClose={() => setKpiTarget(null)} className="max-w-2xl">
          <div className="flex flex-col gap-4">
            {kpiLoading && <BouncingDots label="Calculating KPI…" />}
            {!kpiLoading && kpiError && (
              <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2.5">
                <AlertCircle size={14} /> {kpiError}
              </div>
            )}
            {!kpiLoading && !kpiError && kpi && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <KpiTile
                    icon={<Timer size={15} />}
                    color="#0891B2"
                    label="Reading Time"
                    value={formatDuration(kpi.readingSeconds)}
                    sub={`${kpi.lessonsStarted || 0} lesson${(kpi.lessonsStarted || 0) === 1 ? "" : "s"} started`}
                  />
                  <KpiTile
                    icon={<BookOpen size={15} />}
                    color="#16A34A"
                    label="Exercises Completed"
                    value={String(kpi.exercisesCompleted ?? 0)}
                    sub="finished exercises"
                  />
                  <KpiTile
                    icon={<ClipboardList size={15} />}
                    color="#7C3AED"
                    label="Tests Taken"
                    value={String(kpi.testsTaken ?? 0)}
                    sub={`${kpi.testsCompleted ?? 0} completed · ${kpi.testsInProgress ?? 0} in progress`}
                  />
                  <KpiTile
                    icon={<Award size={15} />}
                    color="#F59E0B"
                    label="Tests Passed"
                    value={`${kpi.testsPassed ?? 0}/${kpi.testsCompleted ?? 0}`}
                    sub="scored 60% or more"
                  />
                  <KpiTile
                    icon={<TrendingUp size={15} />}
                    color="#C41E3A"
                    label="Average Score"
                    value={`${kpi.avgScore ?? 0}%`}
                    sub={`Best ${kpi.bestScore ?? 0}%`}
                  />
                  <KpiTile
                    icon={<Target size={15} />}
                    color="#166534"
                    label="Overall Result"
                    value={`${kpi.overallScore ?? 0}%`}
                    sub={`${kpi.totalRightAnswers ?? 0}/${kpi.totalQuestions ?? 0} answers correct`}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[rgba(0,0,0,0.08)] bg-[#F7FAFC] px-4 py-3 text-xs text-[#718096]">
                  <span>
                    Last test result:{" "}
                    <strong className="text-[#1A202C]">{kpi.lastResult || "No tests yet"}</strong>
                  </span>
                  {kpi.lastTestDate && <span className="font-mono">{new Date(kpi.lastTestDate).toLocaleString()}</span>}
                </div>
              </>
            )}
            <div className="flex justify-end border-t border-[rgba(0,0,0,0.08)] pt-3">
              <Btn variant="ghost" onClick={() => setKpiTarget(null)}>Close</Btn>
            </div>
          </div>
        </Modal>
      )}
      {showAddModal && (
      <Modal title="Add Mobile User" onClose={() => setShowAddModal(false)}>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Applicant</label>
              <SearchableSelect
                options={applicantOptions}
                value={applicantId}
                onSelect={setApplicantId}
                allLabel="Select an applicant"
                placeholder="Search applicant…"
              />
            </div>
            <Input label="Username" placeholder="Login username" value={userName} onChange={e => setUserName(e.target.value)} />
            <Input label="Password" type="password" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} />
            {message && <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2">{message}</div>}
            {formError && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2">{formError}</div>}
            <div className="flex gap-2 justify-end mt-2">
              <Btn variant="ghost" onClick={() => setShowAddModal(false)}>Cancel</Btn>
              <Btn variant="primary" onClick={handleSubmit} disabled={saving}>{saving ? "Saving…" : "Add User"}</Btn>
            </div>
          </div>
        </Modal>
      )}
      {deleteTarget && (
        <Modal title="Delete Mobile User" onClose={() => setDeleteTarget(null)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-[#1A202C]">
              Are you sure you want to delete <span className="font-semibold">{displayName(deleteTarget)}</span> ({deleteTarget.userName})? This cannot be undone.
            </p>
            <div className="flex gap-2 justify-end mt-2">
              <Btn variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Btn>
              <Btn variant="danger" onClick={handleDelete} disabled={deleting}>{deleting ? "Deleting…" : "Delete"}</Btn>
            </div>
          </div>
        </Modal>
      )}
      {blockTarget && (
        <Modal title={blockTarget.status ? "Block Mobile User" : "Unlock Mobile User"} onClose={() => setBlockTarget(null)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-[#1A202C]">
              {blockTarget.status ? (
                <>Blocking <span className="font-semibold">{displayName(blockTarget)}</span> ({blockTarget.userName}) suspends their
                account immediately — they will be logged out of the app and unable to log in again until unblocked. Continue?</>
              ) : (
                <>This will <span className="font-semibold">unlock {displayName(blockTarget)}</span> ({blockTarget.userName}) so they can
                log in and use the app again. Continue?</>
              )}
            </p>
            <div className="flex gap-2 justify-end mt-2">
              <Btn variant="ghost" onClick={() => setBlockTarget(null)}>Cancel</Btn>
              {blockTarget.status ? (
                <Btn variant="danger" onClick={handleBlock} disabled={blocking}>{blocking ? "Blocking…" : "Block User"}</Btn>
              ) : (
                <Btn variant="primary" onClick={handleUnblock} disabled={blocking}>{blocking ? "Unlocking…" : "Unlock User"}</Btn>
              )}
            </div>
          </div>
        </Modal>
      )}
      {deviceResetTarget && (
        <Modal title="Reset Device Id" onClose={() => setDeviceResetTarget(null)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-[#1A202C]">
              This will unlink <span className="font-semibold">{displayName(deviceResetTarget)}</span> ({deviceResetTarget.userName}) from their current device so they can log in on a new one. Continue?
            </p>
            <div className="flex gap-2 justify-end mt-2">
              <Btn variant="ghost" onClick={() => setDeviceResetTarget(null)}>Cancel</Btn>
              <Btn variant="primary" onClick={handleResetDevice} disabled={deviceResetting}>{deviceResetting ? "Resetting…" : "Reset Device"}</Btn>
            </div>
          </div>
        </Modal>
      )}
      {resetTarget && (
        <Modal title={`Change Password — ${displayName(resetTarget)}`} onClose={closeReset}>
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); handleResetPassword(); }}>
            <p className="text-xs text-[#718096] -mt-1">{displayName(resetTarget)} must use this new password on their next mobile login.</p>
            <div className="flex items-center justify-between">
              <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">New Password</label>
              <button type="button" onClick={generatePassword} className="text-[11px] font-medium text-[#C41E3A] hover:text-[#A0192F] inline-flex items-center gap-1 transition">
                <Wand2 size={12} /> Generate
              </button>
            </div>
            <PasswordField
              placeholder="Min. 8 characters"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              show={showNewPwd}
              onToggleShow={() => setShowNewPwd(s => !s)}
              inputRef={newPwdRef}
            />
            {pwdTooShort && <p className="text-xs text-red-600 -mt-2.5">Use at least 8 characters.</p>}
            {newPassword.length > 0 && !pwdTooShort && (
              <div className="-mt-2.5">
                <div className="flex gap-1 mb-1">
                  {[1, 2, 3, 4].map(i => (
                    <div key={i} className={`h-1 flex-1 rounded-full transition-all ${i <= pwdStrength ? pwdStrengthColors[pwdStrength] : "bg-gray-200"}`} />
                  ))}
                </div>
                <p className="text-[11px] text-[#718096]">Strength: <span className="font-medium">{pwdStrengthLabels[pwdStrength]}</span></p>
              </div>
            )}
            <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide -mb-2">Confirm Password</label>
            <PasswordField
              placeholder="Re-enter the password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              show={showConfirmPwd}
              onToggleShow={() => setShowConfirmPwd(s => !s)}
            />
            {pwdMatchHint !== null && (
              <p className={`text-xs inline-flex items-center gap-1 -mt-2.5 ${pwdMatchHint ? "text-emerald-600" : "text-red-600"}`}>
                {pwdMatchHint ? (<><Check size={12} /> Passwords match</>) : (<><X size={12} /> Passwords don't match</>)}
              </p>
            )}
            {resetDone && <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2 inline-flex items-center gap-1.5"><Check size={15} /> Updated — closing…</div>}
            {resetError && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2">{resetError}</div>}
            <div className="flex gap-2 justify-end mt-2">
              <Btn variant="ghost" onClick={closeReset}>Cancel</Btn>
              <Btn variant="primary" type="submit" disabled={!canSubmit}>{resetSaving ? "Updating…" : "Update Password"}</Btn>
            </div>
          </form>
        </Modal>
      )}
      {planTarget && (
        <Modal title={`Change Plan — ${displayName(planTarget)}`} onClose={closePlan}>
          <div className="flex flex-col gap-4">
            <p className="text-xs text-[#718096] -mt-1">
              {displayName(planTarget)} ({planTarget.userName}) {planTarget.status ? "is currently Active" : "is currently Inactive"}. Pick Trial or Pro below, then adjust the dates if needed.
            </p>
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Plan Type</label>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(PLAN_PRESETS).map(([key, preset]) => {
                  const active = planPreview === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => pickPlanType(key)}
                      aria-pressed={active}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition ${
                        active ? "shadow-sm" : "bg-white hover:bg-[#F7FAFC]"
                      }`}
                      style={
                        active
                          ? { backgroundColor: `${preset.color}14`, borderColor: preset.color }
                          : { borderColor: "rgba(0,0,0,0.12)" }
                      }
                    >
                      {key === "trial" ? (
                        <Timer size={16} style={{ color: active ? preset.color : "#718096" }} />
                      ) : (
                        <Zap size={16} style={{ color: active ? preset.color : "#718096" }} />
                      )}
                      <span className="flex flex-col leading-tight">
                        <span className="text-sm font-semibold text-[#1A202C]">{preset.label}</span>
                        <span className="text-[11px] text-[#718096]">{preset.hint}</span>
                      </span>
                      {active && <Check size={15} className="ml-auto" style={{ color: preset.color }} />}
                    </button>
                  );
                })}
              </div>
            </div>
            <Input label="Active From" type="date" value={planFrom} onChange={e => setPlanFrom(e.target.value)} />
            <Input label="Active Until" type="date" value={planTo} onChange={e => setPlanTo(e.target.value)} />
            {planPreview && (
              <div className="flex items-center gap-2 text-sm rounded-lg px-3 py-2.5 border bg-[#F7FAFC] border-[rgba(0,0,0,0.08)]">
                <Zap size={14} className={planPreview === "pro" ? "text-emerald-600" : "text-amber-500"} />
                <span className="text-[#1A202C]">
                  Resulting plan:{" "}
                  <span className={`font-semibold ${planPreview === "pro" ? "text-emerald-600" : "text-amber-600"}`}>
                    {planPreview === "trial" ? "Trial (5 days)" : "Pro"}
                  </span>
                </span>
              </div>
            )}
            {planSuccess && <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2 inline-flex items-center gap-1.5"><Check size={15} /> {planSuccess} Closing…</div>}
            {planError && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2">{planError}</div>}
            <div className="flex gap-2 justify-end mt-2">
              <Btn variant="ghost" onClick={closePlan}>Cancel</Btn>
              <Btn variant="primary" onClick={handleApplyPlan} disabled={planSaving || !planPreview}>{planSaving ? "Applying…" : "Apply Plan"}</Btn>
            </div>
          </div>
        </Modal>
      )}
      {/* ── Registered courses ──────────────────────────────────── */}
      {courseTarget && (
        <Modal
          title={`Registered Courses — ${displayName(courseTarget)}`}
          onClose={() => setCourseTarget(null)}
          className="max-w-2xl"
        >
          <div className="flex flex-col gap-4">
            <p className="text-xs text-[#718096] -mt-1">
              Courses available to {displayName(courseTarget)} ({courseTarget.userName}) in the mobile app. Remove a course or assign a new one below.
            </p>
            {courseMessage && (
              <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2">{courseMessage}</div>
            )}
            {coursesLoading && <BouncingDots label="Loading courses…" />}
            {!coursesLoading && coursesError && (
              <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2.5">
                <AlertCircle size={14} /> {coursesError}
              </div>
            )}
            {!coursesLoading && !coursesError && (
              <>
                <section className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Assigned courses</h4>
                    <span className="text-[11px] text-[#718096]">{userCourses.length} course{userCourses.length === 1 ? "" : "s"}</span>
                  </div>
                  {userCourses.length === 0 ? (
                    <p className="text-xs text-gray-400 py-4 text-center rounded-xl border border-[rgba(0,0,0,0.06)] bg-[#F7FAFC]">
                      No courses assigned yet.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-1">
                      {userCourses.map((c) => (
                        <div key={c.courseId} className="flex items-center justify-between gap-3 rounded-xl border border-[rgba(0,0,0,0.07)] bg-white px-3 py-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                              <BookOpen size={15} />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-[#1A202C] truncate">{c.courseName || "Untitled course"}</p>
                              <p className="text-[11px] text-[#718096]">
                                {c.courseCode ? `Code ${c.courseCode} · ` : ""}{c.questions ?? 0} questions · {c.materialCount ?? 0} materials
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => setDeleteCourseTarget(c)}
                            className="p-1.5 text-[#718096] hover:text-red-600 hover:bg-red-50 rounded-lg transition shrink-0"
                            title="Remove course"
                          ><Trash2 size={14} /></button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                <section className="flex flex-col gap-2 border-t border-[rgba(0,0,0,0.08)] pt-4">
                  <h4 className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Add a course</h4>
                  {availableCourses.length === 0 ? (
                    <p className="text-xs text-gray-400 py-3">Every available course is already assigned.</p>
                  ) : (
                    <div className="flex items-end gap-2">
                      <div className="flex-1 min-w-0">
                        <SearchableSelect
                          options={availableCourses}
                          value={selectedCourseId}
                          onSelect={setSelectedCourseId}
                          allLabel="Select a course"
                          placeholder="Search courses…"
                        />
                      </div>
                      <Btn
                        variant="primary"
                        icon={<Plus size={14} />}
                        onClick={handleAddCourse}
                        disabled={courseBusy || !selectedCourseId}
                      >{courseBusy ? "Adding…" : "Add"}</Btn>
                    </div>
                  )}
                </section>
              </>
            )}
            <div className="flex justify-end border-t border-[rgba(0,0,0,0.08)] pt-3">
              <Btn variant="ghost" onClick={() => setCourseTarget(null)}>Done</Btn>
            </div>
          </div>
        </Modal>
      )}
      <ConfirmDialog
        open={!!deleteCourseTarget}
        title="Remove registered course"
        message={`Remove "${deleteCourseTarget?.courseName || "this course"}" from ${displayName(courseTarget || {})}? The user will lose access to its materials and tests.`}
        confirmLabel={courseBusy ? "Removing…" : "Remove course"}
        onConfirm={handleDeleteCourse}
        onCancel={() => setDeleteCourseTarget(null)}
        loading={courseBusy}
      />
    </div>
  );
}

function PasswordField({ inputRef, value, onChange, placeholder, show, onToggleShow }) {
  return (
    <div className="relative">
      <input
        ref={inputRef}
        type={show ? "text" : "password"}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="h-10 w-full pr-10 pl-3 rounded-lg border border-[rgba(0,0,0,0.12)] bg-white text-sm focus:outline-none focus:border-[#C41E3A] focus:ring-1 focus:ring-[#C41E3A] transition"
      />
      <button
        type="button"
        onClick={onToggleShow}
        tabIndex={-1}
        title={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 transition"
      >
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}
