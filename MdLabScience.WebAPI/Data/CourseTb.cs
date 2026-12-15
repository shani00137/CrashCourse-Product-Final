namespace MdLabScience.DbContext
{
    using System;
    public partial class CourseTb
    {
        public int CourseId { get; set; }
        public string? CourseCode { get; set; }
        public string? CourseName { get; set; }
        public bool IsActive { get; set; }
        public string? CourseUrl { get; set; }
        // Sale price offered to the applicant (0 means no separate sale rate).
        public double SaleRate { get; set; }
        // Optional discount percentage (0-100) applied on top of SaleRate.
        public double Discount { get; set; }
        // When true the course is published to the mobile app course list.
        public bool IsForMobile { get; set; }
        // Relative path (Uploads/...) of the course picture shown to applicants.
        public string? CoursePhotourl { get; set; }
        public string? CourseDescription { get; set; }
        public string? CourseDuration { get; set; }
        public string? CourseLevel { get; set; }
        public string? InstructorName { get; set; }
        public double Price30Days { get; set; }
        public double Price45Days { get; set; }
        public double Price60Days { get; set; }
        public double Price90Days { get; set; }
    }
}
