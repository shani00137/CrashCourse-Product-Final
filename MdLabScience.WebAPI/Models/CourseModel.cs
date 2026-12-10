using System;

namespace StudentCertificateManagement.Models
{
    public class CourseModel
    {
        public int CourseId { get; set; }
        public string CourseCode { get; set; }
        public string CourseName { get; set; }
        public bool IsActive { get; set; }
        public string CourseUrl { get; internal set; }
        public double SaleRate { get; set; }
        public double Discount { get; set; }
        public bool IsForMobile { get; set; }
        public string? CoursePhotourl { get; set; }
        public string? CourseDescription { get; set; }
        public string? CourseDuration { get; set; }
        public string? CourseLevel { get; set; }
        public string? InstructorName { get; set; }
    }
}
