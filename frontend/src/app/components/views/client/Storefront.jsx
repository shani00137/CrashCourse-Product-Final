import { useEffect, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Check,
  CheckCircle2,
  CreditCard,
  GraduationCap,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MapPin,
  Menu,
  Phone,
  Play,
  Search,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sparkles,
  User,
  UserPlus,
  X
} from "lucide-react";
import {
  clearSession,
  confirmPayment,
  createPaymentIntent,
  getClientSession,
  getClientUserDetail,
  getCountries,
  getPublicCourses,
  getStripe,
  getStripePlan,
  loginClient,
  registerClient,
  resolveAssetUrl,
  resolvePlanStatus
} from "../../../../services/clientService";
import {
  addToCart,
  cartTotal,
  clearCart,
  courseDiscount,
  effectiveRate,
  formatPrice,
  getCart,
  priceForDuration,
  removeFromCart,
  saveCart
} from "../../../../services/clientCart";
import { ClientAccountPage, ClientLoginPage } from "./ClientAccount";

const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-[#C41E3A] focus:ring-4 focus:ring-[#C41E3A]/10";

const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.onlinecrashcourse.app&pcampaignid=web_share";

// Falls back to the Crash Course WhatsApp line so the button always shows;
// override per environment with VITE_WHATSAPP_NUMBER (digits only, with country code).
const WHATSAPP_NUMBER =
  String(import.meta.env.VITE_WHATSAPP_NUMBER || "").replace(/\D/g, "") || "923439506618";
const WHATSAPP_MESSAGE =
  import.meta.env.VITE_WHATSAPP_MESSAGE ||
  "Hi Crash Course! I'd like to know more about your courses.";

function WhatsAppLogo({ className = "" }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
      <path d="M19.11 17.26c-.29-.15-1.71-.84-1.98-.94-.27-.1-.46-.15-.66.15-.2.29-.76.94-.93 1.13-.17.2-.34.22-.63.07-.29-.15-1.23-.45-2.34-1.44-.86-.77-1.44-1.72-1.61-2.01-.17-.29-.02-.45.13-.6.13-.13.29-.34.44-.51.15-.17.2-.29.29-.49.1-.2.05-.37-.02-.51-.07-.15-.66-1.59-.9-2.18-.24-.57-.48-.49-.66-.5h-.56c-.2 0-.51.07-.78.37-.27.29-1.02 1-1.02 2.44 0 1.44 1.05 2.83 1.2 3.03.15.2 2.07 3.16 5.02 4.43.7.3 1.25.48 1.68.61.7.22 1.34.19 1.85.12.56-.08 1.71-.7 1.95-1.37.24-.68.24-1.26.17-1.38-.07-.12-.27-.19-.56-.34z" />
      <path d="M16.01 3C8.83 3 3 8.83 3 16.01c0 2.3.6 4.54 1.74 6.51L3 29l6.64-1.71a13 13 0 0 0 6.37 1.62h.01c7.18 0 13.01-5.83 13.01-13.01C29.03 8.83 23.19 3 16.01 3zm0 23.72h-.01a10.8 10.8 0 0 1-5.51-1.51l-.4-.24-4.09 1.06 1.1-3.99-.26-.41a10.78 10.78 0 0 1-1.66-5.75c0-5.96 4.85-10.81 10.82-10.81 2.89 0 5.61 1.13 7.65 3.17a10.75 10.75 0 0 1 3.17 7.65c0 5.97-4.85 10.82-10.81 10.82z" />
    </svg>
  );
}

function WhatsAppFloatButton() {
  if (!WHATSAPP_NUMBER) return null;
  const href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat with us on WhatsApp"
      className="group fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl shadow-emerald-900/25 transition hover:scale-105 hover:bg-[#1FA855] sm:bottom-6 sm:right-6"
    >
      <span className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-[#25D366]/40" />
      <WhatsAppLogo className="relative h-7 w-7" />
      <span className="pointer-events-none absolute right-full mr-3 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
        Chat on WhatsApp
      </span>
    </a>
  );
}

function PlayStoreButton({ light = false, className = "" }) {
  return (
    <a
      href={PLAY_STORE_URL}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex items-center gap-3 rounded-xl px-4 py-2.5 shadow-sm transition ${
        light
          ? "border border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
          : "bg-slate-950 text-white hover:bg-slate-800"
      } ${className}`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
          light ? "bg-slate-900/5" : "bg-white/10"
        }`}
      >
        <Play size={17} fill="currentColor" />
      </span>
      <span className="flex flex-col text-left leading-none">
        <span className="text-[9px] font-semibold uppercase tracking-[0.14em] opacity-60">
          Get it on
        </span>
        <span className="mt-1 text-sm font-bold">Google Play</span>
      </span>
    </a>
  );
}

