// export const API_BASE_URL = "http://172.16.98.189:5006/api";
export const API_BASE_URL = "https://crashcourseonlin.net/api";
export const ENDPOINTS = {
  saveApplicants: "/Applicant/api/Applicant/SaveApplicants",
  saveAppUser: "/AppUser/api/AppUser/SaveAppUser",
  loginAppUser: "/Login/api/login/AppUserDetails",
  getActiveCourses: "/Course/api/Course/GetActiveCoursePublic",
  getCountryName: "/Course/api/Course/GetCountryName",
  getApplicantCourses: (appUserId: number) =>
    `/Applicant/api/Applicant/GetApplicantCourses/${appUserId}`,
  getAllExercises: "/Course/api/Course/GetAllExercise",
  getAllExercisesForCourse: (courseId: number) =>
    `/Course/api/Course/GetAllExercise/${courseId}`,
  getCourseMaterials: (courseId: number) =>
    `/Course/api/Course/GetCourseMaterial/${courseId}`,
  getCourseMaterialPlayUrl: (materialId: number) =>
    `/Course/api/Course/GetCourseMaterialPdfUrl/${materialId}`,
  getLatestAppVersion: "/Course/api/Course/GetLatestAppVersion",
  getUserDetailById: (appUserId: number) =>
    `/AppUser/api/AppUser/GetDetailOfUserById/${appUserId}`,
  changePlan: "/AppUser/api/AppUser/ChangePlan",
  requestProUpgrade: "/AppUser/api/AppUser/RequestProUpgrade",
  stripePlan: "/Stripe/Plan",
  stripeCreatePaymentIntent: "/Stripe/CreatePaymentIntent",
  stripeConfirm: "/Stripe/Confirm",
  myProRequest: (appUserId: number) =>
    `/ProUpgradeRequest/api/ProUpgradeRequest/MyRequest/${appUserId}`,
  takeExercise: (start: number, end: number, courseId: number) =>
    `/Questions/api/Questions/TakeExercise/${start},${end},${courseId}`,
  getExerciseQuestionCount: (courseId: number) =>
    `/Questions/api/Questions/GetExerciseQuestionCount/${courseId}`,
  explainQuestion: "/Questions/api/Questions/ExplainQuestion",
  saveReadingTime: "/ReadingTime/api/ReadingTime/SaveReadingTime",
  markExerciseComplete: "/UserKpi/api/UserKpi/MarkExerciseComplete",
  getUserKpi: (appUserId: number) =>
    `/UserKpi/api/UserKpi/GetUserKpi/${appUserId}`,
  getAllReadingTime: (appUserId: number) =>
    `/ReadingTime/api/ReadingTime/GetAllReadingTime/${appUserId}`,
  getReadingTime: (appUserId: number, courseId: number, start: number, end: number) =>
    `/ReadingTime/api/ReadingTime/GetReadingTime/${appUserId}/${courseId}/${start},${end}`,
  prepareTest: "/TakeTest/api/TakeTest/PrepareTest",
  generateTest: "/TakeTest/api/TakeTest/GenerateTest",
  getUserTests: (appUserId: number) =>
    `/TakeTest/api/TakeTest/GetUserTests/${appUserId}`,
  conductTestByUser: (testId: number) =>
    `/TakeTest/api/TakeTest/ConductTestByUser/${testId}`,
  userTestUpdate: "/TakeTest/api/TakeTest/UserTestUpdate",
  saveTest: (testId: number) => `/TakeTest/api/TakeTest/SaveTest/${testId}`,
  updateToken: "/AppUser/api/AppUser/UpdateToken",
  analyzeProctorFrame: "/Proctor/api/Proctor/AnalyzeFrame",
  blockAppUser: (appUserId: number) =>
    `/AppUser/api/AppUser/BlockUser/${appUserId}`,
  checkAppUserStatus: (appUserId: number) =>
    `/AppUser/api/AppUser/CheckAppUserStatus/${appUserId}`,
};