using MdLabScience.DbContext;
using System;
using System.Linq;
using System.Security.Claims;

namespace MdLabScience.Utility
{
    public static class AppUserAccess
    {
        public const string Pending = "pending";
        public const string Trial = "trial";
        public const string Paid = "paid";
        public const string Expired = "expired";
        public const string Blocked = "blocked";

        public static TimeZoneInfo PakistanTimeZone
        {
            get
            {
                try
                {
                    return TimeZoneInfo.FindSystemTimeZoneById("Pakistan Standard Time");
                }
                catch (TimeZoneNotFoundException)
                {
                    return TimeZoneInfo.FindSystemTimeZoneById("Asia/Karachi");
                }
            }
        }

        public static DateTime NowLocal()
        {
            return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, PakistanTimeZone);
        }

        public static bool IsAdmin(ClaimsPrincipal? user)
        {
            return string.Equals(user?.FindFirst("UserType")?.Value, "Admin", StringComparison.OrdinalIgnoreCase);
        }

        public static int CurrentAppUserId(ClaimsPrincipal? user)
        {
            if (user == null) return 0;
            int.TryParse(user.FindFirst(ClaimTypes.NameIdentifier)?.Value, out int id);
            return id;
        }

        public static string GetPlanStatus(ApplicantsTb? applicant, AppUserTb? appUser, DateTime? nowLocal = null)
        {
            return GetPlanStatus(
                applicant?.RegistrationDate,
                applicant?.ExpiryDate,
                applicant?.IsActive,
                appUser?.Status,
                nowLocal,
                appUser?.IsPaymentComplete);
        }

        public static string GetPlanStatus(
            DateTime? registrationDate,
            DateTime? expiryDate,
            bool? applicantIsActive,
            bool? appUserStatus,
            DateTime? nowLocal = null,
            bool? isPaymentComplete = null)
        {
            if (appUserStatus == false)
            {
                return Blocked;
            }

            DateTime now = nowLocal ?? NowLocal();

            // An account whose payment has not been completed stays in Pending
            // (payment option on login, inactive applicant) until a verified
            // payment or an admin sets IsPaymentComplete. The only exception is
            // an explicit, still-active 5-day trial window.
            if (isPaymentComplete == false)
            {
                if (registrationDate.HasValue && expiryDate.HasValue)
                {
                    double trialSpanDays = (expiryDate.Value - registrationDate.Value).TotalDays;
                    if (trialSpanDays >= (5.0 / 1440.0) && trialSpanDays <= 6)
                    {
                        if (now > expiryDate.Value)
                        {
                            return Expired;
                        }
                        return applicantIsActive == true ? Trial : Blocked;
                    }
                }
                return Pending;
            }

            if (!registrationDate.HasValue || !expiryDate.HasValue)
            {
                return Pending;
            }

            DateTime reg = registrationDate.Value;
            DateTime exp = expiryDate.Value;
            double spanDays = (exp - reg).TotalDays;

            // A 0-day placeholder (ExpiryDate == RegistrationDate) is an unpaid
            // account awaiting payment. Checked before IsActive and expiry so a
            // pending account can never become active just because IsActive is
            // toggled or time passes.
            if (spanDays < (5.0 / 1440.0))
            {
                return Pending;
            }

            if (now > exp)
            {
                return Expired;
            }

            if (applicantIsActive != true)
            {
                return Blocked;
            }

            // Span-based trial detection: only short (~5-day) windows count as a
            // trial, and expiry was already checked above so an expired trial
            // never flips back to Pro.
            if (spanDays <= 6)
            {
                return Trial;
            }

            return Paid;
        }

        public static string GetPlanStatusForAppUserId(MdLabScienceDbEntities db, int appUserId, out ApplicantsTb? applicant, out AppUserTb? appUser)
        {
            var foundAppUser = db.AppUserTbs.Where(x => x.AppUserId == appUserId).FirstOrDefault();
            var foundApplicant = foundAppUser != null
                ? db.ApplicantsTbs.Where(x => x.ApplicantId == foundAppUser.ApplicantId).FirstOrDefault()
                : null;
            appUser = foundAppUser;
            applicant = foundApplicant;
            return GetPlanStatus(foundApplicant, foundAppUser);
        }

        public static bool IsEnrolledInCourse(MdLabScienceDbEntities db, int applicantId, int courseId)
        {
            if (applicantId <= 0 || courseId <= 0) return false;
            return db.ApplicantCourseSelectionTbs.Any(x => x.ApplicantId == applicantId && x.CourseId == courseId);
        }

        public static bool CanAccessCourseContent(MdLabScienceDbEntities db, int appUserId, int courseId, bool allowTrial, out string planStatus)
        {
            planStatus = GetPlanStatusForAppUserId(db, appUserId, out ApplicantsTb? applicant, out AppUserTb? _);
            if (planStatus != Paid && !(allowTrial && planStatus == Trial))
            {
                return false;
            }
            int applicantId = applicant?.ApplicantId ?? 0;
            return IsEnrolledInCourse(db, applicantId, courseId);
        }

        public static bool HasPaidAccess(ClaimsPrincipal? user, MdLabScienceDbEntities db, out string planStatus)
        {
            if (IsAdmin(user))
            {
                planStatus = Paid;
                return true;
            }
            int appUserId = CurrentAppUserId(user);
            if (appUserId <= 0)
            {
                planStatus = Blocked;
                return false;
            }
            planStatus = GetPlanStatusForAppUserId(db, appUserId, out ApplicantsTb? _, out AppUserTb? _);
            return planStatus == Paid;
        }
    }
}
