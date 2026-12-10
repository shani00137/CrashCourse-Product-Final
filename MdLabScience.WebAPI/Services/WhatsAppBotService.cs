using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using MdLabScience.DbContext;

namespace MdLabScience.Services
{
    // Rule-based course FAQ assistant used by the WhatsApp webhook.
    // It answers course, price, enrollment and support questions without
    // keeping per-conversation state, so it scales without a session store.
    public class WhatsAppBotService
    {
        private static readonly Regex WordSplitter = new("[^a-z0-9]+", RegexOptions.Compiled);
        private static readonly Regex HtmlTags = new("<[^>]*>", RegexOptions.Compiled);

        private static readonly HashSet<string> StopWords = new(StringComparer.OrdinalIgnoreCase)
        {
            "course", "courses", "crash", "the", "and", "for", "with", "exam", "preparation", "program", "online"
        };

        private readonly ILogger<WhatsAppBotService> _logger;
        private readonly string _botName;
        private readonly string _supportEmail;
        private readonly string _storeUrl;
        private readonly string _playStoreUrl;

        public WhatsAppBotService(IConfiguration configuration, ILogger<WhatsAppBotService> logger)
        {
            _logger = logger;
            _botName = configuration["WhatsApp:BotName"] ?? "Crash Course Assistant";
            _supportEmail = configuration["WhatsApp:SupportEmail"]
                ?? configuration["Smtp:From"]
                ?? "postmaster@crashcourseonlin.net";
            _storeUrl = configuration["WhatsApp:StoreUrl"] ?? "https://crashcourseonlin.net/store";
            _playStoreUrl = configuration["WhatsApp:PlayStoreUrl"]
                ?? "https://play.google.com/store/apps/details?id=com.onlinecrashcourse.app";
        }

        public string BuildReply(string? incoming)
        {
            var text = (incoming ?? string.Empty).Trim();
            if (text.Length == 0)
            {
                return WelcomeMenu();
            }

            var lower = text.ToLowerInvariant();

            if (lower == "1" || ContainsAny(lower, "list courses", "course list", "show courses", "available courses", "browse courses", "which courses", "what courses"))
            {
                return CourseListReply();
            }

            if (lower == "2" || ContainsAny(lower, "price", "prices", "cost", "costs", "fee", "fees", "how much", "discount"))
            {
                var pricedCourse = FindCourse(lower);
                return pricedCourse != null ? CourseDetailReply(pricedCourse) : PriceListReply();
            }

            if (lower == "3" || ContainsAny(lower, "enrol", "enroll", "register", "sign up", "signup", "payment", "pay", "checkout", "stripe", "buy"))
            {
                return EnrollmentReply();
            }

            if (lower == "4" || ContainsAny(lower, "human", "agent", "support", "contact", "talk to", "representative", "call me", "customer service"))
            {
                return SupportReply();
            }

            if (ContainsAny(lower, "app", "android", "google play", "download", "mobile", "iphone", "ios"))
            {
                return AppReply();
            }

            var course = FindCourse(lower);
            if (course != null)
            {
                return CourseDetailReply(course);
            }

            if (HasWord(lower, "hi", "hello", "hey", "salam", "assalam", "start", "menu", "help"))
            {
                return WelcomeMenu();
            }

            if (ContainsAny(lower, "thank", "thanks", "shukriya"))
            {
                return $"You're welcome. If you need anything else, reply with a number from the menu:\n\n{Menu()}";
            }

            return $"Sorry, I did not understand that.\n\n{Menu()}";
        }

        private string WelcomeMenu()
        {
            return $"Hi, welcome to {_botName}. I can help you with courses, prices, enrollment and payments.\n\n{Menu()}";
        }

        private static string Menu()
        {
            return "1. View courses\n2. Prices\n3. How to enroll and pay\n4. Talk to support\n\nReply with a number or just ask your question.";
        }

        private string CourseListReply()
        {
            var courses = LoadCourses();
            if (courses.Count == 0)
            {
                return "There are no active courses right now. Please check back soon or reply 4 to talk to our team.";
            }

            var sb = new StringBuilder("Here are our available courses:\n\n");
            foreach (var course in courses.Take(10))
            {
                sb.AppendLine(course.CourseName ?? "Untitled course");
                sb.AppendLine(string.Join(" | ", BuildMeta(course)));
                sb.AppendLine();
            }

            sb.Append("Reply with a course name for full details, or send 4 to talk to a human.");
            return sb.ToString().TrimEnd();
        }

        private string PriceListReply()
        {
            var courses = LoadCourses();
            if (courses.Count == 0)
            {
                return "There are no active courses right now. Please reply 4 to talk to our team.";
            }

            var sb = new StringBuilder("Our course prices (one-time payment, no subscription):\n\n");
            foreach (var course in courses.Take(10))
            {
                sb.AppendLine($"{course.CourseName ?? "Untitled course"}: {FormatPrice(course.SaleRate)}");
            }

            sb.Append("\nReply with a course name to see full details.");
            return sb.ToString().TrimEnd();
        }

