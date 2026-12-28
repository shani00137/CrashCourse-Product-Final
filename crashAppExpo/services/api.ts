import { File } from "expo-file-system";
import { API_BASE_URL, ENDPOINTS } from "@/constants/api";

export interface CourseInfo {
  courseId: number;
  courseCode?: string;
  courseName?: string;
  isActive?: boolean;
  isForMobile?: boolean;
  saleRate?: number;
  discount?: number;
  courseUrl?: string;
  coursePhotoUrl?: string;
  courseDescription?: string;
  courseDuration?: string;
  courseLevel?: string;
  instructorName?: string;
  price30Days?: number;
  price45Days?: number;
  price60Days?: number;
  price90Days?: number;
}

export interface CourseMaterialInfo {
  courseId?: number;
  courseMaterialId?: number;
  materialType?: string;
  courseUrl?: string;
  fileName?: string;
  courseName?: string;
  questions?: number;
}

export interface ApplicantRequest {
  recordId: number;
  applicantId: number;
  registrationNo: string;
  firstName: string;
  lastName: string;
  mobile: string;
  otherMobile: string;
  address: string;
  email: string;
  createdOn: string;
  registrationDate: string;
  expiryDate: string;
  userNo: number;
  photoUrl: string;
  applyForCountry: number;
  countryId: number;
  courseId: number;
  courseName: CourseInfo[];
  isActive: boolean;
  course: string;
  appUserId: number;
  messages: number;
  courseMD: object;
}

export interface AppUserRequest {
  recordId: number;
  registrationNo: string;
  firstName: string;
  lastName: string;
  mobile: string;
  otherMobile: string;
  address: string;
  email: string;
  createdOn: string;
  registrationDate: string;
  expiryDate: string;
  userNo: number;
  photoUrl: string;
  applyForCountry: number;
  countryId: number;
  courseId: number;
  courseName: CourseInfo[];
  isActive: boolean;
  course: string;
  messages: number;
  courseMD: object;
  appUserRecordId: number;
  appUserId: number;
  applicantId: number;
  status: boolean;
  createOn: string;
  loginOn: string;
  deviceId: string;
  userName: string;
  password: string;
  token: string;
  dateTime: string;
  imageUrl: string;
}

const DEFAULT_COURSE_MD = { courseId: 0, courseCode: "", courseName: "", isActive: true };

let authToken = "";

/**
 * Sets the Bearer token attached to subsequent requests. Called by AppContext
 * when a session is restored/logged in (and cleared on logout).
 */
export function setSessionToken(token: string) {
  authToken = token || "";
}

export interface ProctorFrameResult {
  phoneDetected: boolean;
  imageUrl?: string;
  message?: string;
}

/**
 * Uploads a proctor frame captured from the user's camera to the backend,
 * which saves the image into the site web root (wwwroot) and runs the
 * server-side YOLO phone detector. Returns whether a mobile phone was found.
 */
