using ClosedXML.Excel;
using Docnet.Core;
using Docnet.Core.Models;
using Docnet.Core.Readers;
using EMCQWebApi.Models;
using ExcelDataReader;
using MdLabScience.DbContext;
using MdLabScience.Models;
using MdLabScience.Services;
using MdLabScience.Utility;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OpenAI.Chat;
using System;
using System.Collections.Generic;
using System.Data;
using System.IO;
using System.Linq;
using System.Net.Http.Headers;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace MdLabScience.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class QuestionsController : ControllerBase
    {
        private static TimeZoneInfo Pakistan_Standard_Time = TimeZoneInfo.FindSystemTimeZoneById("Pakistan Standard Time");
        private readonly IWebHostEnvironment _env;
        private readonly IConfiguration _configuration;
        private readonly R2StorageService _r2Storage;

        public QuestionsController(IWebHostEnvironment env, IConfiguration configuration, R2StorageService r2Storage)
        {
            _env = env;
            _configuration = configuration;
            _r2Storage = r2Storage;
        }

        private bool IsAdmin => AppUserAccess.IsAdmin(User);
        private int CurrentAppUserId => AppUserAccess.CurrentAppUserId(User);

        private string GetExerciseAccess(MdLabScienceDbEntities db, int courseId)
        {
            if (IsAdmin) return AppUserAccess.Paid;
            if (CurrentAppUserId <= 0 || courseId <= 0) return AppUserAccess.Blocked;

            string planStatus = AppUserAccess.GetPlanStatusForAppUserId(db, CurrentAppUserId, out ApplicantsTb? applicant, out AppUserTb? _);
            if (planStatus != AppUserAccess.Paid && planStatus != AppUserAccess.Trial)
            {
                return planStatus;
            }
            if (!AppUserAccess.IsEnrolledInCourse(db, applicant?.ApplicantId ?? 0, courseId))
            {
                return AppUserAccess.Pending;
            }
            return planStatus;
        }

        // Rich-text editors upload images here first; the returned path is then
        // embedded in QuestionContent/Explanation as an <img src="..."> tag.
        [HttpPost]
        [Route("api/Questions/UploadImage")]
        [Route("UploadImage")]
        public async Task<IActionResult> UploadImage([FromForm] IFormFile file)
        {
            if (file == null || file.Length == 0)
            {
                return BadRequest(new { message = "No image was uploaded." });
            }

            var contentType = (file.ContentType ?? string.Empty).ToLowerInvariant();
            var allowed = new[] { "image/png", "image/jpeg", "image/webp", "image/gif" };
            if (!allowed.Contains(contentType))
            {
                return BadRequest(new { message = "Only PNG, JPG, WEBP and GIF images are allowed." });
            }

            const long maxBytes = 5 * 1024 * 1024;
            if (file.Length > maxBytes)
            {
                return BadRequest(new { message = "Image must be 5 MB or smaller." });
            }

            var storedPath = await _r2Storage.UploadAsync(file, "questions/images");
            if (string.IsNullOrWhiteSpace(storedPath))
            {
                return StatusCode(500, new { message = "Image upload failed. Please try again." });
            }

            return Ok(new { url = storedPath, name = Path.GetFileName(file.FileName) });
        }

        [HttpPost]
        [Route("api/Questions/DeleteImage")]
        [Route("DeleteImage")]
        public async Task<IActionResult> DeleteImage([FromBody] DeleteQuestionImageRequest request)
        {
            var key = _r2Storage.GetObjectKey(request?.Path ?? request?.Url ?? request?.Key);
            if (string.IsNullOrWhiteSpace(key) ||
                !key.StartsWith("questions/images/", StringComparison.OrdinalIgnoreCase) ||
                key.Contains("..") ||
                key.Contains("\\") ||
                key.StartsWith("/"))
            {
                return BadRequest(new { message = "Invalid image path." });
            }

            var deleted = await _r2Storage.DeleteAsync(key);
            if (!deleted)
            {
                return StatusCode(500, new { message = "Image deletion failed. Please try again." });
            }

            return Ok(new { deleted = true, key });
        }

        [HttpPost]
        [Route("api/Questions/GetAllQuestions")]
        public IActionResult GetAllQuestions([FromBody] PaginationFilter filter)
        {
            try
            {
                using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                {
                    var filtered = (from c in db.QuestionsTBs
                                    where (filter.CourseId == null || c.CourseId == filter.CourseId)
                                          && (string.IsNullOrEmpty(filter.SearchTerm) || c.QuestionContent.Contains(filter.SearchTerm))
                                    select c);

                    var totalRecords = filtered.Count();

                    var pagedQuestionIds = filtered.AsNoTracking()
                        .OrderBy(c => c.QuestionId)
                        .Select(c => c.QuestionId)
                        .Skip((filter.PageNumber - 1) * filter.PageSize)
                        .Take(filter.PageSize)
                        .ToList();

                    var rows = (from c in db.QuestionsTBs.AsNoTracking()
                                join q in db.CourseTbs.AsNoTracking() on c.CourseId equals q.CourseId
                                where pagedQuestionIds.Contains(c.QuestionId)
                                select new
                                {
                                    c.QuestionContent,
                                    c.Explanation,
                                    c.QuestionId,
                                    c.DateTime,
                                    c.CourseId,
                                    c.VerifiedBy,
                                    q.CourseName
                                }).OrderBy(x => x.QuestionId).ToList();

                    var options = db.QuestionOptionsTbs.AsNoTracking()
                        .Where(o => o.QuestionId != null && pagedQuestionIds.Contains(o.QuestionId.Value))
                        .ToList();

                    var Query = rows.Select(r => new
                    {
                        r.QuestionContent,
                        r.Explanation,
                        r.QuestionId,
                        r.DateTime,
                        r.CourseId,
                        r.VerifiedBy,
                        r.CourseName,
                        IsSelected = false,
                        QuestionOptions = options.Where(o => o.QuestionId == r.QuestionId).ToList()
                    }).ToList();

                    return Ok(new PagedResponse<List<object>>(Query.Cast<object>().ToList(), filter.PageNumber, filter.PageSize, totalRecords));
                }
            }
            catch (Exception ex)
            {
                return Ok(ex.ToString());
            }
        }

        [HttpGet]
        [Route("api/Questions/GetNextQuestion/{QuestionId}")]
        public IActionResult GetNextQuestion(int QuestionId)
        {
            var Query = (dynamic)null;
            try
            {
                using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                {
                    int IncrementQuestion = 0;
                    if (QuestionId == 0)
                    {
                        IncrementQuestion = 1;
                    }
                    else
                    {
                        IncrementQuestion = QuestionId + 1;
                    }
                    Query = (from c in db.QuestionsTBs
                             join q in db.CourseTbs on c.CourseId equals q.CourseId
                             where c.QuestionId == IncrementQuestion
                             select new
                             {
                                 c.QuestionContent,
                                 c.Explanation,
                                 c.QuestionId,
                                 c.DateTime,
                                 c.CourseId,
                                 c.VerifiedBy,
                                 q.CourseName,
                                 IsSelected = false,
                                 QuestionOptions = db.QuestionOptionsTbs.Where(x => x.QuestionId == c.QuestionId).ToList(),
                             }).OrderBy(x => x.QuestionId).ToList();
                    return Ok(Query);
                }
            }
            catch (Exception ex)
            {
                Query = ex.ToString();
            }
            return Ok(Query);
        }

        [HttpGet]
        [Route("api/Questions/GetLastQuestion/{QuestionId}")]
        public IActionResult GetLastQuestion(int QuestionId)
        {
            var Query = (dynamic)null;
            try
            {
                using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                {
                    int IncrementQuestion = QuestionId - 1;
                    if (IncrementQuestion == 0)
                    {
                        IncrementQuestion = 1;
                    }
                    Query = (from c in db.QuestionsTBs
                             join q in db.CourseTbs on c.CourseId equals q.CourseId
                             where c.QuestionId == IncrementQuestion
                             select new
                             {
                                 c.QuestionContent,
                                 c.Explanation,
                                 c.QuestionId,
                                 c.DateTime,
                                 c.CourseId,
                                 c.VerifiedBy,
                                 q.CourseName,
                                 IsSelected = false,
                                 QuestionOptions = db.QuestionOptionsTbs.Where(x => x.QuestionId == c.QuestionId).ToList(),
                             }).OrderBy(x => x.QuestionId).ToList();
                    return Ok(Query);
                }
            }
            catch (Exception ex)
            {
                Query = ex.ToString();
            }
            return Ok(Query);
        }

        [HttpGet]
        [Route("api/Questions/GetQuestionById/{QuestionId}")]
        public IActionResult GetQuestionById(int QuestionId)
        {
            var Query = (dynamic)null;
            try
            {
                using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                {
                    Query = (from c in db.QuestionsTBs
                             join q in db.CourseTbs on c.CourseId equals q.CourseId
                             where c.QuestionId == QuestionId
                             select new
                             {
                                 c.QuestionContent,
                                 c.Explanation,
                                 c.QuestionId,
                                 c.DateTime,
                                 c.CourseId,
                                 c.VerifiedBy,
                                 q.CourseName,
                                 IsSelected = false,
                                 QuestionOptions = db.QuestionOptionsTbs.Where(x => x.QuestionId == c.QuestionId).ToList(),
                             }).OrderBy(x => x.QuestionId).ToList();
                    return Ok(Query);
                }
            }
            catch (Exception ex)
            {
                Query = ex.ToString();
            }
            return Ok(Query);
        }

        [HttpGet]
        [Route("api/Questions/FilterQuestions/{CatagoryId},{SubCatagorId}")]
        public IActionResult FilterQuestions(int CatagoryId, int SubCatagorId)
        {
            var Query = (dynamic)null;
            try
            {
                using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                {
                    Query = (from c in db.QuestionsTBs
                             join q in db.CourseTbs on c.CourseId equals q.CourseId
                             where c.CourseId == CatagoryId
                             select new
                             {
                                 c.QuestionContent,
                                 c.Explanation,
                                 c.QuestionId,
                                 c.DateTime,
                                 c.CourseId,
                                 c.VerifiedBy,
                                 q.CourseName,
                                 IsSelected = false,
                                 QuestionOptions = db.QuestionOptionsTbs.Where(x => x.QuestionId == c.QuestionId).ToList(),
                             }).OrderBy(x => x.QuestionContent).ToList();
                    return Ok(Query);
                }
            }
            catch (Exception ex)
            {
                Query = ex.ToString();
            }
            return Ok(Query);
        }

        [NonAction]
        public string StripHTMLConvert(string html)
        {
            var regex = new Regex("<[^>]+>", RegexOptions.IgnoreCase);
            return System.Net.WebUtility.HtmlDecode(regex.Replace(html, ""));
        }

        [HttpPost]
        [Route("api/Questions/SaveQuestions")]
        public String SaveQuestions([FromBody] QuestionMD value)
        {
            String ResponseMessage = "";
            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                int QuestionId = 1;
                var GetMaxNo = (from c in db.QuestionsTBs select c.QuestionId).ToList();
                if (GetMaxNo.Count > 0)
                {
                    QuestionId = 1 + int.Parse(GetMaxNo.Max().ToString());
                }
                QuestionsTB Qt = new QuestionsTB();
                Qt.QuestionContent = value.QuestionContent;
                Qt.Explanation = value.Explanation;
                Qt.QuestionId = QuestionId;
                Qt.CourseId = value.CourseId;
                Qt.DateTime = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Pakistan_Standard_Time);
                db.QuestionsTBs.Add(Qt);
                db.SaveChanges();

                foreach (var q in value.QuestionOptionsList)
                {
                    QuestionOptionsTb Qto = new QuestionOptionsTb();
                    Qto.QuestionId = QuestionId;
                    Qto.Options = q.Options;
                    Qto.IsRightAns = q.IsRightAns;
                    db.QuestionOptionsTbs.Add(Qto);
                    db.SaveChanges();
                }

                ResponseMessage = "Question Save Sucessfuly..!";
            }
            return ResponseMessage;
        }

        [HttpPut]
        [Route("api/Questions/EditQuestion")]
        public String EditQuestion([FromBody] QuestionMD value)
        {
            String ResponseMessage = "";
            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                var UpdateQuery = db.QuestionsTBs.Where(x => x.QuestionId == value.QuestionId).ToList();
                if (UpdateQuery.Count > 0)
                {
                    UpdateQuery[0].QuestionContent = value.QuestionContent;
                    UpdateQuery[0].Explanation = value.Explanation;
                    UpdateQuery[0].CourseId = value.CourseId;
                    if (!string.IsNullOrEmpty(value.VerifiedBy))
                    {
                        UpdateQuery[0].VerifiedBy = value.VerifiedBy;
                    }
                    db.SaveChanges();
                    ResponseMessage = "Question Updated Sucessfuly..!";
                    var OptionsQuery = db.QuestionOptionsTbs.Where(x => x.QuestionId == value.QuestionId).ToList();
                    if (OptionsQuery.Count > 0)
                    {
                        foreach (var d in OptionsQuery)
                        {
                            var DeleteOption = db.QuestionOptionsTbs.Where(x => x.QuestionId == d.QuestionId).FirstOrDefault();
                            db.QuestionOptionsTbs.Remove(DeleteOption);
                            db.SaveChanges();
                        }
                    }

                    foreach (var q in value.QuestionOptionsList)
                    {
                        QuestionOptionsTb Qto = new QuestionOptionsTb();
                        Qto.QuestionId = value.QuestionId;
                        Qto.Options = q.Options;
                        Qto.IsRightAns = q.IsRightAns;
                        db.QuestionOptionsTbs.Add(Qto);
                        db.SaveChanges();
                    }
                }
            }
            return ResponseMessage;
        }

        [HttpPost]
        [Route("api/Questions/UpdateQuestionVerifiedBy")]
        public String UpdateQuestionVerifiedBy([FromBody] UpdateQuestionVerifiedByRequest value)
        {
            String ResponseMessage = "";
            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                var Query = db.QuestionsTBs.Where(x => x.QuestionId == value.QuestionId).ToList();
                if (Query.Count > 0)
                {
                    Query[0].VerifiedBy = string.IsNullOrEmpty(value.VerifiedBy) ? null : value.VerifiedBy;
                    db.SaveChanges();
                    ResponseMessage = "Question verification updated successfully..!";
                }
                else
                {
                    ResponseMessage = "Question not found..!";
                }
            }
            return ResponseMessage;
        }

        [HttpGet]
        [Route("api/Questions/DeleteQuestion/{id}")]
        public String DeleteQuestion(int id)
        {
            String ResponseMessage = "";
            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                var Query = db.QuestionsTBs.Where(x => x.QuestionId == id).ToList();
                if (Query.Count > 0)
                {
                    var DeleteQuery = db.QuestionsTBs.Where(x => x.QuestionId == id).FirstOrDefault();
                    db.QuestionsTBs.Remove(DeleteQuery);
                    db.SaveChanges();
                    var OptionsQuery = db.QuestionOptionsTbs.Where(x => x.QuestionId == id).ToList();
                    if (OptionsQuery.Count > 0)
                    {
                        foreach (var d in OptionsQuery)
                        {
                            var DeleteOption = db.QuestionOptionsTbs.Where(x => x.QuestionId == d.QuestionId).FirstOrDefault();
                            db.QuestionOptionsTbs.Remove(DeleteOption);
                            db.SaveChanges();
                        }
                    }
                    ResponseMessage = "Question Deleted Sucessfuly..!";
                }
            }
            return ResponseMessage;
        }

        [HttpPost]
        [Route("api/Questions/DeleteMultipleQuestions")]
        public String DeleteMultipleQuestions([FromBody] QuestionDeleteMD value)
        {
            string MessageReponse = "";
            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                foreach (var q in value.QuestionList)
                {
                    var Query = db.QuestionsTBs.Where(x => x.QuestionId == q.QuestionId).FirstOrDefault();
                    db.QuestionsTBs.Remove(Query);
                    db.SaveChanges();

                    var Options = db.QuestionOptionsTbs.Where(x => x.QuestionId == q.QuestionId).ToList();
                    if (Options.Count > 0)
                    {
                        foreach (var d in Options)
                        {
                            var DeleteOptions = db.QuestionOptionsTbs.Where(x => x.QuestionJobOptionId == d.QuestionJobOptionId).FirstOrDefault();
                            db.QuestionOptionsTbs.Remove(DeleteOptions);
                            db.SaveChanges();
                        }
                    }
                }
                return MessageReponse = value.QuestionList.Count().ToString() + " Record deleted..!";
            }
        }

        // Deletes every question (and its options) that belongs to a course.
        // Used by the admin "Delete All" action on the Question Bank when a
        // course filter is active.
        [HttpPost]
        [Route("api/Questions/DeleteQuestionsByCourse")]
        public String DeleteQuestionsByCourse([FromBody] QuestionDeleteMD value)
        {
            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                if (value == null || value.CourseId <= 0)
                {
                    return "No course selected.";
                }

                var questions = db.QuestionsTBs.Where(x => x.CourseId == value.CourseId).ToList();
                if (questions.Count == 0)
                {
                    return "No questions found for this course.";
                }

                foreach (var q in questions)
                {
                    var options = db.QuestionOptionsTbs.Where(x => x.QuestionId == q.QuestionId).ToList();
                    if (options.Count > 0)
                    {
                        db.QuestionOptionsTbs.RemoveRange(options);
                    }
                    db.QuestionsTBs.Remove(q);
                }
                db.SaveChanges();

                return questions.Count.ToString() + " Record deleted..!";
            }
        }

        [HttpDelete]
        [Route("api/Questions/DeleteQuestionOption/{id},{OpId}")]
        public String DeleteQuestionOption(int id, int OpId)
        {
            String ResponseMessage = "";
            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                var Query = db.QuestionOptionsTbs.Where(x => x.QuestionId == id && x.QuestionId == OpId).ToList();
                if (Query.Count > 0)
                {
                    var DeleteQuery = db.QuestionOptionsTbs.Where(x => x.QuestionId == id && x.QuestionId == OpId).FirstOrDefault();
                    db.QuestionOptionsTbs.Remove(DeleteQuery);
                    db.SaveChanges();
                    ResponseMessage = "Question Option Deleted Sucessfuly..!";
                }
            }
            return ResponseMessage;
        }

        [NonAction]
        public string StripHTML(string html)
        {
            var regex = new Regex("<[^>]+>", RegexOptions.IgnoreCase);
            return System.Net.WebUtility.HtmlDecode(regex.Replace(html, ""));
        }

        [NonAction]
        public string SanitizeRichText(string html)
        {
            if (string.IsNullOrWhiteSpace(html)) return "";
            var cleaned = Regex.Replace(html, "<script[\\s\\S]*?</script>", "", RegexOptions.IgnoreCase);
            cleaned = Regex.Replace(cleaned, "\\son\\w+\\s*=\\s*([\"']).*?\\1", "", RegexOptions.IgnoreCase);
            cleaned = Regex.Replace(cleaned, "javascript:", "", RegexOptions.IgnoreCase);
            return System.Net.WebUtility.HtmlDecode(cleaned);
        }

        [HttpGet]
        [Route("api/Questions/ExportQuestion/{CourseId}")]
        public IActionResult ExportQuestion(int CourseId, [FromQuery] string searchTerm = "")
        {
            DataTable dt = new DataTable();

            dt.Columns.Add("QuestionId", typeof(int));
            dt.Columns.Add("CourseId");
            dt.Columns.Add("Course Name");
            dt.Columns.Add("QuestionContent");
            dt.Columns.Add("DateTime");
            dt.Columns.Add("RightOption");
            dt.Columns.Add("Option1");
            dt.Columns.Add("Option2");
            dt.Columns.Add("Option3");
            dt.Columns.Add("Option4");
            dt.Columns.Add("Option5");
            dt.Columns.Add("Option6");
            dt.Columns.Add("Option7");
            dt.Columns.Add("Option8");
            dt.Columns.Add("Option9");
            dt.Columns.Add("RightOptionNo");

            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                // CourseId <= 0 means "every course"; searchTerm narrows the export
                // to the same filter the Question Bank list is showing.
                string term = (searchTerm ?? "").Trim();
                var Query = (from c in db.QuestionsTBs
                             join q in db.CourseTbs on c.CourseId equals q.CourseId
                             where (CourseId <= 0 || c.CourseId == CourseId)
                                   && (string.IsNullOrEmpty(term) || c.QuestionContent.Contains(term))
                             select new
                             {
                                 c.QuestionContent,
                                 c.Explanation,
                                 c.QuestionId,
                                 c.DateTime,
                                 q.CourseName,
                                 c.CourseId,
                                 QuestionOptions = db.QuestionOptionsTbs.Where(x => x.QuestionId == c.QuestionId).ToList()
                             }).OrderByDescending(x => x.QuestionId).ToList();

                foreach (var q in Query)
                {
                    string RightOptions = "";
                    var right = q.QuestionOptions.FirstOrDefault(x => x.IsRightAns == true);
                    if (right?.Options != null)
                    {
                        RightOptions = StripHTML(right.Options);
                    }

                    var row = dt.NewRow();
                    row["QuestionId"] = q.QuestionId;
                    row["CourseId"] = q.CourseId;
                    row["Course Name"] = q.CourseName;
                    row["QuestionContent"] = StripHTML(q.QuestionContent);
                    row["DateTime"] = q.DateTime;
                    row["RightOption"] = RightOptions;

                    int counter = 1;
                    foreach (var m in q.QuestionOptions)
                    {
                        if (counter > 9) break;
                        row["Option" + counter] = StripHTML(m.Options);
                        if (m.IsRightAns == true)
                        {
                            row["RightOptionNo"] = counter;
                        }
                        counter++;
                    }

                    dt.Rows.Add(row);
                }

                using (XLWorkbook wb = new XLWorkbook())
                {
                    wb.Worksheets.Add(dt, "Question");
                    wb.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
                    wb.Style.Font.Bold = true;

                    using (MemoryStream memoryStream = new MemoryStream())
                    {
                        wb.SaveAs(memoryStream);
                        memoryStream.Seek(0, SeekOrigin.Begin);
                        byte[] buffer = memoryStream.ToArray();
                        return File(buffer, "application/octet-stream", "Question.xlsx");
                    }
                }
            }
        }

        [NonAction]
        public bool ValidateIdentity(String CourseId, String RightOption)
        {
            bool IsValid = false;
            if (CourseId != "" && RightOption != "")
            {
                int CataId = int.Parse(CourseId);
                using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                {
                    bool CheckCourseId = db.CourseTbs.Where(x => x.CourseId == CataId).Any();
                    if (CheckCourseId == true)
                    {
                        IsValid = true;
                    }
                }
                var isNumeric = int.TryParse(RightOption, out int n);
                if (isNumeric == false)
                {
                    IsValid = false;
                }
            }
            else
            {
                IsValid = false;
            }
            return IsValid;
        }

        /// <summary>Header columns ImportQuestion requires, in workbook order.</summary>
        private static readonly string[] QuestionImportColumns =
        {
            "CourseId", "QuestionContent", "Option1", "RightOption"
        };

        /// <summary>Reads a cell as trimmed text, tolerating header-name casing.</summary>
        private static string Cell(DataRow row, string columnName)
        {
            if (!row.Table.Columns.Contains(columnName)) return "";
            var value = row[columnName];
            return value == null || value == DBNull.Value ? "" : value.ToString().Trim();
        }

        [HttpPost]
        [Route("api/Questions/ImportQuestion")]
        public async Task<IActionResult> ImportQuestion()
        {
            try
            {
                if (Request.Form.Files.Count == 0)
                {
                    return BadRequest(new { succeeded = false, message = "No file was uploaded. Attach a .xls or .xlsx workbook." });
                }

                var file = Request.Form.Files[0];
                var filename = file.FileName ?? "";
                var lowerName = filename.ToLowerInvariant();
                if (!lowerName.EndsWith(".xls") && !lowerName.EndsWith(".xlsx"))
                {
                    return BadRequest(new { succeeded = false, message = "Invalid file type. Only .xls and .xlsx workbooks are accepted." });
                }

                DataTable dt = new DataTable();
                using (var stream = file.OpenReadStream())
                {
                    IExcelDataReader excelReader = lowerName.EndsWith(".xls")
                        ? ExcelReaderFactory.CreateBinaryReader(stream)
                        : ExcelReaderFactory.CreateOpenXmlReader(stream);

                    var conf = new ExcelDataSetConfiguration()
                    {
                        ConfigureDataTable = (tableReader) => new ExcelDataTableConfiguration()
                        {
                            UseHeaderRow = true
                        }
                    };

                    var dataSet = excelReader.AsDataSet(conf);
                    if (dataSet.Tables.Count == 0)
                    {
                        return BadRequest(new { succeeded = false, message = "The workbook has no sheets." });
                    }
                    dt = dataSet.Tables[0];
                }

                var presentHeaders = dt.Columns.Cast<DataColumn>()
                    .Select(c => c.ColumnName.Trim())
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);
                var missing = QuestionImportColumns
                    .Where(c => !presentHeaders.Contains(c))
                    .ToList();
                if (missing.Count > 0)
                {
                    return BadRequest(new
                    {
                        succeeded = false,
                        message = "Missing required column(s): " + string.Join(", ", missing) +
                                  ". Expected: " + string.Join(", ", QuestionImportColumns) + "."
                    });
                }

                if (dt.Rows.Count == 0)
                {
                    return BadRequest(new { succeeded = false, message = "The workbook has a header row but no question rows." });
                }

                int imported = 0;
                int skipped = 0;

                using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                {
                    var existingIds = db.QuestionsTBs.Select(c => c.QuestionId).ToList();
                    int nextQuestionId = existingIds.Count > 0 ? 1 + existingIds.Max() : 1;

                    for (int i = 0; i < dt.Rows.Count; i++)
                    {
                        var row = dt.Rows[i];
                        string content = Cell(row, "QuestionContent");
                        string courseText = Cell(row, "CourseId");
                        string rightText = Cell(row, "RightOption");

                        bool hasContent = !string.IsNullOrWhiteSpace(content);
                        if (!hasContent && string.IsNullOrWhiteSpace(courseText) && string.IsNullOrWhiteSpace(rightText))
                        {
                            continue; // entirely blank row
                        }

                        if (!hasContent ||
                            !ValidateIdentity(courseText, rightText) ||
                            !int.TryParse(rightText, out int rightOption) ||
                            rightOption < 1 || rightOption > 8)
                        {
                            skipped++;
                            continue;
                        }

                        var optionTexts = new List<string>(8);
                        for (int k = 1; k <= 8; k++)
                        {
                            string opt = Cell(row, "Option" + k);
                            if (!string.IsNullOrWhiteSpace(opt))
                            {
                                optionTexts.Add(opt);
                            }
                        }
                        if (optionTexts.Count < 1)
                        {
                            skipped++; // at least one option is required by the importer
                            continue;
                        }
                        if (rightOption > optionTexts.Count)
                        {
                            skipped++; // right option must refer to a provided option
                            continue;
                        }

                        QuestionsTB question = new QuestionsTB();
                        question.QuestionId = nextQuestionId;
                        question.QuestionContent = content;
                        question.CourseId = int.Parse(courseText);
                        question.DateTime = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Pakistan_Standard_Time);
                        db.QuestionsTBs.Add(question);

                        for (int k = 0; k < optionTexts.Count; k++)
                        {
                            QuestionOptionsTb option = new QuestionOptionsTb();
                            option.QuestionId = nextQuestionId;
                            option.Options = optionTexts[k];
                            option.IsRightAns = rightOption == k + 1;
                            db.QuestionOptionsTbs.Add(option);
                        }

                        nextQuestionId++;
                        imported++;
                    }

                    if (imported > 0)
                    {
                        db.SaveChanges();
                    }
                }

                string message = imported > 0
                    ? imported + (imported == 1 ? " question imported successfully." : " questions imported successfully.")
                    : "No questions were imported. Check that CourseId is a valid course and RightOption is 1-8.";
                if (skipped > 0)
                {
                    message += " " + skipped + (skipped == 1 ? " row was skipped" : " rows were skipped") + " because the data was invalid.";
                }

                return Ok(new { succeeded = imported > 0, imported, skipped, message });
            }
            catch (Exception ex)
            {
                var msg = ex.Message;
                if (ex.InnerException != null) msg += " | Inner: " + ex.InnerException.Message;
                return StatusCode(500, new { succeeded = false, message = msg });
            }
        }

        [HttpPost]
        [Route("api/Questions/OcrPdf")]
        public async Task<IActionResult> OcrPdf([FromBody] PdfOcrRequest request)
        {
            try
            {
                if (string.IsNullOrEmpty(request?.ImageBase64))
                {
                    return BadRequest("ImageBase64 is required.");
                }

                byte[] imageBytes;
                try
                {
                    imageBytes = Convert.FromBase64String(request.ImageBase64);
                }
                catch (Exception bex)
                {
                    return BadRequest("ImageBase64 is not valid base64 data: " + bex.Message);
                }

                if (imageBytes.Length == 0)
                {
                    return BadRequest("ImageBase64 is empty.");
                }

                string serviceUrl = _configuration["Ocr:ServiceUrl"] ?? "http://localhost:5100/ocr";
                string fileName = (string.IsNullOrWhiteSpace(request.FileName) ? "page" : System.IO.Path.GetFileNameWithoutExtension(request.FileName))
                                  + ".png";

                using (var httpClient = new HttpClient())
                {
                    httpClient.Timeout = TimeSpan.FromMinutes(20);

                    using (var content = new MultipartFormDataContent())
                    using (var fileStream = new MemoryStream(imageBytes))
                    {
                        var fileContent = new StreamContent(fileStream);
                        fileContent.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("application/octet-stream");
                        content.Add(fileContent, "file", fileName);

                        HttpResponseMessage response;
                        try
                        {
                            response = await httpClient.PostAsync(serviceUrl, content);
                        }
                        catch (Exception httpEx)
                        {
                            Console.WriteLine($"[OcrPdf:Remote] {httpEx}");
                            return Ok(new PdfOcrResponse()
                            {
                                Succeeded = false,
                                Message = "Could not reach the OCR service at " + serviceUrl + ": " + httpEx.Message
                            });
                        }

                        string body = await response.Content.ReadAsStringAsync();

                        if (!response.IsSuccessStatusCode)
                        {
                            return Ok(new PdfOcrResponse()
                            {
                                Succeeded = false,
                                Message = "OCR service returned error (" + (int)response.StatusCode + "): " + body
                            });
                        }

                        var ocrResult = System.Text.Json.JsonSerializer.Deserialize<PdfOcrRemoteResult>(body,
                            new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true });

                        string text = ocrResult?.Text ?? string.Empty;

                        return Ok(new PdfOcrResponse()
                        {
                            Succeeded = true,
                            Message = "OCR completed successfully.",
                            FullText = text,
                            Pages = new List<PdfOcrPageResult>()
                            {
                                new PdfOcrPageResult()
                                {
                                    PageNumber = 1,
                                    Width = 0,
                                    Height = 0,
                                    Text = text
                                }
                            }
                        });
                    }
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[OcrPdf] {ex}");
                return Ok(new PdfOcrResponse()
                {
                    Succeeded = false,
                    Message = "OCR failed: " + ex.Message
                });
            }
        }
        
        

        [HttpPost]
        [Route("api/Questions/ParseOcrToQuestions")]
        public async Task<IActionResult> ParseOcrToQuestions([FromBody] ParseOcrRequest request)
        {
            try
            {
                if (string.IsNullOrEmpty(request?.OcrText))
                {
                    return BadRequest("OcrText is required.");
                }

                string apiKey = _configuration["OpenAI:ApiKey1"];
                string model = _configuration["OpenAI:Model"] ?? "gpt-4o";
                if (string.IsNullOrEmpty(apiKey))
                {
                    return Ok(new ParseOcrResponse()
                    {
                        Succeeded = false,
                        Message = "OpenAI ApiKey is not configured."
                    });
                }

                ChatClient client = new ChatClient(model, apiKey);

                string prompt = @"You are an expert exam question parser. Given the OCR text extracted from a PDF exam page, parse it into structured MCQ questions.

Rules:
1. Sort questions in their original order (Q1, Q2, Q3...).
2. Each question has exactly 4 options (A, B, C, D).
3. Mark exactly one option as the correct answer (correctIndex: 0=A, 1=B, 2=C, 3=D).
4. Add a brief explanation for the correct answer (max 200 words).
5. Preserve the original question text and option text as closely as possible.
6. If the OCR text is messy, clean up obvious OCR errors but keep the original meaning.
7. Return ONLY valid JSON, no commentary.

Return a JSON array with this exact structure:
[
  {
    ""questionContent"": ""question text here"",
    ""options"": [
      { ""text"": ""option A text"" },
      { ""text"": ""option B text"" },
      { ""text"": ""option C text"" },
      { ""text"": ""option D text"" }
    ],
    ""correctIndex"": 0,
    ""explanation"": ""brief explanation of the correct answer""
  }
]

OCR Text:
" + request.OcrText;

                ChatCompletion completion = await client.CompleteChatAsync(new UserChatMessage(prompt));
                string responseText = string.Join("", completion.Content.Select(c => c.Text));

                responseText = responseText.Trim();
                if (responseText.StartsWith("```"))
                {
                    responseText = responseText.Substring(responseText.IndexOf('\n') + 1);
                    if (responseText.EndsWith("```"))
                    {
                        responseText = responseText.Substring(0, responseText.LastIndexOf("```"));
                    }
                    responseText = responseText.Trim();
                }

                var questions = System.Text.Json.JsonSerializer.Deserialize<List<ParsedQuestionItem>>(responseText,
                    new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true });

                return Ok(new ParseOcrResponse()
                {
                    Succeeded = true,
                    Questions = questions ?? new List<ParsedQuestionItem>()
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[ParseOcrToQuestions] {ex}");
                return Ok(new ParseOcrResponse()
                {
                    Succeeded = false,
                    Message = "Failed to parse questions: " + ex.Message
                });
            }
        }

        [HttpPost]
        [Route("api/Questions/BulkSaveQuestions")]
        public IActionResult BulkSaveQuestions([FromBody] BulkSaveRequest request)
        {
            try
            {
                if (request?.Questions == null || request.Questions.Count == 0)
                {
                    return BadRequest("No questions to save.");
                }

                int savedCount = 0;
                using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                {
                    foreach (var q in request.Questions)
                    {
                        var GetMaxNo = (from c in db.QuestionsTBs select c.QuestionId).ToList();
                        int QuestionId = 1;
                        if (GetMaxNo.Count > 0)
                        {
                            QuestionId = 1 + int.Parse(GetMaxNo.Max().ToString());
                        }

                        QuestionsTB Qt = new QuestionsTB();
                        Qt.QuestionContent = q.QuestionContent;
                        Qt.Explanation = q.Explanation;
                        Qt.QuestionId = QuestionId;
                        Qt.CourseId = request.CourseId;
                        Qt.DateTime = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Pakistan_Standard_Time);
                        db.QuestionsTBs.Add(Qt);
                        db.SaveChanges();

                        if (q.QuestionOptionsList != null)
                        {
                            foreach (var opt in q.QuestionOptionsList)
                            {
                                QuestionOptionsTb Qto = new QuestionOptionsTb();
                                Qto.QuestionId = QuestionId;
                                Qto.Options = opt.Options;
                                Qto.IsRightAns = opt.IsRightAns;
                                db.QuestionOptionsTbs.Add(Qto);
                                db.SaveChanges();
                            }
                        }
                        savedCount++;
                    }
                }

                return Ok($"Successfully saved {savedCount} questions.");
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[BulkSaveQuestions] {ex}");
                return StatusCode(500, "Failed to save questions: " + ex.Message);
            }
        }

        [HttpPost]
        [Route("api/Questions/GenerateAiQuestions")]
        public async Task<IActionResult> GenerateAiQuestions([FromBody] GenerateAiRequest request)
        {
            try
            {
                if (request == null || request.CourseId <= 0)
                {
                    return BadRequest("CourseId is required.");
                }

                int count = Math.Clamp(request.Count, 1, 50);
                string difficulty = string.IsNullOrWhiteSpace(request.Difficulty) ? "Medium" : request.Difficulty;
                string courseName = "";
                string existingQuestionsJson = "";

                using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                {
                    var course = db.CourseTbs.FirstOrDefault(c => c.CourseId == request.CourseId);
                    if (course == null)
                    {
                        return BadRequest("Course not found.");
                    }
                    courseName = course.CourseName ?? "";

                    if (request.UseDatabase)
                    {
                        var dbQuestions = (from q in db.QuestionsTBs
                                           where q.CourseId == request.CourseId
                                           select new
                                           {
                                               q.QuestionContent,
                                               Options = db.QuestionOptionsTbs
                                                   .Where(o => o.QuestionId == q.QuestionId)
                                                   .Select(o => new { o.Options, o.IsRightAns })
                                                   .ToList()
                                           })
                                           .OrderBy(x => Guid.NewGuid())
                                           .Take(100)
                                           .ToList();

                        if (dbQuestions.Count > 0)
                        {
                            var sampleList = dbQuestions.Select(q => new
                            {
                                question = StripHTML(q.QuestionContent),
                                options = q.Options.Select(o => new
                                {
                                    text = StripHTML(o.Options),
                                    isCorrect = o.IsRightAns == true
                                }).ToList()
                            }).ToList();

                            existingQuestionsJson = System.Text.Json.JsonSerializer.Serialize(sampleList,
                                new System.Text.Json.JsonSerializerOptions { WriteIndented = false });
                        }
                    }
                }

                string apiKey = _configuration["OpenAI:ApiKey1"];
                string model = _configuration["OpenAI:Model"] ?? "gpt-4o";
                if (string.IsNullOrEmpty(apiKey))
                {
                    return Ok(new GenerateAiResponse()
                    {
                        Succeeded = false,
                        Message = "OpenAI ApiKey is not configured."
                    });
                }

                string dbSection = "";
                if (!string.IsNullOrEmpty(existingQuestionsJson))
                {
                    dbSection = $@"

Here are existing questions from the course database for reference. Use them as inspiration for topic coverage and style, but generate NEW and DIFFERENT questions — do NOT duplicate these:

{existingQuestionsJson}";
                }

                string customSection = "";
                if (!string.IsNullOrWhiteSpace(request.Prompt))
                {
                    customSection = $@"

Additional instructions from the user: {request.Prompt}";
                }

                string prompt = $@"You are an expert exam question writer for the course: ""{courseName}"".

Generate exactly {count} multiple-choice questions at **{difficulty}** difficulty level.

Rules:
1. Each question must have exactly 4 options (A, B, C, D).
2. Mark exactly one option as the correct answer (correctIndex: 0=A, 1=B, 2=C, 3=D).
3. Add a brief explanation for the correct answer (max 150 words).
4. Questions should be clear, unambiguous, and professionally written.
5. Vary the topics to provide good coverage of the subject matter.
6. Do NOT repeat or closely paraphrase the same question.
7. Return ONLY valid JSON, no commentary.{dbSection}{customSection}

Return a JSON array with this exact structure:
[
  {{
    ""questionContent"": ""question text here"",
    ""options"": [
      {{ ""text"": ""option A text"" }},
      {{ ""text"": ""option B text"" }},
      {{ ""text"": ""option C text"" }},
      {{ ""text"": ""option D text"" }}
    ],
    ""correctIndex"": 0,
    ""explanation"": ""brief explanation of the correct answer""
  }}
]";

                ChatClient client = new ChatClient(model, apiKey);

                ChatCompletion completion = await client.CompleteChatAsync(new UserChatMessage(prompt));
                string responseText = string.Join("", completion.Content.Select(c => c.Text));

                responseText = responseText.Trim();
                if (responseText.StartsWith("```"))
                {
                    responseText = responseText.Substring(responseText.IndexOf('\n') + 1);
                    if (responseText.EndsWith("```"))
                    {
                        responseText = responseText.Substring(0, responseText.LastIndexOf("```"));
                    }
                    responseText = responseText.Trim();
                }

                var questions = System.Text.Json.JsonSerializer.Deserialize<List<GenerateAiQuestionItem>>(responseText,
                    new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true });

                return Ok(new GenerateAiResponse()
                {
                    Succeeded = true,
                    Questions = questions ?? new List<GenerateAiQuestionItem>()
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[GenerateAiQuestions] {ex}");
                return Ok(new GenerateAiResponse()
                {
                    Succeeded = false,
                    Message = "AI generation failed: " + ex.Message
                });
            }
        }

        [HttpPost]
        [Route("api/Questions/ReviewQuestion")]
        public async Task<IActionResult> ReviewQuestion([FromBody] ReviewQuestionRequest request)
        {
            try
            {
                if (request == null || string.IsNullOrWhiteSpace(request.QuestionContent))
                {
                    return BadRequest("Question content is required.");
                }

                string apiKey = _configuration["OpenAI:ApiKey1"];
                string model = _configuration["OpenAI:Model"] ?? "gpt-4o";
                if (string.IsNullOrEmpty(apiKey))
                {
                    return Ok(new ReviewQuestionResponse()
                    {
                        Succeeded = false,
                        Message = "OpenAI ApiKey is not configured."
                    });
                }

                string originalJson = System.Text.Json.JsonSerializer.Serialize(request);

                string prompt = @"You are an expert MCQ exam reviewer. You review an existing multiple-choice question and its marked correct answer. Check whether the question is correct and whether the marked answer is the right option.

You will receive a JSON object:
{
  ""questionContent"": ""question text"",
  ""options"": [ ""option A"", ""option B"", ""option C"", ""option D"" ],
  ""correctIndex"": 0
}

Rules:
1. Check whether the question text is grammatically correct, clear, and unambiguous. Fix typos or messy OCR text, but preserve the original meaning.
2. Check whether exactly one option is objectively the correct answer. If the marked correctIndex is wrong, correct it.
3. If the question and the marked answer are already correct, set ""isCorrect"": true and return the original content unchanged.
4. If anything is wrong, set ""isCorrect"": false and return the fully corrected question text, the corrected options (exactly 4 options A-D), the corrected correctIndex (0=A, 1=B, 2=C, 3=D), and a brief explanation (max 150 words) of what was fixed.
5. If there are fewer than 4 options, pad with plausible options and mark exactly one as correct. If there are duplicate or nonsensical options, replace them.
6. Return ONLY valid JSON, no commentary.

Return JSON with this exact structure:
{
  ""isCorrect"": true,
  ""questionContent"": ""..."",
  ""options"": [""..."", ""..."", ""..."", ""...""],
  ""correctIndex"": 0,
  ""explanation"": ""...""
}

Question to review (JSON):
" + originalJson;

                ChatClient client = new ChatClient(model, apiKey);

                ChatCompletion completion = await client.CompleteChatAsync(new UserChatMessage(prompt));
                string responseText = string.Join("", completion.Content.Select(c => c.Text));

                responseText = responseText.Trim();
                if (responseText.StartsWith("```"))
                {
                    responseText = responseText.Substring(responseText.IndexOf('\n') + 1);
                    if (responseText.EndsWith("```"))
                    {
                        responseText = responseText.Substring(0, responseText.LastIndexOf("```"));
                    }
                    responseText = responseText.Trim();
                }

                var review = System.Text.Json.JsonSerializer.Deserialize<ReviewQuestionResponse>(responseText,
                    new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true });

                return Ok(new ReviewQuestionResponse()
                {
                    Succeeded = true,
                    IsCorrect = review?.IsCorrect == true,
                    QuestionContent = string.IsNullOrWhiteSpace(review?.QuestionContent) ? request.QuestionContent : review.QuestionContent,
                    Options = review?.Options ?? request.Options,
                    CorrectIndex = review?.CorrectIndex ?? request.CorrectIndex,
                    Explanation = review?.Explanation ?? "",
                    Message = review?.IsCorrect == true ? "The question and the marked answer are correct." : "The question was incorrect and has been corrected."
                });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[ReviewQuestion] {ex}");
                return Ok(new ReviewQuestionResponse()
                {
                    Succeeded = false,
                    Message = "AI review failed: " + ex.Message
                });
            }
        }

        [HttpGet]
        [Route("api/Questions/DownloadQuestionModel/{filename}")]
        public IActionResult DownloadQuestionModel(string filename)
        {
            var path = Path.Combine(_env.ContentRootPath, "ExcelFormate", filename + ".xlsx");
            if (System.IO.File.Exists(path))
            {
                var stream = new FileStream(path, FileMode.Open, FileAccess.Read);
                return File(stream, "application/octet-stream", Path.GetFileName(path));
            }

            // No bundled workbook available - generate a blank template matching
            // exactly what ImportQuestion reads so the upload always lines up.
            return File(
                BuildQuestionImportTemplate(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                filename + ".xlsx"
            );
        }

        /// <summary>
        /// Creates an empty question-import workbook with the header row the
        /// ImportQuestion endpoint requires, plus one worked example row.
        /// </summary>
        private byte[] BuildQuestionImportTemplate()
        {
            using (var workbook = new XLWorkbook())
            {
                var sheet = workbook.Worksheets.Add("Questions");
                string[] headers = { "CourseId", "QuestionContent", "Option1", "Option2", "Option3", "Option4", "RightOption" };
                for (int i = 0; i < headers.Length; i++)
                {
                    var cell = sheet.Cell(1, i + 1);
                    cell.Value = headers[i];
                    cell.Style.Font.Bold = true;
                    cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#C41E3A");
                    cell.Style.Font.FontColor = XLColor.White;
                }

                sheet.Cell(2, 1).Value = 1;
                sheet.Cell(2, 2).Value = "Which vitamin deficiency causes megaloblastic anaemia?";
                sheet.Cell(2, 3).Value = "Vitamin B12";
                sheet.Cell(2, 4).Value = "Vitamin C";
                sheet.Cell(2, 5).Value = "Iron";
                sheet.Cell(2, 6).Value = "Calcium";
                sheet.Cell(2, 7).Value = 1;

                sheet.Columns(1, headers.Length).AdjustToContents();
                sheet.SheetView.FreezeRows(1);

                using (var stream = new MemoryStream())
                {
                    workbook.SaveAs(stream);
                    return stream.ToArray();
                }
            }
        }

        [HttpGet]
        [Route("api/Questions/GetExerciseQuestionCount/{courseId}")]
        public IActionResult GetExerciseQuestionCount(int courseId)
        {
            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                string access = GetExerciseAccess(db, courseId);
                if (access != AppUserAccess.Paid && access != AppUserAccess.Trial)
                {
                    return StatusCode(403, new { message = "Active trial or Pro access to this course is required." });
                }

                int count = db.QuestionsTBs.Where(x => x.CourseId == courseId).Count();
                return Ok(new { courseId, questionCount = count });
            }
        }

        [HttpGet]
        [Route("api/Questions/TakeExercise/{start},{end},{courseid}")]
        public IActionResult TakeExercise(int start, int end, int courseid)
        {
            var result = new List<object>();
            using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
            {
                string access = GetExerciseAccess(db, courseid);
                if (access != AppUserAccess.Paid && access != AppUserAccess.Trial)
                {
                    return StatusCode(403, new { message = "Active trial or Pro access to this course is required. Please upgrade to continue." });
                }

                if (start > 0)
                {
                    start = start - 1;
                }
                db.Database.SetCommandTimeout(TimeSpan.FromSeconds(180));

                if (access == AppUserAccess.Trial)
                {
                    // Trial preview: only inside the first two 50-question blocks
                    // (1..100), and at most 10 questions per request.
                    const int trialMaxQuestionIndex = 100;
                    const int trialMaxPerRequest = 10;
                    int requestedCount = Math.Max(0, end - start);
                    if (start < 0 || start >= trialMaxQuestionIndex || requestedCount <= 0)
                    {
                        return StatusCode(403, new { message = "Trial access is limited to the first two exercises." });
                    }
                    int trialTake = Math.Min(Math.Min(requestedCount, trialMaxPerRequest), trialMaxQuestionIndex - start);
                    int skip = start;
                    var trialQuery = (from c in db.QuestionsTBs
                                      where c.CourseId == courseid
                                      select new
                                      {
                                          QuestionId = c.QuestionId,
                                          QuestionOptions = db.QuestionOptionsTbs.Where(x => x.QuestionId == c.QuestionId).ToList(),
                                          QuestionContent = c.QuestionContent,
                                          Explanation = c.Explanation
                                      }).OrderBy(x => x.QuestionId).Skip(skip).Take(trialTake).ToList();
                    foreach (var q in trialQuery)
                    {
                        int OpIndex = 1;
                        int RightOption = 0;
                        var options = new Dictionary<string, string>();
                        foreach (var w in q.QuestionOptions)
                        {
                            options["Option" + OpIndex] = StripHTML(w.Options);
                            if (w.IsRightAns == true)
                            {
                                RightOption = OpIndex;
                            }
                            OpIndex++;
                        }
                        result.Add(new
                        {
                            QuestionId = q.QuestionId,
                            QuestionContent = SanitizeRichText(q.QuestionContent),
                            RightOption,
                            Option1 = GetOption(options, "Option1"),
                            Option2 = GetOption(options, "Option2"),
                            Option3 = GetOption(options, "Option3"),
                            Option4 = GetOption(options, "Option4"),
                            Option5 = GetOption(options, "Option5"),
                            Option6 = GetOption(options, "Option6"),
                            Option7 = GetOption(options, "Option7"),
                            Option8 = GetOption(options, "Option8"),
                            Explanation = "",
                            isSelected = false
                        });
                    }
                    return Ok(result);
                }

                var QuestionQuery = (from c in db.QuestionsTBs
                                     where c.CourseId == courseid
                                     select new
                                     {
                                         QuestionId = c.QuestionId,
                                         QuestionOptions = db.QuestionOptionsTbs.Where(x => x.QuestionId == c.QuestionId).ToList(),
                                         QuestionContent = c.QuestionContent,
                                         Explanation = c.Explanation
                                     }).OrderBy(x => x.QuestionId).Take(end).Skip(start).ToList();

                foreach (var q in QuestionQuery)
                {
                    int OpIndex = 1;
                    int RightOption = 0;
                    var options = new Dictionary<string, string>();
                    foreach (var w in q.QuestionOptions)
                    {
                        options["Option" + OpIndex] = StripHTML(w.Options);
                        if (w.IsRightAns == true)
                        {
                            RightOption = OpIndex;
                        }
                        OpIndex++;
                    }
                    result.Add(new
                    {
                        QuestionId = q.QuestionId,
                        QuestionContent = SanitizeRichText(q.QuestionContent),
                        RightOption,
                        Option1 = GetOption(options, "Option1"),
                        Option2 = GetOption(options, "Option2"),
                        Option3 = GetOption(options, "Option3"),
                        Option4 = GetOption(options, "Option4"),
                        Option5 = GetOption(options, "Option5"),
                        Option6 = GetOption(options, "Option6"),
                        Option7 = GetOption(options, "Option7"),
                        Option8 = GetOption(options, "Option8"),
                        Explanation = string.IsNullOrWhiteSpace(q.Explanation) ? "" : SanitizeRichText(q.Explanation),
                        isSelected = false
                    });
                }
                return Ok(result);
            }
        }

        [HttpPost]
        [Route("api/Questions/ExplainQuestion")]
        public async Task<IActionResult> ExplainQuestion([FromBody] ExplainQuestionRequest request)
        {
            try
            {
                if (!IsAdmin)
                {
                    using (MdLabScienceDbEntities db = new MdLabScienceDbEntities())
                    {
                        if (CurrentAppUserId <= 0)
                        {
                            return Ok(new ExplainQuestionResponse { Succeeded = false, Message = "Please sign in to use AI explanations." });
                        }
                        string planStatus = AppUserAccess.GetPlanStatusForAppUserId(db, CurrentAppUserId, out ApplicantsTb? _, out AppUserTb? currentAppUser);
                        if (planStatus != AppUserAccess.Paid || currentAppUser?.IsAIAllowed != true)
                        {
                            return Ok(new ExplainQuestionResponse { Succeeded = false, Message = "AI explanations are available on an active Pro plan with AI access enabled." });
                        }
                    }
                }

                string questionText = request?.Question?.Trim();
                if (string.IsNullOrEmpty(questionText))
                {
                    return Ok(new ExplainQuestionResponse()
                    {
                        Succeeded = false,
                        Message = "Question text is required."
                    });
                }

                string apiKey = _configuration["OpenAI:ApiKey1"];
                string model = _configuration["OpenAI:Model"] ?? "gpt-4o";
                if (string.IsNullOrEmpty(apiKey))
                {
                    return Ok(new ExplainQuestionResponse()
                    {
                        Succeeded = false,
                        Message = "OpenAI ApiKey is not configured."
                    });
                }

                string optionsText = "";
                if (request.Options != null && request.Options.Count > 0)
                {
                    optionsText = string.Join("\n", request.Options
                        .Where(o => !string.IsNullOrWhiteSpace(o))
                        .Select((o, i) => $"{(char)('A' + i)}. {o.Trim()}"));
                }

                string userPrompt = string.IsNullOrWhiteSpace(request?.Prompt)
                    ? "Please explain this question in simple, easy-to-understand terms."
                    : request.Prompt.Trim();

                int maxWords = request.MaxWords > 0 ? request.MaxWords : 130;

                string prompt = $@"You are a friendly medical tutor helping a student who is doing an MCQ exercise. Keep answers short and exam-focused.

Question: ""{StripHTML(questionText)}""

Options:
{optionsText}

The student asks: ""{userPrompt}""

Rules:
1. Answer the student's request directly and keep the answer concise (under {maxWords} words).
2. If relevant, state which option is correct and briefly explain why.
3. Use short bullet points only when helpful.
4. Return the answer as plain formatted text using **bold** for key terms and simple bullet points. Do not ask follow-up questions.";

                ChatClient client = new ChatClient(model, apiKey);
                ChatCompletion completion = await client.CompleteChatAsync(new UserChatMessage(prompt));
                string answer = string.Join("", completion.Content.Select(c => c.Text)).Trim();

                return Ok(new ExplainQuestionResponse()
                {
                    Succeeded = string.IsNullOrEmpty(answer) ? false : true,
                    Message = string.IsNullOrEmpty(answer) ? "The AI returned an empty answer." : "OK",
                    Answer = answer
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new ExplainQuestionResponse()
                {
                    Succeeded = false,
                    Message = "Failed to get AI answer: " + ex.Message
                });
            }
        }

        private static string GetOption(Dictionary<string, string> options, string key)
        {
            return options.TryGetValue(key, out var value) ? value : null;
        }
    }

    public class DeleteQuestionImageRequest
    {
        public string? Path { get; set; }
        public string? Url { get; set; }
        public string? Key { get; set; }
    }
}