        private string CourseDetailReply(CourseTb course)
        {
            var sb = new StringBuilder();
            sb.AppendLine(course.CourseName ?? "Untitled course");
            if (!string.IsNullOrWhiteSpace(course.CourseCode))
            {
                sb.AppendLine($"Code: {course.CourseCode}");
            }
            sb.AppendLine($"Price: {FormatPrice(course.SaleRate)} (one-time)");

            if (!string.IsNullOrWhiteSpace(course.CourseDuration))
            {
                sb.AppendLine($"Duration: {course.CourseDuration}");
            }
            if (!string.IsNullOrWhiteSpace(course.CourseLevel))
            {
                sb.AppendLine($"Level: {course.CourseLevel}");
            }
            if (!string.IsNullOrWhiteSpace(course.InstructorName))
            {
                sb.AppendLine($"Instructor: {course.InstructorName}");
            }

            var description = StripHtml(course.CourseDescription);
            if (!string.IsNullOrWhiteSpace(description))
            {
                sb.AppendLine();
                sb.AppendLine(description.Length > 320 ? description[..320].TrimEnd() + "..." : description);
            }

            sb.AppendLine();
            sb.AppendLine($"To enroll, visit {_storeUrl} and click Enroll on this course, or reply 3 for the full steps.");
            return sb.ToString().TrimEnd();
        }

        private string EnrollmentReply()
        {
            return
                "Enrolling is easy:\n\n" +
                $"1. Open our course store: {_storeUrl}\n" +
                "2. Choose your course and click Enroll\n" +
                "3. Create an account or sign in\n" +
                "4. Pay securely with your card through Stripe\n" +
                "5. Download the Crash Course app on Google Play and sign in with the same account\n\n" +
                "Payment is one-time per course. There is no recurring subscription.\n\n" +
                "Reply 4 if you need help at any step.";
        }

        private string SupportReply()
        {
            return
                "Our team is happy to help.\n\n" +
                $"Email: {_supportEmail}\n" +
                "WhatsApp: reply here and a human agent will follow up during business hours.\n\n" +
                "Please describe your issue and include your username if you already have an account.";
        }

        private string AppReply()
        {
            return
                "The Crash Course app is available on Google Play for Android:\n\n" +
                $"{_playStoreUrl}\n\n" +
                "After checkout, sign in to the app with the same account you created on the website to read your course material.";
        }

        private List<CourseTb> LoadCourses()
        {
            try
            {
                using var db = new MdLabScienceDbEntities();
                return db.CourseTbs
                    .Where(course => course.IsActive && course.IsForMobile)
                    .OrderBy(course => course.CourseName)
                    .Take(20)
                    .ToList();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "WhatsApp bot could not load courses from the database.");
                return new List<CourseTb>();
            }
        }

        private CourseTb? FindCourse(string message)
        {
            var messageWords = WordSplitter.Split(message)
                .Where(word => word.Length > 0)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);

            CourseTb? best = null;
            var bestScore = 0;

            foreach (var course in LoadCourses())
            {
                var score = 0;
                var name = (course.CourseName ?? string.Empty).ToLowerInvariant();
                var code = (course.CourseCode ?? string.Empty).ToLowerInvariant();

                if (name.Length >= 4 && message.Contains(name, StringComparison.Ordinal))
                {
                    score += 10;
                }
                if (code.Length >= 2 && messageWords.Contains(code))
                {
                    score += 10;
                }

                foreach (var word in WordSplitter.Split(name))
                {
                    if (word.Length < 4 || StopWords.Contains(word))
                    {
                        continue;
                    }
                    if (messageWords.Contains(word))
                    {
                        score += 1;
                    }
                }

                if (score > bestScore)
                {
                    best = course;
                    bestScore = score;
                }
            }

            return bestScore > 0 ? best : null;
        }

        private static IEnumerable<string> BuildMeta(CourseTb course)
        {
            if (!string.IsNullOrWhiteSpace(course.CourseCode))
            {
                yield return course.CourseCode!;
            }
            yield return FormatPrice(course.SaleRate);
            if (!string.IsNullOrWhiteSpace(course.CourseDuration))
            {
                yield return course.CourseDuration!;
            }
            if (!string.IsNullOrWhiteSpace(course.CourseLevel))
            {
                yield return course.CourseLevel!;
            }
        }

        private static string FormatPrice(double rate)
        {
            if (rate <= 0)
            {
                return "Free";
            }
            return "$" + rate.ToString("0.##", CultureInfo.InvariantCulture);
        }

        private static string StripHtml(string? value)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return string.Empty;
            }
            return Regex.Replace(HtmlTags.Replace(value, " "), @"\s+", " ").Trim();
        }

        private static bool ContainsAny(string text, params string[] values) =>
            values.Any(value => text.Contains(value, StringComparison.Ordinal));

        private static bool HasWord(string text, params string[] words)
        {
            var tokens = WordSplitter.Split(text)
                .Where(token => token.Length > 0)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);
            return words.Any(tokens.Contains);
        }
    }
}
