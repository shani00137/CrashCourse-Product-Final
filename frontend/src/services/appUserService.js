import { apiFetch } from "./apiClient";
async function getAppUsers(filter) {
  return apiFetch("/api/AppUser/api/AppUser/GetAllUsers", {
    method: "POST",
    body: JSON.stringify(filter)
  });
}
async function saveAppUser(payload) {
  return apiFetch("/api/AppUser/api/AppUser/SaveAppUser", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}
async function deleteAppUser(appUserId) {
  return apiFetch(`/api/AppUser/api/AppUser/DeleteUser/${appUserId}`);
}
async function resetAppUserPassword(payload) {
  return apiFetch("/api/AppUser/api/AppUser/ChangePassword", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}
async function resetAppUserDeviceId(appUserId) {
  return apiFetch(`/api/AppUser/api/AppUser/ResetDeviceId/${appUserId}`);
}
async function getAppUserDetail(appUserId) {
  return apiFetch(`/api/AppUser/api/AppUser/GetDetailOfUserById/${appUserId}`);
}
async function changeAppUserPlan(payload) {
  return apiFetch("/api/AppUser/api/AppUser/ChangePlan", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}
async function blockAppUser(appUserId) {
  return apiFetch(`/api/AppUser/api/AppUser/BlockUser/${appUserId}`);
}
async function unblockAppUser(appUserId) {
  return apiFetch(`/api/AppUser/api/AppUser/UnblockUser/${appUserId}`);
}
async function getAllUserScreenShots(filter) {
  return apiFetch("/api/AppUser/api/AppUser/GetAllUserScreenShots", {
    method: "POST",
    body: JSON.stringify(filter)
  });
}
async function changeAIAllowed(payload) {
  return apiFetch(`/api/AppUser/api/AppUser/ChangeAIAllowed?appUserId=${encodeURIComponent(payload.appUserId)}&isAIAllowed=${payload.isAIAllowed}`, {
    method: "POST"
  });
}
/** Calculated KPI (reading time, exercises, tests, results) for one mobile user. */
async function getUserKpi(appUserId) {
  return apiFetch(`/api/UserKpi/api/UserKpi/GetUserKpi/${appUserId}`);
}
async function getAppUserCourses(appUserId) {
  return apiFetch(`/api/AppUser/api/AppUser/GetUserCourses/${appUserId}`);
}
async function addAppUserCourse(appUserId, courseId) {
  return apiFetch(
    `/api/AppUser/api/AppUser/AddUserCourse?appUserId=${encodeURIComponent(appUserId)}&courseId=${encodeURIComponent(courseId)}`,
    { method: "POST" }
  );
}
async function deleteAppUserCourse(appUserId, courseId) {
  return apiFetch(`/api/AppUser/api/AppUser/DeleteUserCourse/${appUserId}/${courseId}`, {
    method: "DELETE"
  });
}

export {
  getAppUsers,
  saveAppUser,
  deleteAppUser,
  resetAppUserPassword,
  resetAppUserDeviceId,
  getAppUserDetail,
  changeAppUserPlan,
  blockAppUser,
  unblockAppUser,
  getAllUserScreenShots,
  changeAIAllowed,
  getUserKpi,
  getAppUserCourses,
  addAppUserCourse,
  deleteAppUserCourse
};