export async function analyzeProctorFrame(photoUri: string): Promise<ProctorFrameResult> {
  const form = new FormData();
  form.append("file", new File(photoUri));

  const res = await fetch(`${API_BASE_URL}${ENDPOINTS.analyzeProctorFrame}`, {
    method: "POST",
    headers: {
      accept: "*/*",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: form,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Proctor analysis failed (${res.status}): ${text}`);
  }
  const data = await parseBody<unknown>(res);
  if (data && typeof data === "object") {
    const r = data as Record<string, unknown>;
    return {
      phoneDetected: r.phoneDetected === true,
      imageUrl: typeof r.imageUrl === "string" ? r.imageUrl : undefined,
      message: typeof r.message === "string" ? r.message : undefined,
    };
  }
  return { phoneDetected: false };
}

/**
 * Saves the device push (FCM) token for an AppUser so the backend can send
 * notifications (exam ready, account blocked, chat messages).
 */
export async function updateAppUserToken(appUserId: number, token: string): Promise<boolean> {
  if (!appUserId || !token) return false;
  try {
    await request<unknown>(ENDPOINTS.updateToken, { Token: token, appUserId });
    return true;
  } catch {
    return false;
  }
}

/**
 * Blocks an AppUser (sets Status = false). The backend also sends a push
 * notification so the app can force-logout immediately.
 */
export async function blockAppUser(appUserId: number): Promise<{ succeeded: boolean; message: string }> {
  if (!appUserId) return { succeeded: false, message: "No user id." };
  try {
    const data = await get<unknown>(ENDPOINTS.blockAppUser(appUserId));
    const r = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
    return {
      succeeded: r.succeeded !== false,
      message: typeof r.message === "string" ? r.message : "",
    };
  } catch {
    return { succeeded: false, message: "Failed to block user." };
  }
}

/**
 * Polls the backend to check if the current user's account is still active.
 * Returns `false` when the user is blocked or their subscription expired,
 * meaning the app should immediately log them out.
 */
export async function checkAppUserStatus(appUserId: number): Promise<boolean> {
  if (!appUserId) return true;
  try {
    const res = await fetch(`${API_BASE_URL}${ENDPOINTS.checkAppUserStatus(appUserId)}`, {
      method: "GET",
      headers: {
        accept: "*/*",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
    });
    if (!res.ok) return true; // network error → don't force logout
    const text = (await res.text()).trim();
    // Endpoint returns "true" / "false" as plain text
    return text !== "false";
  } catch {
    return true; // network error → don't force logout
  }
}

async function request<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      accept: "*/*",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(formatHttpError(res.status, text));
  }
  return parseBody<T>(res);
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "GET",
    headers: {
      accept: "*/*",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(formatHttpError(res.status, text));
  }
  return parseBody<T>(res);
}

/**
 * Reads the response body as text and attempts to parse it as JSON. The
 * backend's SaveApplicants/SaveAppUser endpoints return plain text strings,
 * so a failed JSON.parse must not throw.
 */
function formatHttpError(status: number, text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (parsed && typeof parsed.message === "string" && parsed.message.trim()) {
        return parsed.message;
      }
      if (parsed && typeof parsed.title === "string" && parsed.title.trim()) {
        return parsed.title;
      }
    } catch {
      // Fall through to the raw body text.
    }
  }
  return trimmed ? trimmed : `Request failed (${status}).`;
}

async function parseBody<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (text.trim().length === 0) return "" as unknown as T;
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return text as unknown as T;
    }
  }
  return text as unknown as T;
}

/**
 * Fetches the list of active courses from the backend for use in the
 * registration form's searchable course dropdown.
 */
export async function getActiveCourses(): Promise<CourseInfo[]> {
  const data = await get<unknown>(ENDPOINTS.getActiveCourses);
  if (!Array.isArray(data)) return [];
  return data
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const c = it as Record<string, unknown>;
      // The backend serializes its `CoursePhotourl` property as `coursePhotourl`
      // (only the first letter is lower-cased); accept the explicitly-cased
      // variant too in case a future model renames it to `CoursePhotoUrl`.
      const photo =
        typeof c.coursePhotourl === "string"
          ? c.coursePhotourl
          : typeof c.coursePhotoUrl === "string"
            ? c.coursePhotoUrl
            : "";
      return {
        courseId: Number(c.courseId) || 0,
        courseCode: typeof c.courseCode === "string" ? c.courseCode : "",
        courseName: typeof c.courseName === "string" ? c.courseName : "",
        isActive: typeof c.isActive === "boolean" ? c.isActive : true,
        isForMobile:
          typeof c.isForMobile === "boolean" ? c.isForMobile : undefined,
        saleRate: Number(c.saleRate) || 0,
        discount: Number(c.discount) || 0,
        price30Days: Number(c.price30Days) || 0,
        price45Days: Number(c.price45Days) || 0,
        price60Days: Number(c.price60Days) || 0,
        price90Days: Number(c.price90Days) || 0,
        courseUrl: typeof c.courseUrl === "string" ? c.courseUrl : "",
        coursePhotoUrl: photo,
      };
    })
    .filter((c) => c.courseId > 0);
}

/**
 * Builds an absolute URL for a course material file. The backend stores
 * relative paths like "Uploads/guid-file.pdf" and serves them statically at
 * the site root (outside /api).
 */
export function coursePdfUrl(courseUrl?: string): string | null {
  if (!courseUrl) return null;
  if (/^https?:\/\//i.test(courseUrl)) return courseUrl;
  const base = API_BASE_URL.replace(/\/api\/?$/, "");
  return `${base}/${courseUrl.replace(/^\/+/, "")}`;
}

/**
 * Builds an absolute URL for a course thumbnail. The backend stores the photo
 * as a relative "Uploads/CoursePhoto-…" path served from the site root, so it
 * follows the same resolution rules as course materials.
 */
export function courseImageUrl(coursePhotoUrl?: string): string | null {
  return coursePdfUrl(coursePhotoUrl);
}

/**
 * Fetches the list of course materials (PDFs, MCQs, etc.) for a course using
 * the Course API's GetCourseMaterial endpoint.
 */
export async function getCourseMaterials(courseId: number): Promise<CourseMaterialInfo[]> {
  const data = await get<unknown>(ENDPOINTS.getCourseMaterials(courseId));
  if (!Array.isArray(data)) return [];
  return data
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const m = it as Record<string, unknown>;
      return {
        courseId: Number(m.courseId) || 0,
        courseMaterialId: Number(m.courseMaterialId) || 0,
        materialType: typeof m.materialType === "string" ? m.materialType : "",
        courseUrl: typeof m.courseUrl === "string" ? m.courseUrl : "",
        fileName: typeof m.fileName === "string" ? m.fileName : "",
        courseName: typeof m.courseName === "string" ? m.courseName : "",
        questions: typeof m.questions === "number" ? m.questions : undefined,
      };
    })
    .filter((m) => m.courseMaterialId > 0);
}

export type MaterialCategory = "PDF" | "Video" | "Audio";

const VIDEO_EXT = /\.(mp4|mov|mkv|webm|m4v|avi|3gp|flv|wmv)(?:[?#]|$)/i;
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|opus|flac|amr)(?:[?#]|$)/i;
const PDF_EXT = /\.pdf(?:[?#]|$)/i;

/**
 * Buckets a course material into PDF / Video / Audio. The admin-set
 * `materialType` is authoritative; the file extension is only a fallback so
 * older rows (or links without a stored type) still land in the right list.
 * "Text", "MCQS" and anything without a playable file return null.
 */
export function categorizeMaterial(m: CourseMaterialInfo): MaterialCategory | null {
  const type = (m.materialType || "").trim().toLowerCase();
  if (type === "pdf") return "PDF";
  if (type === "video") return "Video";
  if (type === "audio") return "Audio";
  if (type === "text" || type === "mcqs") return null;
  // No usable type: fall back to the file extension on the URL path.
  const path = (m.courseUrl || "").split(/[?#]/)[0];
  if (VIDEO_EXT.test(path)) return "Video";
  if (AUDIO_EXT.test(path)) return "Audio";
  if (PDF_EXT.test(path)) return "PDF";
  return null;
}

export interface CourseMaterialSource {
  /** Absolute URL the native player can request. */
  url: string;
  /** Optional headers (auth) to send with the request, for the stream fallback. */
  headers?: Record<string, string>;
}

/**
 * Resolves a playable source for a course material (video or audio). Prefers
 * the short-lived presigned R2 URL, which needs no auth header — the native
 * media players can fetch it directly. When presigning is unavailable the
 * backend hands back its authenticated stream path, so we re-prefix it with the
 * API origin and attach the bearer token the players will send.
 */
export async function getCourseMaterialPlaySource(
  materialId: number
): Promise<CourseMaterialSource | null> {
  if (!materialId) return null;
  const data = await get<unknown>(ENDPOINTS.getCourseMaterialPlayUrl(materialId));
  const r = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const downloadUrl = typeof r.downloadUrl === "string" ? r.downloadUrl.trim() : "";
  if (!downloadUrl) return null;
  if (r.direct === true) return { url: downloadUrl };
  const origin = API_BASE_URL.replace(/\/api\/?$/, "");
  const url = /^https?:\/\//i.test(downloadUrl)
    ? downloadUrl
    : `${origin}${downloadUrl.startsWith("/") ? "" : "/"}${downloadUrl}`;
  return {
    url,
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
  };
}

export interface CountryInfo {
  countryId: number;
  coutryName: string;
}

/**
 * Fetches the list of countries from the backend for use in the
 * registration form's searchable country dropdown.
 */
export async function getCountries(): Promise<CountryInfo[]> {
  const data = await get<unknown>(ENDPOINTS.getCountryName);
  if (!Array.isArray(data)) return [];
  return data
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const c = it as Record<string, unknown>;
      return {
        countryId: Number(c.countryId) || 0,
        coutryName: typeof c.coutryName === "string" ? c.coutryName : "",
      };
    })
    .filter((c) => c.countryId > 0 && c.coutryName.length > 0);
}

export interface LoginResult {
  isValid: boolean;
  response: string;
  username: string;
  appUserId: number;
  name: string;
  mobile: string;
  email: string;
  address: string;
  applicantId: number;
  userToken: string;
  courseId?: number;
  isAIAllowed: boolean;
  planStatus?: string;
  isTrial?: boolean;
  isPaymentComplete?: boolean;
}

/**
 * Authenticates an AppUser against the backend. Returns the first result from
 * the API's LoginModel list, throwing if the credentials are invalid.
 */
export async function loginAppUser({
  username,
  password,
  deviceId = "mobile-app",
}: {
  username: string;
  password: string;
  deviceId?: string;
}): Promise<LoginResult> {
  const data = await request<unknown>(ENDPOINTS.loginAppUser, {
    username,
    password,
    deviceId,
  });
  const list = Array.isArray(data) ? data : [];
  const first = list[0];
  if (!first || typeof first !== "object") {
    throw new Error("Invalid response from server.");
  }
  const row = first as Record<string, unknown>;
  const isValid = Boolean(row.isValid);
  if (!isValid) {
    throw new Error(
      typeof row.response === "string" && row.response.trim()
        ? row.response
        : "Invalid username or password."
    );
  }
  const userToken = typeof row.userToken === "string" ? row.userToken : "";
  // Set the Bearer token immediately so follow-up calls made before
  // AppContext.login runs (e.g. getUserDetailById) are authenticated.
  if (userToken) setSessionToken(userToken);

  return {
    isValid: true,
    response:
      typeof row.response === "string" ? row.response : "Welcome",
    username: typeof row.username === "string" ? row.username : "",
    appUserId: Number(row.appUserId) || 0,
    name: typeof row.name === "string" ? row.name : "",
    mobile: typeof row.mobile === "string" ? row.mobile : "",
    email: typeof row.email === "string" ? row.email : "",
    address:
      typeof row.address === "string" ? row.address : "",
    applicantId: Number(row.applicantId) || 0,
    userToken,
    isAIAllowed: row.isAIAllowed !== false,
    planStatus: typeof row.planStatus === "string" ? row.planStatus : undefined,
    isTrial: typeof row.isTrial === "boolean" ? row.isTrial : undefined,
    isPaymentComplete: typeof row.isPaymentComplete === "boolean" ? row.isPaymentComplete : undefined,
  };
}

export interface RegisterApplicantInput {
  firstName: string;
  lastName: string;
  mobile: string;
  otherMobile: string;
  address: string;
  email: string;
  userName: string;
  password: string;
  courseId: number;
  courseName: string;
  countryId: number;
  applyForCountry: number;
  durationDays?: number;
  /** Explicit plan choice: "trial" grants a real 5-day trial; "pro" starts unpaid (0 days). */
  planType?: "trial" | "pro";
}

/**
 * Registers an Applicant via SaveApplicants, then immediately registers the
 * corresponding AppUser (same request time) using the applicant's returned
 * identifiers. The server enforces the 5-day trial / 0-day pending rules.
 */
export async function registerApplicantWithAppUser(input: RegisterApplicantInput): Promise<{
  applicantId: number;
  appUserId: number;
  planStatus?: string;
  expiryDate?: string;
  isPaymentComplete?: boolean;
}> {
  const now = new Date();
  const planType = input.planType === "trial" ? "trial" : "pro";
  const isTrial = planType === "trial";
  const durationDays = isTrial ? 5 : 0;
  const expiryDate = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

  const registrationNo = `TR-${Date.now().toString().slice(-6)}`;

  const applicantBody: ApplicantRequest & { durationDays: number; planType: string } = {
    recordId: 0,
    applicantId: 0,
    registrationNo,
    firstName: input.firstName,
    lastName: input.lastName,
    mobile: input.mobile,
    otherMobile: input.otherMobile,
    address: input.address,
    email: input.email,
    createdOn: now.toISOString(),
    registrationDate: now.toISOString(),
    expiryDate: expiryDate.toISOString(),
    userNo: 0,
    photoUrl: "",
    applyForCountry: input.applyForCountry,
    countryId: input.countryId,
    courseId: input.courseId,
    courseName: input.courseName
      ? [
          {
            courseId: input.courseId,
            courseName: input.courseName,
            courseCode: input.courseName,
            isActive: true,
          },
        ]
      : [],
    isActive: isTrial,
    course: input.courseName,
    appUserId: 0,
    messages: 0,
    courseMD: {
      courseId: input.courseId,
      courseCode: input.courseName,
      courseName: input.courseName,
      isActive: true,
    },
    durationDays,
    planType,
  };

  const applicant = await request<Record<string, unknown>>(
    ENDPOINTS.saveApplicants,
    applicantBody
  );
  if (!applicant || typeof applicant !== "object" || applicant.succeeded === false) {
    throw new Error(
      (applicant && typeof applicant.message === "string" && applicant.message) ||
        "Registration failed. Please try again."
    );
  }
  const applicantId = Number(applicant.applicantId) || 0;
  if (applicantId <= 0) {
    throw new Error("Registration failed: server did not return an applicant id.");
  }

  const appUserBody: AppUserRequest = {
    recordId: 0,
    registrationNo,
    firstName: input.firstName,
    lastName: input.lastName,
    mobile: input.mobile,
    otherMobile: input.otherMobile,
    address: input.address,
    email: input.email,
    createdOn: now.toISOString(),
    registrationDate: now.toISOString(),
    expiryDate: expiryDate.toISOString(),
    userNo: 0,
    photoUrl: "",
    applyForCountry: input.applyForCountry,
    countryId: input.countryId,
    courseId: input.courseId,
    courseName: input.courseName
      ? [
          {
            courseId: input.courseId,
            courseName: input.courseName,
            courseCode: input.courseName,
            isActive: true,
          },
        ]
      : [],
    isActive: isTrial,
    course: input.courseName,
    messages: 0,
    courseMD: DEFAULT_COURSE_MD,
    appUserRecordId: 0,
    appUserId: 0,
    applicantId,
    status: true,
    createOn: now.toISOString(),
    loginOn: now.toISOString(),
    deviceId: "",
    userName: input.userName,
    password: input.password,
    token: "",
    dateTime: now.toISOString(),
    imageUrl: "",
  };

  const appUser = await request<Record<string, unknown>>(
    ENDPOINTS.saveAppUser,
    appUserBody
  );
  if (!appUser || typeof appUser !== "object" || appUser.succeeded === false) {
    throw new Error(
      (appUser && typeof appUser.message === "string" && appUser.message) ||
        "Could not create your login. Please try signing in or contact support."
    );
  }
  const appUserId = Number(appUser.appUserId) || 0;
  if (appUserId <= 0) {
    throw new Error("Account created, but login details could not be issued.");
  }

  return {
    applicantId,
    appUserId,
    planStatus: typeof applicant.planStatus === "string" ? applicant.planStatus : undefined,
    expiryDate: typeof applicant.expiryDate === "string" ? applicant.expiryDate : expiryDate.toISOString(),
    isPaymentComplete: typeof appUser.isPaymentComplete === "boolean" ? appUser.isPaymentComplete : false,
  };
}

export interface ApplicantCourse {
  courseId: number;
  courseCode: string;
  courseName: string;
  courseUrl: string;
  questions: number;
  courseMaterial: unknown[];
}

/**
 * Fetches the registered course(s) for the given AppUser (not the applicant).
 * Backend maps the AppUser to the applicant's course selection.
 */
export async function getApplicantCourses(appUserId: number): Promise<ApplicantCourse[]> {
  const data = await get<unknown>(ENDPOINTS.getApplicantCourses(appUserId));
  if (!Array.isArray(data)) return [];
  return data
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const c = it as Record<string, unknown>;
      return {
        courseId: Number(c.courseId) || 0,
        courseCode: typeof c.courseCode === "string" ? c.courseCode : "",
        courseName: typeof c.courseName === "string" ? c.courseName : "",
        courseUrl: typeof c.courseUrl === "string" ? c.courseUrl : "",
        questions: Number(c.questions) || 0,
        courseMaterial: Array.isArray(c.courseMaterial) ? c.courseMaterial : [],
      };
    })
    .filter((c) => c.courseId > 0);
}

export interface UserDetailInfo {
  appUserId: number;
  applicantId: number;
  userName: string;
  courseId: number;
  courseName: string;
  status: boolean;
  deviceId: string;
  registrationDate?: string;
  expiryDate?: string;
  isActive?: boolean;
  planStatus?: string;
  isTrial?: boolean;
  hasFullAccess?: boolean;
  isAIAllowed?: boolean;
  isPaymentComplete?: boolean;
}

/**
 * True when the account was created as a 5-day trial: the expiry is still in
 * the future and the registration→expiry span is ~5 days (not a full
 * subscription). Used to gate exercises/tests/AI during the trial.
 */
export function isTrialByDates(
  registrationDate?: string,
  expiryDate?: string
): boolean {
  if (!registrationDate || !expiryDate) return false;
  const start = new Date(registrationDate).getTime();
  const end = new Date(expiryDate).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  if (Date.now() >= end) return false;
  const spanDays = (end - start) / (24 * 60 * 60 * 1000);
  return spanDays > 0 && spanDays <= 6;
}

/**
 * Fetches a user's profile + their registered course via
 * AppUser/GetDetailOfUserById/{appUserId}. Returns the courseId the app
 * should use when loading exercises.
 */
export async function getUserDetailById(appUserId: number): Promise<UserDetailInfo | null> {
  const data = await get<unknown>(ENDPOINTS.getUserDetailById(appUserId));
  if (!data || typeof data !== "object") return null;
  const r = data as Record<string, unknown>;
  return {
    appUserId: Number(r.appUserId) || appUserId,
    applicantId: Number(r.applicantId) || 0,
    userName: typeof r.userName === "string" ? r.userName : "",
    courseId: Number(r.courseId) || 0,
    courseName: typeof r.courseName === "string" ? r.courseName : "",
    status: r.status !== false,
    deviceId: typeof r.deviceId === "string" ? r.deviceId : "",
    registrationDate:
      typeof r.registrationDate === "string" ? r.registrationDate : undefined,
    expiryDate: typeof r.expiryDate === "string" ? r.expiryDate : undefined,
    isActive: typeof r.isActive === "boolean" ? r.isActive : undefined,
    planStatus: typeof r.planStatus === "string" ? r.planStatus : undefined,
    isTrial: typeof r.isTrial === "boolean" ? r.isTrial : undefined,
    hasFullAccess: typeof r.hasFullAccess === "boolean" ? r.hasFullAccess : undefined,
    isAIAllowed: typeof r.isAIAllowed === "boolean" ? r.isAIAllowed : undefined,
    isPaymentComplete: typeof r.isPaymentComplete === "boolean" ? r.isPaymentComplete : undefined,
  };
}

export interface ChangePlanInput {
  appUserId: number;
  fromDate?: string;
  toDate: string;
}

export interface ChangePlanResult {
  succeeded: boolean;
  message: string;
  registrationDate?: string;
  expiryDate?: string;
  isActive?: boolean;
}

/**
 * Changes the applicant's active plan (Trial → Pro) by setting the Pro
 * activation date range. Returns the new registration/expiry dates.
 */
export async function changePlan(input: ChangePlanInput): Promise<ChangePlanResult> {
  const data = await request<unknown>(ENDPOINTS.changePlan, input);
  const r = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  return {
    succeeded: r.succeeded !== false,
    message: typeof r.message === "string" ? r.message : "",
    registrationDate:
      typeof r.registrationDate === "string" ? r.registrationDate : undefined,
    expiryDate: typeof r.expiryDate === "string" ? r.expiryDate : undefined,
    isActive: typeof r.isActive === "boolean" ? r.isActive : undefined,
  };
}

export interface RequestProUpgradeResult {
  succeeded: boolean;
  emailSent: boolean;
  status?: string;
  message: string;
}

/**
 * Sends the trial user's "upgrade to Pro" request to the owner for approval.
 * The server only records the request + emails the owner — the plan is NOT
 * changed here. The owner approves it in the admin panel, so the user stays
 * on trial until then.
 */
export async function requestProUpgrade(
  appUserId: number
): Promise<RequestProUpgradeResult> {
  const data = await request<unknown>(ENDPOINTS.requestProUpgrade, { appUserId });
  const r = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  return {
    succeeded: r.succeeded === true,
    emailSent: r.emailSent === true,
    status: typeof r.status === "string" ? r.status : undefined,
    message: typeof r.message === "string" ? r.message : "",
  };
}

export type ProRequestStatus = "Pending" | "Approved" | "Rejected";

export interface MyProRequestInfo {
  status: ProRequestStatus | null;
  requestedOn?: string;
  resolvedOn?: string;
}

/**
 * Latest Pro-upgrade request raised by this user, so the settings screen can
 * show "pending approval" instead of letting them re-send it. Returns null
 * when there is no request yet (or the endpoint is unavailable).
 */
export async function getMyProRequest(
  appUserId: number
): Promise<MyProRequestInfo | null> {
  try {
    const data = await get<unknown>(ENDPOINTS.myProRequest(appUserId));
    if (!data || typeof data !== "object") return null;
    const r = data as Record<string, unknown>;
    const status =
      r.status === "Pending" || r.status === "Approved" || r.status === "Rejected"
        ? r.status
        : null;
    return {
      status,
      requestedOn: typeof r.requestedOn === "string" ? r.requestedOn : undefined,
      resolvedOn: typeof r.resolvedOn === "string" ? r.resolvedOn : undefined,
    };
  } catch {
    // Older backends don't have this endpoint — degrade to no status.
    return null;
  }
}

/* ------------------------------------------------------------------ *
 * Stripe payments (Pro subscription + course purchases)
 * ------------------------------------------------------------------ */

export interface StripePlanInfo {
  /** True when the server has Stripe credentials configured. */
  configured: boolean;
  /** Publishable key (pk_...) the native SDK is initialized with. */
  publishableKey: string;
  /** Price of one Pro month, in the smallest currency unit. */
  amountCents: number;
  currency: string;
  /** Months of Pro granted per payment (the app only sells 1). */
  months: number;
  /** True when the AI Assistant add-on can be offered at checkout. */
  aiAssistantAvailable: boolean;
  /** Price of the AI Assistant add-on, in the smallest currency unit. */
  aiAssistantAmountCents: number;
  /** USD base of the add-on (for "just $10" style copy). */
  aiAssistantUsd: number;
}

/**
 * Reads the Stripe publishable key / Pro price the server is configured with,
 * so the paywall never hardcodes either. Falls back to a safe "not configured"
 * shape when the endpoint is unreachable.
 */
export async function getStripePlan(): Promise<StripePlanInfo> {
  try {
    const data = await get<unknown>(ENDPOINTS.stripePlan);
    const r = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
    const publishableKey =
      typeof r.publishableKey === "string" ? r.publishableKey.trim() : "";
    return {
      configured: r.configured === true,
      // Stripe.js / the native SDK reject secret keys; only accept pk_*.
      publishableKey: publishableKey.startsWith("pk_") ? publishableKey : "",
      amountCents: typeof r.amountCents === "number" ? r.amountCents : 0,
      currency: typeof r.currency === "string" ? r.currency : "USD",
      months: typeof r.months === "number" && r.months > 0 ? r.months : 1,
      aiAssistantAvailable: r.aiAssistantAvailable === true,
      aiAssistantAmountCents:
        typeof r.aiAssistantAmountCents === "number" ? r.aiAssistantAmountCents : 0,
      aiAssistantUsd: typeof r.aiAssistantUsd === "number" ? r.aiAssistantUsd : 10,
    };
  } catch {
    return {
      configured: false,
      publishableKey: "",
      amountCents: 0,
      currency: "USD",
      months: 1,
      aiAssistantAvailable: false,
      aiAssistantAmountCents: 0,
      aiAssistantUsd: 10,
    };
  }
}

export interface StripeIntentionInput {
  appUserId: number;
  /** Optional: the course bought from the course store. */
  courseId?: number;
  /** Optional: include the AI Assistant add-on in this payment. */
  includeAIAssistant?: boolean;
  /** Optional: access duration (30/45/60/90 days) for a course purchase. */
  durationDays?: number;
}

export interface StripeIntentionResult {
  succeeded: boolean;
  configured: boolean;
  /** Passed straight to the native Stripe SDK to open the PaymentSheet. */
  clientSecret?: string;
  publishableKey?: string;
  paymentIntentId?: string;
  amountCents?: number;
  currency?: string;
  months?: number;
  includeAIAssistant?: boolean;
  aiAssistantAmountCents?: number;
  message: string;
}

/**
 * Asks the backend to create a Stripe PaymentIntent. The server prices it from
 * the course object (or the Pro price) and returns the `clientSecret` the
 * native SDK needs to open the PaymentSheet.
 */
export async function createStripePaymentIntent(
  input: StripeIntentionInput
): Promise<StripeIntentionResult> {
  const data = await request<unknown>(ENDPOINTS.stripeCreatePaymentIntent, input);
  const r = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  return {
    succeeded: r.succeeded === true,
    configured: r.configured === true,
    clientSecret: typeof r.clientSecret === "string" ? r.clientSecret : undefined,
    publishableKey: typeof r.publishableKey === "string" ? r.publishableKey : undefined,
    paymentIntentId: typeof r.paymentIntentId === "string" ? r.paymentIntentId : undefined,
    amountCents: typeof r.amountCents === "number" ? r.amountCents : undefined,
    currency: typeof r.currency === "string" ? r.currency : undefined,
    months: typeof r.months === "number" ? r.months : undefined,
    includeAIAssistant: r.includeAIAssistant === true,
    aiAssistantAmountCents:
      typeof r.aiAssistantAmountCents === "number" ? r.aiAssistantAmountCents : undefined,
    message: typeof r.message === "string" ? r.message : "",
  };
}

export interface StripeConfirmInput {
  appUserId: number;
  /** Stripe PaymentIntent id reported by the native SDK, when available. */
  paymentIntentId?: string;
  courseId?: number;
  /** Set when the AI Assistant add-on was part of this payment. */
  includeAIAssistant?: boolean;
  /** Optional: access duration (30/45/60/90 days) for a course purchase. */
  durationDays?: number;
  /** Set when keeping already-enrolled courses (e.g. free course add). */
  preserveExistingCourses?: boolean;
}

export interface StripeConfirmResult {
  succeeded: boolean;
  verified: boolean;
  pending: boolean;
  isActive?: boolean;
  isAIAllowed?: boolean;
  planStatus?: string;
  expiryDate?: string;
  message: string;
}

/**
 * Tells the backend a Stripe payment finished. The server re-checks the
 * PaymentIntent with Stripe before granting access, so a spoofed client
 * response can't unlock an account.
 */
export async function confirmStripePayment(
  input: StripeConfirmInput
): Promise<StripeConfirmResult> {
  const data = await request<unknown>(ENDPOINTS.stripeConfirm, input);
  const r = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  return {
    succeeded: r.succeeded === true,
    verified: r.verified === true,
    pending: r.pending === true,
    isActive: typeof r.isActive === "boolean" ? r.isActive : undefined,
    isAIAllowed: typeof r.isAIAllowed === "boolean" ? r.isAIAllowed : undefined,
    planStatus: typeof r.planStatus === "string" ? r.planStatus : undefined,
    expiryDate: typeof r.expiryDate === "string" ? r.expiryDate : undefined,
    message: typeof r.message === "string" ? r.message : "",
  };
}

export interface ExerciseInfo {
  exerciseRecordId: number;
  exercise: string;
  startFrom: number;
  endFrom: number;
}

function mapExercises(data: unknown): ExerciseInfo[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const c = it as Record<string, unknown>;
      return {
        exerciseRecordId: Number(c.exerciseRecordId) || 0,
        exercise: typeof c.exercise === "string" ? c.exercise : "",
        startFrom: Number(c.startFrom) || 0,
        endFrom: Number(c.endFrom) || 0,
      };
    })
    .filter((c) => c.exerciseRecordId > 0);
}

/**
 * Fetches the exercises for a course. Exercises are ranges of question ids
 * (startFrom..endFrom) that must line up with the course's actual question
 * count: the course-aware endpoint computes ranges from the questions that
 * exist (50-question blocks, last block clamped to the total), and as a
 * safety net we also clamp to the real count here, so no exercise ever
 * points past the pool and every question stays reachable.
 */
export async function getAllExercises(courseId?: number): Promise<ExerciseInfo[]> {
  if (courseId && courseId > 0) {
    try {
      return await getExercisesForCourse(courseId);
    } catch {
      // Backend may not have the course-aware endpoint deployed yet; fall back
      // to the global list (filtered/clamped to this course's question count).
    }
  }
  const data = await get<unknown>(ENDPOINTS.getAllExercises);
  let list = mapExercises(data);
  if (courseId && courseId > 0) {
    list = await clampToCourse(list, courseId);
  }
  return list;
}

async function getExercisesForCourse(courseId: number): Promise<ExerciseInfo[]> {
  const data = await get<unknown>(ENDPOINTS.getAllExercisesForCourse(courseId));
  const list = mapExercises(data);
  return clampToCourse(list, courseId);
}

async function clampToCourse(
  list: ExerciseInfo[],
  courseId: number
): Promise<ExerciseInfo[]> {
  try {
    const { questionCount } = await getExerciseQuestionCount(courseId);
    if (questionCount > 0) {
      return list
        .filter((e) => e.startFrom > 0 && e.startFrom <= questionCount)
        .map((e) => ({
          ...e,
          endFrom: Math.min(e.endFrom, questionCount),
        }));
    }
  } catch {
    // Count lookup is best-effort; keep the raw list when it fails.
  }
  return list;
}

export interface QuestionCountResult {
  courseId: number;
  questionCount: number;
}

/**
 * Fetches the total question count for a given courseId.
 */
export async function getExerciseQuestionCount(courseId: number): Promise<QuestionCountResult> {
  const data = await get<unknown>(ENDPOINTS.getExerciseQuestionCount(courseId));
  if (!data || typeof data !== "object") return { courseId, questionCount: 0 };
  const r = data as Record<string, unknown>;
  return {
    courseId: Number(r.courseId) || courseId,
    questionCount: Number(r.questionCount) || 0,
  };
}

export interface TakeQuestion {
  questionId: number;
  questionContent: string;
  rightOption: number;
  options: string[];
  explanation: string;
}

export interface ExplainQuestionInput {
  question: string;
  options: string[];
  prompt: string;
  maxWords?: number;
}

export interface ExplainQuestionResult {
  succeeded: boolean;
  message?: string;
  answer?: string;
}

/**
 * Sends a student's question + custom prompt to the backend AI tutor
 * and returns a short, exam-focused explanation. The returned answer
 * is rendered read-only (never mutates exercise state).
 */
export async function explainQuestion(
  input: ExplainQuestionInput
): Promise<ExplainQuestionResult> {
  const data = await request<unknown>(ENDPOINTS.explainQuestion, input);
  if (!data || typeof data !== "object") {
    return { succeeded: false, message: "Invalid response from server." };
  }
  const r = data as Record<string, unknown>;
  return {
    succeeded: r.succeeded !== false,
    message: typeof r.message === "string" ? r.message : "",
    answer: typeof r.answer === "string" ? r.answer : "",
  };
}

/**
 * Fetches the questions of an exercise range for a course via
 * TakeExercise/{start},{end},{courseId}. The backend returns flat rows with
 * columns Option1..Option8 and a RightOption (1-based) index.
 */
export async function takeExercise(
  start: number,
  end: number,
  courseId: number
): Promise<TakeQuestion[]> {
  const data = await get<unknown>(ENDPOINTS.takeExercise(start, end, courseId));
  if (!Array.isArray(data)) return [];
  return data
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const r = it as Record<string, unknown>;
      const options: string[] = [];
      for (let i = 1; i <= 8; i++) {
        const key = `option${i}`;
        const val = typeof r[key] === "string" ? (r[key] as string).trim() : "";
        if (val) options.push(val);
      }
      if (options.length === 0) {
        const legacy = ["option1", "option2", "option3", "option4"]
          .map((key) => (typeof r[key] === "string" ? (r[key] as string) : ""))
          .filter((o) => o.trim().length > 0);
        options.push(...legacy);
      }
      return {
        questionId: Number(r.questionId) || 0,
        questionContent:
          typeof r.questionContent === "string" ? r.questionContent : "",
        rightOption: Number(r.rightOption) || 0,
        options,
        explanation:
          typeof r.explanation === "string" ? r.explanation.trim() : "",
      };
    })
    .filter((c) => c.questionId > 0 && c.options.length > 0);
}

export interface ReadingTimeRow {
  appUserId: number;
  courseId: number;
  exerciseStart: number;
  exerciseEnd: number;
  totalSeconds: number;
}

/**
 * Adds a delta of reading seconds to an exercise for a user (upsert). The
 * backend adds `seconds` to the stored TotalSeconds and returns the new total.
 */
export async function saveReadingTime(input: {
  appUserId: number;
  courseId: number;
  exerciseStart: number;
  exerciseEnd: number;
  seconds: number;
}): Promise<{ succeeded: boolean; totalSeconds: number }> {
  const data = await request<unknown>(ENDPOINTS.saveReadingTime, input);
  if (!data || typeof data !== "object") {
    return { succeeded: false, totalSeconds: 0 };
  }
  const r = data as Record<string, unknown>;
  return {
    succeeded: r.succeeded !== false,
    totalSeconds: Number(r.totalSeconds) || 0,
  };
}

/**
 * Fetches all reading-time rows for a user (one per exercise range).
 */
export async function getAllReadingTime(appUserId: number): Promise<ReadingTimeRow[]> {
  const data = await get<unknown>(ENDPOINTS.getAllReadingTime(appUserId));
  if (!Array.isArray(data)) return [];
  return data.filter((it) => it && typeof it === "object").map((it) => {
      const r = it as Record<string, unknown>;
      return {
        appUserId: Number(r.appUserId) || 0,
        courseId: Number(r.courseId) || 0,
        exerciseStart: Number(r.exerciseStart) || 0,
        exerciseEnd: Number(r.exerciseEnd) || 0,
        totalSeconds: Number(r.totalSeconds) || 0,
      };
    });
}

/**
 * Fetches the reading-time row for a single exercise range. Returns a zeroed
 * row when the user has not started that exercise yet.
 */
export async function getReadingTime(
  appUserId: number,
  courseId: number,
  start: number,
  end: number
): Promise<ReadingTimeRow | null> {
  const data = await get<unknown>(ENDPOINTS.getReadingTime(appUserId, courseId, start, end));
  if (!data || typeof data !== "object") return null;
  const r = data as Record<string, unknown>;
  return {
    appUserId: Number(r.appUserId) || appUserId,
    courseId: Number(r.courseId) || courseId,
    exerciseStart: Number(r.exerciseStart) || start,
    exerciseEnd: Number(r.exerciseEnd) || end,
    totalSeconds: Number(r.totalSeconds) || 0,
  };
}

export interface ExerciseCompleteInput {
  appUserId: number;
  courseId: number;
  exerciseStart: number;
  exerciseEnd: number;
  questions: number;
  rightQuestions: number;
}

/**
 * Records that the user finished an exercise so it counts towards their KPI.
 * Best-effort: a failure (e.g. the KPI table not migrated yet) never blocks
 * the exercise flow.
 */
export async function markExerciseComplete(input: ExerciseCompleteInput): Promise<boolean> {
  try {
    const data = await request<unknown>(ENDPOINTS.markExerciseComplete, input);
    if (!data || typeof data !== "object") return false;
    return (data as Record<string, unknown>).succeeded !== false;
  } catch {
    return false;
  }
}

export interface UserKpi {
  appUserId: number;
  readingSeconds: number;
  lessonsStarted: number;
  exercisesCompleted: number;
  testsTaken: number;
  testsCompleted: number;
  testsPassed: number;
  testsInProgress: number;
  avgScore: number;
  bestScore: number;
  totalQuestions: number;
  totalRightAnswers: number;
  overallScore: number;
  lastTestDate: string | null;
  lastResult: string;
}

/**
 * Fetches the KPI figures calculated by the API for a user: reading time,
 * exercises completed, tests taken and the results of those tests.
 */
export async function getUserKpi(appUserId: number): Promise<UserKpi> {
  const data = await get<unknown>(ENDPOINTS.getUserKpi(appUserId));
  const r = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  return {
    appUserId: Number(r.appUserId) || appUserId,
    readingSeconds: Number(r.readingSeconds) || 0,
    lessonsStarted: Number(r.lessonsStarted) || 0,
    exercisesCompleted: Number(r.exercisesCompleted) || 0,
    testsTaken: Number(r.testsTaken) || 0,
    testsCompleted: Number(r.testsCompleted) || 0,
    testsPassed: Number(r.testsPassed) || 0,
    testsInProgress: Number(r.testsInProgress) || 0,
    avgScore: Number(r.avgScore) || 0,
    bestScore: Number(r.bestScore) || 0,
    totalQuestions: Number(r.totalQuestions) || 0,
    totalRightAnswers: Number(r.totalRightAnswers) || 0,
    overallScore: Number(r.overallScore) || 0,
    lastTestDate: typeof r.lastTestDate === "string" ? (r.lastTestDate as string) : null,
    lastResult: typeof r.lastResult === "string" ? r.lastResult : "No tests yet",
  };
}

export interface UserTestInfo {
  testId: number;
  courseId: number;
  courseName: string;
  isCompleted: boolean;
  testDate: string | null;
  questions: number;
  duration: number;
  rightQuestions: number;
  remarks: string;
  percentage: number;
  answeredQuestions: number;
  testStartTime: string | null;
}

/**
 * Fetches the test list for an AppUser. `answeredQuestions` is the number of
 * questions with a saved answer (0 for tests never opened).
 */
export async function getUserTests(appUserId: number): Promise<UserTestInfo[]> {
  const data = await get<unknown>(ENDPOINTS.getUserTests(appUserId));
  if (!Array.isArray(data)) return [];
  return data
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const r = it as Record<string, unknown>;
      const total = Number(r.questions) || 0;
      const right = Number(r.rightQuestions) || 0;
      return {
        testId: Number(r.testId) || 0,
        courseId: Number(r.courseId) || 0,
        courseName: typeof r.courseName === "string" ? r.courseName : "",
        isCompleted: r.isCompleted === true || r.isCompleted === "true",
        testDate: typeof r.testDate === "string" ? (r.testDate as string) : null,
        questions: total,
        duration: Number(r.duration) || 0,
        rightQuestions: right,
        remarks: typeof r.remarks === "string" ? (r.remarks as string) : "",
        percentage: total > 0 ? Math.round((right / total) * 100) : Number(r.percentage) || 0,
        answeredQuestions: Number(r.answeredQuestions) || 0,
        testStartTime: typeof r.testStartTime === "string" ? (r.testStartTime as string) : null,
      };
    });
}

export interface PrepareTestInput {
  courseId: number;
  questions: number;
  duration: number;
  applicantId: number[];
  createdBy?: number;
  testDate?: string;
}

/**
 * Creates a fresh test for the current applicant via PrepareTest. The backend
 * picks random questions for the course and returns a plain-text result.
 */
export async function prepareTest(input: PrepareTestInput): Promise<string> {
  const data = await request<unknown>(ENDPOINTS.prepareTest, {
    courseId: input.courseId,
    questions: input.questions,
    duration: input.duration,
    applicantId: input.applicantId,
    createdBy: input.createdBy || 0,
    testDate: input.testDate || new Date().toISOString(),
  });
  return typeof data === "string" ? data : JSON.stringify(data);
}

export interface GenerateTestInput {
  appUserId: number;
  courseId: number;
  questions: number;
  duration?: number;
  mode: "random" | "ai";
  difficulty?: string;
}

export interface GenerateTestResult {
  succeeded: boolean;
  message?: string;
  testId?: number;
  durationMinutes?: number;
  questions?: number;
}

/**
 * Creates a test on demand for the current user. `mode` "random" picks
 * questions from the course question bank; "ai" has the backend generate
 * questions at the requested difficulty via OpenAI. The created test is saved
 * server-side and its testId returned so the app can open it immediately.
 */
export async function generateTest(input: GenerateTestInput): Promise<GenerateTestResult> {
  const data = await request<unknown>(ENDPOINTS.generateTest, {
    appUserId: input.appUserId,
    courseId: input.courseId,
    questions: input.questions,
    duration: input.duration || 0,
    mode: input.mode,
    difficulty: input.difficulty || "",
  });
  if (!data || typeof data !== "object") {
    return { succeeded: false, message: "Invalid response from server." };
  }
  const r = data as Record<string, unknown>;
  return {
    succeeded: r.succeeded === true,
    message: typeof r.message === "string" ? (r.message as string) : "",
    testId: Number(r.testId) || 0,
    durationMinutes: Number(r.durationMinutes) || 0,
    questions: Number(r.questions) || 0,
  };
}

export interface TestQuestion {
  testId: number;
  questionId: number;
  questionContent: string;
  rightOption: number;
  option1: string;
  option2: string;
  option3: string;
  option4: string;
  option5?: string;
  option6?: string;
  option7?: string;
  option8?: string;
  isSelected: number;
  answer: string;
  durationMinutes: number;
  testStartTime: string | null;
}

export interface ConductTestResult {
  succeeded: boolean;
  questions: TestQuestion[];
  durationMinutes: number;
  testStartTime: string | null;
}

/**
 * Fetches a test's questions (with saved answers) for the conduct screen.
 * Uses the same camelCase rows as TakeExercise so option text is already
 * HTML-stripped and answer/save comparisons match server-side.
 */
export async function conductTestByUser(testId: number): Promise<ConductTestResult> {
  const data = await get<unknown>(ENDPOINTS.conductTestByUser(testId));
  if (!data || typeof data !== "object") {
    return { succeeded: false, questions: [], durationMinutes: 0, testStartTime: null };
  }
  const r = data as Record<string, unknown>;
  const rows = Array.isArray(r.data) ? r.data : [];
  const questions = rows
    .filter((it) => it && typeof it === "object")
    .map((it) => {
      const q = it as Record<string, unknown>;
      return {
        testId: Number(q.testId) || testId,
        questionId: Number(q.questionId) || 0,
        questionContent: typeof q.questionContent === "string" ? (q.questionContent as string) : "",
        rightOption: Number(q.rightOption) || 0,
        option1: typeof q.option1 === "string" ? (q.option1 as string) : "",
        option2: typeof q.option2 === "string" ? (q.option2 as string) : "",
        option3: typeof q.option3 === "string" ? (q.option3 as string) : "",
        option4: typeof q.option4 === "string" ? (q.option4 as string) : "",
        option5: typeof q.option5 === "string" ? (q.option5 as string) : "",
        option6: typeof q.option6 === "string" ? (q.option6 as string) : "",
        option7: typeof q.option7 === "string" ? (q.option7 as string) : "",
        option8: typeof q.option8 === "string" ? (q.option8 as string) : "",
        isSelected: Number(q.isSelected) || 0,
        answer: typeof q.answer === "string" ? (q.answer as string) : "",
        durationMinutes: Number(q.durationMinutes) || 0,
        testStartTime: typeof q.testStartTime === "string" ? (q.testStartTime as string) : null,
      };
    })
    .filter((q) => q.questionId > 0);
  return {
    succeeded: r.succeeded !== false,
    questions,
    durationMinutes: Number(r.durationMinutes) || 0,
    testStartTime: typeof r.testStartTime === "string" ? (r.testStartTime as string) : null,
  };
}

export interface UserTestAnswerInput {
  testId: number;
  questionId: number;
  isSelected: number;
  answer: string;
}

/**
 * Persists the selected option for a question as the user goes (server-side
 * autosave, matching UserTestUpdate).
 */
export async function userTestUpdate(input: UserTestAnswerInput): Promise<void> {
  await request<unknown>(ENDPOINTS.userTestUpdate, input);
}

/**
 * Marks the test as completed and scores it server-side. Returns the backend's
 * plain-text confirmation.
 */
export async function saveTest(testId: number): Promise<string> {
  const data = await get<unknown>(ENDPOINTS.saveTest(testId));
  return typeof data === "string" ? data : JSON.stringify(data);
}