function CourseImage({ course, className = "" }) {
  const image = resolveAssetUrl(course.coursePhotoUrl);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [image]);
  if (image && !failed) {
    return (
      <img
        src={image}
        alt={course.courseName || "Course"}
        className={`h-full w-full object-cover ${className}`}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-rose-50 via-white to-amber-50 ${className}`}>
      <GraduationCap size={42} className="text-[#C41E3A]/50" />
    </div>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/store" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C41E3A] text-white shadow-lg shadow-[#C41E3A]/20">
            <GraduationCap size={21} />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-bold tracking-tight text-slate-900">Crash Course</span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">
              Health Care Professionals
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          <Link to="/store" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900">
            Courses
          </Link>
          <a href="/store#app" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900">
            Mobile app
          </a>
          <a href="#why-us" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900">
            Why us
          </a>
        </nav>

        <button
          type="button"
          onClick={() => setOpen(value => !value)}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 md:hidden"
          aria-label="Toggle menu"
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {open ? (
        <div className="border-t border-slate-100 bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            <Link to="/store" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Courses
            </Link>
            <a href="/store#app" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Mobile app
            </a>
          </div>
        </div>
      ) : null}
    </header>
  );
}

function Footer() {
  useLocation();
  const session = getClientSession();
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-slate-500 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C41E3A] text-white">
            <GraduationCap size={16} />
          </span>
          <span className="font-semibold text-slate-800">Crash Course</span>
          <span className="text-slate-300">/</span>
          <span>Health care exam preparation</span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} /> Secure Stripe payments</span>
          <a href={PLAY_STORE_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-[#C41E3A]">
            <Smartphone size={14} /> Android app
          </a>
          <span className="hidden h-4 w-px bg-slate-200 sm:block" />
          <Link
            to={session ? "/store/account" : "/store/login"}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 transition hover:border-[#C41E3A] hover:text-[#C41E3A]"
          >
            <User size={14} /> {session ? "My account" : "Mobile user login"}
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold text-slate-500 transition hover:text-[#C41E3A]"
          >
            <Lock size={14} /> Admin login
          </Link>
        </div>
      </div>
    </footer>
  );
}

function CourseCard({ course, onBuy, onView, expanded }) {
  return (
    <article
      onClick={() => onView(course)}
      role="button"
      tabIndex={0}
      onKeyDown={event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onView(course);
        }
      }}
      className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-slate-200/70 focus:outline-none focus:ring-4 focus:ring-[#C41E3A]/10 ${expanded ? "border-[#C41E3A]/30 ring-2 ring-[#C41E3A]/10" : "border-slate-200"}`}
    >
      <div className="relative h-52 overflow-hidden bg-slate-100">
        <CourseImage course={course} className="transition duration-500 group-hover:scale-[1.03]" />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/50 to-transparent" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-700 shadow-sm">
            <Smartphone size={11} /> App access
          </span>
          {course.courseCode ? (
            <span className="rounded-full bg-slate-900/75 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
              {course.courseCode}
            </span>
          ) : null}
        </div>
        {courseDiscount(course) > 0 ? (
          <span className="absolute right-3 top-3 rounded-full bg-[#C41E3A] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-lg shadow-[#C41E3A]/30">
            -{courseDiscount(course)}%
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-slate-900">
          {course.courseName || "Untitled course"}
        </h3>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1"><BadgeCheck size={13} className="text-emerald-600" /> Verified</span>
          {course.courseLevel ? <><span className="text-slate-300">•</span><span>{course.courseLevel}</span></> : null}
          {course.courseDuration ? <><span className="text-slate-300">•</span><span>{course.courseDuration}</span></> : null}
        </div>

        <div className="mt-5 flex items-end justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Course price</p>
            {courseDiscount(course) > 0 ? (
              <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                <p className="text-xl font-bold tracking-tight text-[#C41E3A]">{formatPrice(effectiveRate(course))}</p>
                <p className="text-sm font-semibold text-slate-400 line-through">{formatPrice(course.saleRate)}</p>
              </div>
            ) : (
              <p className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">{formatPrice(course.saleRate)}</p>
            )}
          </div>
          <button
            type="button"
            onClick={event => {
              event.stopPropagation();
              onBuy(course);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C41E3A] px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#A0192F]"
          >
            Enroll <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </article>
  );
}

function ExpandedCourseCard({ course, onBuy, onCollapse }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const id = window.requestAnimationFrame(() => {
      const headerOffset = 96;
      const top = el.getBoundingClientRect().top + window.scrollY - headerOffset;
      window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      el.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const details = [
    course.courseLevel ? { label: "Level", value: course.courseLevel } : null,
    course.courseDuration ? { label: "Duration", value: course.courseDuration } : null,
    course.instructorName ? { label: "Instructor", value: course.instructorName } : null
  ].filter(Boolean);

  const includes = [
    "Full course material in the mobile app",
    "Practice exercises and timed tests",
    "Access on any Android device",
    "One account for web and app"
  ];

  return (
    <article
      ref={ref}
      tabIndex={-1}
      className="col-span-full scroll-mt-24 overflow-hidden rounded-3xl border border-[#C41E3A]/15 bg-white shadow-xl shadow-slate-200/70 ring-1 ring-[#C41E3A]/10 outline-none"
      style={{ animation: "storefront-expand 220ms cubic-bezier(0.16, 1, 0.3, 1)" }}
    >
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="relative min-h-[280px] bg-slate-100 sm:min-h-[360px]">
          <CourseImage course={course} className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-transparent" />
          <div className="absolute left-4 top-4 flex flex-wrap gap-2">
            {course.courseCode ? (
              <span className="rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-800 shadow-sm">
                {course.courseCode}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-3 py-1 text-[11px] font-bold text-white shadow-sm backdrop-blur">
              <BadgeCheck size={12} /> Verified
            </span>
          </div>
          {courseDiscount(course) > 0 ? (
            <span className="absolute right-4 top-4 rounded-full bg-[#C41E3A] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-white shadow-lg shadow-[#C41E3A]/30">
              Save {courseDiscount(course)}%
            </span>
          ) : null}
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">Selected course</p>
            <h2 className="mt-2 max-w-xl text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
              {course.courseName || "Untitled course"}
            </h2>
          </div>
        </div>

        <div className="flex flex-col p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-[11px] font-semibold text-[#C41E3A]">
                <Smartphone size={12} /> Mobile app access
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600">
                <ShieldCheck size={12} /> Secure checkout
              </span>
            </div>
            <button
              type="button"
              onClick={onCollapse}
              className="inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-900"
              aria-label="Collapse course details"
              title="Collapse"
            >
              <X size={16} />
            </button>
          </div>

          {details.length ? (
            <div className="mt-5 grid grid-cols-3 gap-3">
              {details.map(item => (
                <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{item.label}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{item.value}</p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="mt-5">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">About this course</h3>
            {course.courseDescription ? (
              <div
                className="mt-2 max-h-44 overflow-y-auto pr-1 text-sm leading-relaxed text-slate-600 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_img]:my-3 [&_img]:max-w-full [&_img]:rounded-lg"
                dangerouslySetInnerHTML={{ __html: course.courseDescription }}
              />
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                A focused crash course for busy health care professionals — structured lessons, practice, and exam-ready revision in one place.
              </p>
            )}
          </div>

          <div className="mt-5">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">What's included</h3>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {includes.map(item => (
                <li key={item} className="flex items-start gap-2 text-sm text-slate-600">
                  <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 flex flex-col gap-4 border-t border-slate-100 pt-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">One-time payment</p>
              {courseDiscount(course) > 0 ? (
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <p className="text-3xl font-bold tracking-tight text-[#C41E3A]">{formatPrice(effectiveRate(course))}</p>
                  <p className="text-base font-semibold text-slate-400 line-through">{formatPrice(course.saleRate)}</p>
                </div>
              ) : (
                <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{formatPrice(course.saleRate)}</p>
              )}
              <p className="mt-1 text-xs text-slate-500">Full access · No subscription</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onCollapse}
                className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Collapse
              </button>
              <button
                type="button"
                onClick={() => onBuy(course)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#C41E3A] px-6 text-sm font-bold text-white shadow-sm shadow-[#C41E3A]/20 transition hover:bg-[#A0192F]"
              >
                Enroll now <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function AppPromo() {
  const highlights = [
    { icon: BookOpen, title: "Full course material", text: "Read lessons and notes after enrollment." },
    { icon: ShieldCheck, title: "One account", text: "Sign in with the account you create here." },
    { icon: Smartphone, title: "Study anywhere", text: "Review material on your Android phone." }
  ];

  return (
    <section id="app" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-10 text-white shadow-2xl shadow-slate-300 sm:px-10 lg:px-14 lg:py-14">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#C41E3A]/30 blur-3xl" />
        <div className="absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="relative grid gap-10 lg:grid-cols-[1fr_280px] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80">
              <Smartphone size={14} /> Official Android app
            </span>
            <h2 className="mt-5 max-w-2xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Your course material, wherever you study.
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/65 sm:text-base">
              After checkout, sign in to the Crash Course app on Google Play to read the course material, review exercises, and prepare for your exam on the go.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <PlayStoreButton light />
              <span className="text-xs font-medium text-white/50">Download the app from Google Play</span>
            </div>
            <div className="mt-9 grid gap-3 sm:grid-cols-3">
              {highlights.map(item => (
                <div key={item.title} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-rose-200">
                    <item.icon size={18} />
                  </span>
                  <p className="mt-3 text-sm font-bold text-white">{item.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-white/50">{item.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[250px]">
            <div className="rounded-[2rem] border border-white/15 bg-white/[0.06] p-3 shadow-2xl shadow-black/40">
              <div className="overflow-hidden rounded-[1.5rem] bg-white">
                <div className="bg-gradient-to-br from-[#8F1329] to-[#C41E3A] px-5 py-6 text-white">
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/65">
                    <GraduationCap size={14} /> Crash Course
                  </div>
                  <p className="mt-3 text-lg font-bold leading-tight">Continue learning</p>
                  <p className="mt-1 text-xs text-white/65">Your enrolled courses</p>
                </div>
                <div className="divide-y divide-slate-100">
                  {["Course overview", "Lessons and notes", "Practice exercises"].map((label, index) => (
                    <div key={label} className="flex items-center gap-3 px-4 py-3.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-[#C41E3A]">
                        {index === 0 ? <BookOpen size={15} /> : index === 1 ? <CheckCircle2 size={15} /> : <Sparkles size={15} />}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Catalog({ courses, loading, error, onReload, onBuy }) {
  const [query, setQuery] = useState("");
  const [expandedCourseId, setExpandedCourseId] = useState(null);

  const filtered = courses.filter(course => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return [course.courseName, course.courseCode, course.courseDescription, course.courseLevel]
      .filter(Boolean)
      .some(value => value.toLowerCase().includes(q));
  });

  const toggleCourse = (course) => {
    setExpandedCourseId(current => current === course.courseId ? null : course.courseId);
  };

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-[#8F1329] via-[#C41E3A] to-[#E05A45] text-white">
        <div className="absolute -right-24 -top-32 h-96 w-96 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-amber-300/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-8 lg:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold backdrop-blur">
              <Sparkles size={14} /> Trusted by health care professionals
            </span>
            <h1 className="mt-5 max-w-2xl text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Learn smarter. Pass with confidence.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">
              Choose a mobile-ready crash course, enroll securely, and read the full course material in our Android app. Built for busy health care professionals.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#courses" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#A0192F] shadow-xl shadow-black/10 transition hover:bg-rose-50">
                Browse courses <ArrowRight size={16} />
              </a>
              <PlayStoreButton />
            </div>
            <div className="mt-9 flex flex-wrap gap-x-7 gap-y-3 text-sm text-white/80">
              <span className="inline-flex items-center gap-2"><ShieldCheck size={16} /> Verified content</span>
              <span className="inline-flex items-center gap-2"><Smartphone size={16} /> Read in the app</span>
              <span className="inline-flex items-center gap-2"><CreditCard size={16} /> Secure checkout</span>
            </div>
            <div className="mt-8 grid max-w-md grid-cols-3 gap-4 border-t border-white/15 pt-6">
              <div>
                <p className="text-2xl font-bold">{loading ? "—" : courses.length}</p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">Active courses</p>
              </div>
              <div>
                <p className="text-2xl font-bold">Android</p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">Mobile app</p>
              </div>
              <div>
                <p className="text-2xl font-bold">Stripe</p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">Secure pay</p>
              </div>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div className="rounded-3xl border border-white/20 bg-white/10 p-3 shadow-2xl shadow-black/20 backdrop-blur">
              <div className="rounded-2xl bg-white p-5 text-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Course preview</span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">Active</span>
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-[#C41E3A]">
                    <BookOpen size={26} />
                  </span>
                  <div>
                    <p className="font-bold text-slate-900">{courses[0]?.courseName || "Your next course"}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{courses[0]?.courseCode || "Mobile crash course"}</p>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className={`text-lg font-bold ${courses[0] && courseDiscount(courses[0]) > 0 ? "text-[#C41E3A]" : "text-slate-900"}`}>
                      {formatPrice(courses[0] ? effectiveRate(courses[0]) : 0)}
                    </p>
                    {courses[0] && courseDiscount(courses[0]) > 0 ? (
                      <p className="text-[10px] font-semibold text-slate-400 line-through">{formatPrice(courses[0].saleRate)}</p>
                    ) : null}
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">One-time</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-lg font-bold text-slate-900">Mobile</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Study anywhere</p>
                  </div>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full w-2/3 rounded-full bg-[#C41E3A]" />
                </div>
                <p className="mt-2 text-xs text-slate-500">Structured lessons, exercises and timed tests.</p>
                <a
                  href={PLAY_STORE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 flex items-center justify-between rounded-xl bg-slate-950 px-3.5 py-3 text-white transition hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold">
                    <Smartphone size={15} /> Read course material in the app
                  </span>
                  <Play size={14} fill="currentColor" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="courses" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#C41E3A]">Available now</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Choose your course</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500">
              Every course below is active and enabled for mobile learning. Add one or more to your cart, then create your account and pay securely.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Search courses..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none transition focus:border-[#C41E3A] focus:ring-4 focus:ring-[#C41E3A]/10"
            />
          </div>
        </div>

        {loading ? (
          <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-20">
            <Loader2 size={30} className="animate-spin text-[#C41E3A]" />
            <p className="mt-3 text-sm text-slate-500">Loading available courses...</p>
          </div>
        ) : null}

        {!loading && error ? (
          <div className="mt-10 flex flex-col items-center rounded-2xl border border-rose-200 bg-rose-50 px-6 py-14 text-center">
            <AlertCircle size={32} className="text-[#C41E3A]" />
            <p className="mt-3 text-sm font-semibold text-rose-900">{error}</p>
            <button type="button" onClick={onReload} className="mt-5 rounded-xl bg-[#C41E3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#A0192F]">
              Try again
            </button>
          </div>
        ) : null}

        {!loading && !error && filtered.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <BookOpen size={34} className="mx-auto text-slate-300" />
            <p className="mt-3 font-semibold text-slate-800">No courses found</p>
            <p className="mt-1 text-sm text-slate-500">
              {courses.length === 0 ? "New programs are added regularly. Please check back soon." : "Try a different search term."}
            </p>
          </div>
        ) : null}

        {!loading && !error && filtered.length > 0 ? (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map(course => {
              const expanded = expandedCourseId === course.courseId;
              return expanded ? (
                <ExpandedCourseCard
                  key={course.courseId}
                  course={course}
                  onBuy={onBuy}
                  onCollapse={() => setExpandedCourseId(null)}
                />
              ) : (
                <CourseCard
                  key={course.courseId}
                  course={course}
                  onBuy={onBuy}
                  onView={toggleCourse}
                  expanded={false}
                />
              );
            })}
          </div>
        ) : null}
      </section>

      <AppPromo />

      <section id="why-us" className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-14 sm:grid-cols-3 sm:px-6 lg:px-8">
          {[
            { icon: ShieldCheck, title: "Verified content", text: "Courses are prepared and maintained by health care education specialists." },
            { icon: Smartphone, title: "Study on mobile", text: "Every listed course is enabled for the Crash Course mobile app." },
            { icon: CreditCard, title: "Secure payments", text: "Card payments are processed securely by Stripe. No card details touch our servers." }
          ].map(item => (
            <div key={item.title} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#C41E3A] shadow-sm">
                <item.icon size={21} />
              </span>
              <h3 className="mt-4 font-bold text-slate-900">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{item.text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function Field({ label, icon: Icon, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
        {Icon ? <Icon size={13} /> : null}
        {label}
      </span>
      {children}
    </label>
  );
}

function DurationSelector({ primaryCourse, durationDays, onDurationChange, compact = false }) {
  const durationOptions = [
    { days: 30, price: priceForDuration(primaryCourse, 30) },
    { days: 45, price: priceForDuration(primaryCourse, 45) },
    { days: 60, price: priceForDuration(primaryCourse, 60) },
    { days: 90, price: priceForDuration(primaryCourse, 90) }
  ];

  return (
    <div className={compact ? "space-y-2" : "space-y-3"}>
      {!compact && (
        <div className="flex items-center gap-3 border-t border-slate-100 pt-5">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Course duration</span>
          <span className="h-px flex-1 bg-slate-100" />
        </div>
      )}
      <p className="text-xs text-slate-500">Choose your access duration for <span className="font-semibold text-slate-700">{primaryCourse?.courseName || "this course"}</span>.</p>
      <div className={compact ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-3 sm:grid-cols-4"}>
        {durationOptions.map((opt) => {
          const selected = Number(durationDays) === opt.days;
          return (
            <button
              key={opt.days}
              type="button"
              onClick={() => onDurationChange(opt.days)}
              className={`rounded-2xl border p-3 text-left transition ${selected ? "border-[#C41E3A] bg-[#FFF5F6] shadow-sm ring-1 ring-[#C41E3A]/20" : "border-slate-200 bg-white hover:border-slate-300"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-sm font-bold ${selected ? "text-[#C41E3A]" : "text-slate-900"}`}>{opt.days} Days</span>
                {selected ? <CheckCircle2 size={15} className="text-[#C41E3A]" /> : <span className="h-[15px] w-[15px] rounded-full border border-slate-300" />}
              </div>
              <div className={`font-extrabold tracking-tight text-slate-900 ${compact ? "mt-1 text-base" : "mt-2 text-lg"}`}>{formatPrice(opt.price)}</div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{opt.price > 0 ? "Course price" : "Set by admin"}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RegisterForm({ cart, countries, countriesLoading, onRegistered, durationDays, onDurationChange }) {
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    mobile: "",
    otherMobile: "",
    email: "",
    address: "",
    countryId: "",
    userName: "",
    password: "",
    confirmPassword: ""
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const primaryCourse = cart[0];

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const submit = async event => {
    event.preventDefault();
    setError("");

    if (!form.firstName.trim() || !form.lastName.trim()) return setError("Please enter your full name.");
    if (form.mobile.trim().replace(/\D/g, "").length < 10) return setError("Please enter a valid mobile number.");
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError("Please enter a valid email address.");
    if (!form.address.trim()) return setError("Please enter your address.");
    if (!form.countryId) return setError("Please select your country.");
    if (form.userName.trim().length < 4) return setError("Username must be at least 4 characters.");
    if (form.password.length < 6) return setError("Password must be at least 6 characters.");
    if (form.password !== form.confirmPassword) return setError("Passwords do not match.");
    if (![30,45,60,90].includes(Number(durationDays))) return setError("Please select a duration.");

    setLoading(true);
    try {
      const session = await registerClient({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        mobile: form.mobile.trim(),
        otherMobile: form.otherMobile.trim(),
        address: form.address.trim(),
        email: form.email.trim(),
        userName: form.userName.trim(),
        password: form.password,
        countryId: Number(form.countryId),
        courseId: primaryCourse.courseId,
        courseName: primaryCourse.courseName,
        courseCode: primaryCourse.courseCode,
        durationDays,
        planType: "pro"
      });
      onRegistered(session);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" icon={User}>
          <input className={inputClass} value={form.firstName} onChange={e => update("firstName", e.target.value)} placeholder="John" autoComplete="given-name" />
        </Field>
        <Field label="Last name" icon={User}>
          <input className={inputClass} value={form.lastName} onChange={e => update("lastName", e.target.value)} placeholder="Doe" autoComplete="family-name" />
        </Field>
        <Field label="Mobile number" icon={Phone}>
          <input className={inputClass} value={form.mobile} onChange={e => update("mobile", e.target.value)} placeholder="+1 234 567 8901" autoComplete="tel" />
        </Field>
        <Field label="Other mobile (optional)" icon={Phone}>
          <input className={inputClass} value={form.otherMobile} onChange={e => update("otherMobile", e.target.value)} placeholder="+1 555 000 1111" />
        </Field>
        <Field label="Email address" icon={Mail}>
          <input className={inputClass} value={form.email} onChange={e => update("email", e.target.value)} placeholder="you@example.com" type="email" autoComplete="email" />
        </Field>
        <Field label="Country" icon={MapPin}>
          <select className={inputClass} value={form.countryId} onChange={e => update("countryId", e.target.value)} disabled={countriesLoading}>
            <option value="">{countriesLoading ? "Loading countries..." : "Select your country"}</option>
            {countries.map(country => (
              <option key={country.countryId} value={country.countryId}>{country.countryName}</option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Address" icon={MapPin}>
        <textarea className={`${inputClass} h-24 resize-none py-3`} value={form.address} onChange={e => update("address", e.target.value)} placeholder="Street, city, country" autoComplete="street-address" />
      </Field>

      <div className="space-y-4">
        <div className="flex items-center gap-3 border-t border-slate-100 pt-5">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Account security</span>
          <span className="h-px flex-1 bg-slate-100" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Username" icon={User}>
            <input className={inputClass} value={form.userName} onChange={e => update("userName", e.target.value)} placeholder="Choose a username" autoComplete="username" />
          </Field>
          <Field label="Password" icon={Lock}>
            <div className="relative">
              <input className={`${inputClass} pr-10`} value={form.password} onChange={e => update("password", e.target.value)} placeholder="At least 6 characters" type={showPassword ? "text" : "password"} autoComplete="new-password" />
              <button type="button" onClick={() => setShowPassword(value => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800">
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </Field>
        </div>
        <Field label="Confirm password" icon={Lock}>
          <input className={inputClass} value={form.confirmPassword} onChange={e => update("confirmPassword", e.target.value)} placeholder="Re-enter password" type={showPassword ? "text" : "password"} autoComplete="new-password" />
        </Field>
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
          <AlertCircle size={17} className="mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <button
        type="submit"
        disabled={loading}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C41E3A] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#A0192F] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? <Loader2 size={17} className="animate-spin" /> : <UserPlus size={17} />}
        {loading ? "Creating your account..." : "Create account & continue to payment"}
      </button>
      <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-center">
        <span className="flex flex-col items-center gap-1 text-[10px] font-semibold text-slate-500">
          <ShieldCheck size={14} className="text-emerald-600" /> Encrypted
        </span>
        <span className="flex flex-col items-center gap-1 text-[10px] font-semibold text-slate-500">
          <CreditCard size={14} className="text-emerald-600" /> Stripe
        </span>
        <span className="flex flex-col items-center gap-1 text-[10px] font-semibold text-slate-500">
          <Smartphone size={14} className="text-emerald-600" /> App access
        </span>
      </div>
      <p className="text-center text-xs leading-relaxed text-slate-500">
        Your account stays inactive until Stripe confirms your payment. Full Pro access starts only after payment is verified.
      </p>
    </form>
  );
}

function SignInForm({ onSignedIn, onCancel }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async event => {
    event.preventDefault();
    setError("");
    if (!username.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    setLoading(true);
    try {
      const session = await loginClient({ username, password });
      onSignedIn(session);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Username" icon={User}>
        <input className={inputClass} value={username} onChange={e => setUsername(e.target.value)} placeholder="Your username" autoComplete="username" />
      </Field>
      <Field label="Password" icon={Lock}>
        <input className={inputClass} value={password} onChange={e => setPassword(e.target.value)} type="password" placeholder="Your password" autoComplete="current-password" />
      </Field>
      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
          <AlertCircle size={17} className="mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}
      <button type="submit" disabled={loading} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C41E3A] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#A0192F] disabled:opacity-60">
        {loading ? <Loader2 size={17} className="animate-spin" /> : <LogIn size={17} />}
        {loading ? "Signing in..." : "Sign in to continue"}
      </button>
      <button type="button" onClick={onCancel} className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800">
        Create a new account instead
      </button>
    </form>
  );
}

function PaymentStep({ cart, session, durationDays, onSuccess, onUseAnotherAccount }) {
  const cardMountRef = useRef(null);
  const cardElementRef = useRef(null);
  const stripeRef = useRef(null);
  const [plan, setPlan] = useState(null);
  const [ready, setReady] = useState(false);
  const [loadingPlan, setLoadingPlan] = useState(true);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);
  const [progress, setProgress] = useState("");
  const total = cartTotal(cart, durationDays);

  useEffect(() => {
    let cancelled = false;
    let cardElement = null;

    (async () => {
      try {
        const info = await getStripePlan();
        if (cancelled) return;
        setPlan(info);
        if (!info.configured || !info.publishableKey) {
          setError("Card payments are not configured on the server yet. Please contact support.");
          return;
        }
        const stripe = await getStripe(info.publishableKey);
        if (cancelled) return;
        stripeRef.current = stripe;
        const elements = stripe.elements();
        cardElement = elements.create("card", {
          hidePostalCode: false,
          style: {
            base: {
              fontSize: "15px",
              color: "#0f172a",
              fontFamily: "Inter, system-ui, sans-serif",
              "::placeholder": { color: "#94a3b8" }
            },
            invalid: { color: "#C41E3A" }
          }
        });
        if (cardMountRef.current) {
          cardElement.mount(cardMountRef.current);
          cardElementRef.current = cardElement;
          setReady(true);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Couldn't prepare the payment form.");
      } finally {
        if (!cancelled) setLoadingPlan(false);
      }
    })();

    return () => {
      cancelled = true;
      if (cardElement) cardElement.destroy();
      cardElementRef.current = null;
    };
  }, []);

  const pay = async () => {
    setError("");
    if (!stripeRef.current || !cardElementRef.current) {
      setError("The payment form is still loading. Please wait a moment and try again.");
      return;
    }
    setPaying(true);
    try {
      for (let index = 0; index < cart.length; index += 1) {
        const course = cart[index];
        if (effectiveRate(course, durationDays) <= 0) {
          setProgress(`Enrolling in ${course.courseName || "free course"}...`);
          const enrolled = await confirmPayment({
            appUserId: session.appUserId,
            paymentIntentId: "",
            courseId: course.courseId,
            durationDays
          });
          if (!enrolled.succeeded || !enrolled.verified) {
            throw new Error(enrolled.message || "We couldn't verify enrollment in the free course.");
          }
          continue;
        }
        setProgress(`Preparing payment ${index + 1} of ${cart.length}...`);
        const intent = await createPaymentIntent({
          appUserId: session.appUserId,
          courseId: course.courseId,
          durationDays
        });
        if (!intent.succeeded || !intent.clientSecret) {
          throw new Error(intent.message || "Couldn't start the payment. Please try again.");
        }
        setProgress(`Paying for ${course.courseName || "course"} (${index + 1} of ${cart.length})...`);
        const result = await stripeRef.current.confirmCardPayment(intent.clientSecret, {
          payment_method: {
            card: cardElementRef.current,
            billing_details: {
              name: session.name || session.username || "",
              email: session.email || ""
            }
          }
        });
        if (result.error) {
          throw new Error(result.error.message || "The payment didn't go through. Please try again.");
        }
        if (!result.paymentIntent || result.paymentIntent.status !== "succeeded") {
          throw new Error("The payment was not completed. Please try again.");
        }
        setProgress(`Confirming ${course.courseName || "course"}...`);
        const confirmed = await confirmPayment({
          appUserId: session.appUserId,
          paymentIntentId: result.paymentIntent.id,
          courseId: course.courseId,
          durationDays
        });
        if (!confirmed.succeeded || !confirmed.verified || confirmed.pending) {
          throw new Error(
            confirmed.message ||
              "We couldn't verify this payment with Stripe yet. Your access remains locked until payment is confirmed."
          );
        }
      }
      setProgress("Checking account activation...");
      let detail = null;
      try {
        detail = await getClientUserDetail(session.appUserId);
      } catch {
        detail = null;
      }
      const finalPlanStatus =
        detail?.planStatus ||
        resolvePlanStatus(getClientSession()) ||
        "pending";
      if (finalPlanStatus !== "paid") {
        throw new Error(
          "Your payment has not activated full access yet. If you were charged, tap Refresh or contact support with your receipt — your account stays inactive until payment is confirmed."
        );
      }
      onSuccess(detail || { planStatus: finalPlanStatus });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed. Please try again.");
    } finally {
      setPaying(false);
      setProgress("");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
        <div className="flex items-center gap-2 text-sm text-emerald-900">
          <CheckCircle2 size={18} />
          <span>Signed in as <strong>{session.name || session.username}</strong></span>
        </div>
        <button type="button" onClick={onUseAnotherAccount} className="text-xs font-semibold text-emerald-800 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-950">
          Use another account
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <CreditCard size={17} className="text-[#C41E3A]" /> Card details
          </h3>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
            <Lock size={11} /> Encrypted
          </span>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Payments are processed securely by Stripe. We never store your card details.</p>
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <div ref={cardMountRef} className="min-h-10" />
            {loadingPlan ? (
              <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
                <Loader2 size={14} className="animate-spin" /> Loading secure payment form...
              </div>
            ) : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1"><ShieldCheck size={12} className="text-emerald-600" /> 256-bit SSL</span>
            <span className="h-3 w-px bg-slate-200" />
            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5">VISA</span>
            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5">Mastercard</span>
            <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5">Amex</span>
          </div>
        </div>
      </div>

      {plan && plan.configured ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-600">Amount due today</span>
            <span className="text-lg font-bold tracking-tight text-slate-900">{formatPrice(total)}</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Your card will be charged once per course in your cart. No recurring subscription.
          </p>
        </div>
      ) : null}

      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800">
          <AlertCircle size={17} className="mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <button
        type="button"
        onClick={pay}
        disabled={!ready || paying || !plan?.configured}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C41E3A] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#A0192F] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {paying ? <Loader2 size={17} className="animate-spin" /> : <Lock size={17} />}
        {paying ? progress || "Processing payment..." : `Pay ${formatPrice(total)} securely`}
      </button>
      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500">
        <ShieldCheck size={12} /> PCI-compliant payment powered by Stripe
      </p>
      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500">
        <CheckCircle2 size={12} className="text-emerald-600" /> Course access is added to your account instantly
      </p>
    </div>
  );
}

function CheckoutPage({ cart, onRemove, onPaid }) {
  const navigate = useNavigate();
  const [session, setSession] = useState(() => getClientSession());
  const [mode, setMode] = useState(() => (getClientSession() ? "payment" : "register"));
  const [countries, setCountries] = useState([]);
  const [countriesLoading, setCountriesLoading] = useState(true);
  const [durationDays, setDurationDays] = useState(30);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await getCountries();
        if (mounted) setCountries(data);
      } catch (e) {
        if (mounted) setError(e instanceof Error ? e.message : "Unable to load countries.");
      } finally {
        if (mounted) setCountriesLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  if (cart.length === 0) {
    return <Navigate to="/store" replace />;
  }

  const handleRegistered = registeredSession => {
    setSession(registeredSession);
    setMode("payment");
  };

  const handleSignedIn = signedInSession => {
    setSession(signedInSession);
    setMode("payment");
  };

  const handleUseAnother = () => {
    clearSession();
    setSession(null);
    setMode("register");
  };

  const handlePaid = detail => {
    const summary = {
      items: cart,
      durationDays,
      total: cartTotal(cart, durationDays),
      name: session?.name || session?.username || "",
      email: session?.email || "",
      planStatus: detail?.planStatus || getClientSession()?.planStatus || "pending",
      paidAt: new Date().toISOString()
    };
    onPaid();
    navigate("/store/success", { replace: true, state: summary });
  };

  const primaryCourse = cart[0];

  const step = mode === "payment" ? 2 : 1;

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#C41E3A]">Secure checkout</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            {mode === "payment" ? "Complete your payment" : mode === "login" ? "Sign in to continue" : "Create your account"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            {mode === "payment"
              ? "Enter your card details to unlock the courses in your cart."
              : mode === "login"
                ? "Sign in with the account you already use in the Crash Course mobile app."
                : "Register with the same details used in the Crash Course mobile app, then pay securely with Stripe."}
          </p>
        </div>
        <Link to="/store" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-[#C41E3A] hover:text-[#C41E3A]">
          <ArrowLeft size={15} /> Back to courses
        </Link>
      </div>

      <ol className="mt-7 grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-3 sm:p-4">
        {[
          { id: 1, label: "Your account", text: "Personal details" },
          { id: 2, label: "Payment", text: "Secure Stripe card" },
          { id: 3, label: "Course access", text: "Read in the app" }
        ].map(item => {
          const active = step === item.id;
          const done = step > item.id;
          return (
            <li
              key={item.id}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${active ? "bg-rose-50" : done ? "bg-emerald-50/60" : "bg-slate-50/60"}`}
            >
              <span
                className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  active
                    ? "bg-[#C41E3A] text-white"
                    : done
                      ? "bg-emerald-600 text-white"
                      : "bg-white text-slate-400 ring-1 ring-slate-200"
                }`}
              >
                {done ? <Check size={14} /> : item.id}
              </span>
              <span className="leading-tight">
                <span className={`block text-xs font-bold ${active ? "text-[#C41E3A]" : done ? "text-emerald-700" : "text-slate-600"}`}>{item.label}</span>
                <span className="block text-[11px] text-slate-500">{item.text}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-7">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              {mode === "payment" ? (
                <><Lock size={17} className="text-[#C41E3A]" /> Payment details</>
              ) : mode === "login" ? (
                <><LogIn size={17} className="text-[#C41E3A]" /> Account sign in</>
              ) : (
                <><UserPlus size={17} className="text-[#C41E3A]" /> Create your account</>
              )}
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
              <ShieldCheck size={12} /> Secure
            </span>
          </div>
          <div className="p-5 sm:p-7">
            {mode === "payment" && session ? (
              <PaymentStep
                cart={cart}
                session={session}
                durationDays={durationDays}
                onSuccess={handlePaid}
                onUseAnotherAccount={handleUseAnother}
              />
            ) : mode === "login" ? (
              <SignInForm onSignedIn={handleSignedIn} onCancel={() => setMode("register")} />
            ) : (
              <>
                <div className="mb-6 flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <User size={17} className="text-[#C41E3A]" /> Personal information
                  </h2>
                  <button type="button" onClick={() => setMode("login")} className="text-xs font-semibold text-[#C41E3A] hover:underline">
                    Already registered? Sign in
                  </button>
                </div>
                {error ? (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                    <AlertCircle size={17} className="mt-0.5 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                ) : null}
                <RegisterForm
                  cart={cart}
                  countries={countries}
                  countriesLoading={countriesLoading}
                  onRegistered={handleRegistered}
                  durationDays={durationDays}
                  onDurationChange={setDurationDays}
                />
              </>
            )}
          </div>
        </div>

        <aside className="h-fit overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-24">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShoppingCart size={16} className="text-[#C41E3A]" /> Order summary
            </h2>
            {mode !== "payment" ? (
              <Link to="/store" className="text-xs font-semibold text-slate-500 hover:text-[#C41E3A]">Edit</Link>
            ) : null}
          </div>
          <div className="p-5">
            <div className="space-y-3">
              {cart.map(course => (
                <div key={course.courseId} className="flex items-start gap-3">
                  <div className="h-14 w-16 flex-shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    <CourseImage course={course} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{course.courseCode || "Course"}</p>
                    <p className="mt-0.5 truncate text-xs font-bold text-slate-900">{course.courseName}</p>
                    <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                      <p className="text-xs font-semibold text-[#C41E3A]">{formatPrice(effectiveRate(course, durationDays))}</p>
                      {courseDiscount(course) > 0 && durationDays ? (
                        <p className="text-[10px] font-semibold text-slate-400 line-through">{formatPrice(priceForDuration(course, durationDays))}</p>
                      ) : null}
                    </div>
                  </div>
                  {mode !== "payment" ? (
                    <button type="button" onClick={() => onRemove(course.courseId)} className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-[#C41E3A]" aria-label={`Remove ${course.courseName}`}>
                      <X size={14} />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Course duration</span>
              <span className="h-px flex-1 bg-slate-100" />
            </div>
            <div className="mt-3">
              <DurationSelector primaryCourse={primaryCourse} durationDays={durationDays} onDurationChange={setDurationDays} compact />
            </div>

            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Courses</span>
                <span>{cart.length}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Duration</span>
                <span>{durationDays} days</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span>Included</span>
              </div>
            </div>
            <div className="mt-4 flex items-end justify-between rounded-xl bg-slate-50 px-4 py-3">
              <span className="text-sm font-semibold text-slate-700">Total</span>
              <span className="text-2xl font-bold tracking-tight text-slate-900">{formatPrice(cartTotal(cart, durationDays))}</span>
            </div>

            <div className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-[11px] text-slate-600">
              <p className="flex items-center gap-1.5"><ShieldCheck size={13} className="text-emerald-600" /> Secure Stripe payment</p>
              <p className="flex items-center gap-1.5"><Smartphone size={13} className="text-emerald-600" /> Course access in the mobile app</p>
              <p className="flex items-center gap-1.5"><BadgeCheck size={13} className="text-emerald-600" /> Access activates once Stripe confirms payment</p>
              {primaryCourse ? <p className="flex items-center gap-1.5"><BookOpen size={13} className="text-emerald-600" /> Registration course: {primaryCourse.courseName}</p> : null}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

function SuccessPage({ cart }) {
  const location = useLocation();
  const summary = location.state;
  const items = Array.isArray(summary?.items) && summary.items.length > 0 ? summary.items : [];
  const duration = Number(summary?.durationDays) || 30;
  const total = summary?.total ?? cartTotal(items, duration);
  const isPaid =
    summary?.planStatus === "paid" && resolvePlanStatus({ planStatus: summary.planStatus }) === "paid";

  if (!isPaid) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-xl shadow-slate-200/60">
          <h1 className="text-2xl font-bold text-slate-900">Payment not confirmed yet</h1>
          <p className="mt-2 text-sm text-slate-600">
            There is no confirmed payment on this page. Complete checkout to activate your access.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/store/checkout" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C41E3A] px-5 py-3 text-sm font-bold text-white hover:bg-[#A0192F]">
              Go to payment <ArrowRight size={16} />
            </Link>
            <Link to="/store" className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
              Browse courses
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60">
        <div className="bg-gradient-to-br from-emerald-500 to-emerald-700 px-6 py-10 text-center text-white sm:px-10">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/15 backdrop-blur">
            <CheckCircle2 size={34} />
          </span>
          <h1 className="mt-5 text-3xl font-bold tracking-tight">Payment successful</h1>
          <p className="mt-2 text-sm text-emerald-50">
            Thank you{summary?.name ? `, ${summary.name}` : ""}. Your payment is verified and full access is active.
          </p>
        </div>
        <div className="px-6 py-8 sm:px-10">
          <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Order summary</h2>
          <div className="mt-4 divide-y divide-slate-100">
            {items.map(course => (
              <div key={course.courseId} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{course.courseName}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{course.courseCode || "Course"}</p>
                </div>
                <div className="text-right">
                  <span className="text-sm font-semibold text-slate-700">{formatPrice(effectiveRate(course, duration))}</span>
                  {courseDiscount(course) > 0 ? (
                    <p className="text-[10px] font-semibold text-slate-400 line-through">{formatPrice(priceForDuration(course, duration))}</p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-end justify-between border-t border-slate-200 pt-4">
            <span className="text-sm font-semibold text-slate-700">Total paid</span>
            <span className="text-2xl font-bold tracking-tight text-slate-900">{formatPrice(total)}</span>
          </div>
          {summary?.email ? (
            <p className="mt-5 flex items-start gap-2 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
              <Mail size={15} className="mt-0.5 flex-shrink-0 text-[#C41E3A]" />
              A receipt has been sent to <strong>{summary.email}</strong>. Sign in to the Crash Course mobile app with your username to start learning.
            </p>
          ) : null}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link to="/store/account" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#C41E3A] px-5 py-3 text-sm font-bold text-white hover:bg-[#A0192F]">
              Go to my account <ArrowRight size={16} />
            </Link>
            <Link to="/store" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
              Browse more courses
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Storefront() {
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cart, setCart] = useState(() => getCart());

  const loadCourses = async () => {
    setLoading(true);
    try {
      const data = await getPublicCourses();
      setCourses(data);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load courses.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, []);

  // Keep the cart in sync with the latest course data so duration prices
  // (price30Days/45/60/90Days) always reflect what the admin has set, even for
  // carts saved before those fields existed.
  useEffect(() => {
    if (courses.length === 0) return;
    const byId = new Map(courses.map(course => [Number(course.courseId), course]));
    setCart(prev => {
      const synced = prev
        .map(item => byId.get(Number(item.courseId)))
        .filter(Boolean);
      if (synced.length === prev.length && synced.every((item, i) => item === prev[i])) {
        return prev;
      }
      return saveCart(synced);
    });
  }, [courses]);

  const handleBuy = course => {
    const next = addToCart([], course);
    setCart(next);
    navigate("/store/checkout");
  };

  const handleRemove = courseId => {
    setCart(current => removeFromCart(current, courseId));
  };

  const handlePaid = () => {
    setCart(clearCart());
  };

  return (
    <div className="min-h-screen bg-[#F7FAFC] font-['Inter',sans-serif] text-slate-900">
      <Header />
      <main>
        <Routes>
          <Route
            index
            element={
              <Catalog
                courses={courses}
                loading={loading}
                error={error}
                onReload={loadCourses}
                onBuy={handleBuy}
              />
            }
          />
          <Route path="checkout" element={<CheckoutPage cart={cart} onRemove={handleRemove} onPaid={handlePaid} />} />
          <Route path="success" element={<SuccessPage cart={cart} />} />
          <Route path="login" element={<ClientLoginPage />} />
          <Route path="account" element={<ClientAccountPage />} />
          <Route path="*" element={<Navigate to="/store" replace />} />
        </Routes>
      </main>
      <Footer />
      <WhatsAppFloatButton />
    </div>
  );
}
