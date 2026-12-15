import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Search,
  X,
  Paperclip,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  BookOpen,
  CheckCircle,
  Download,
  Upload,
  File,
  Video,
  Mic,
  Image as ImageIcon,
  Smartphone,
  Loader2,
  FileText
} from "lucide-react";
import { Btn, BouncingDots, Card, Input, Modal, Select } from "../../shared/ui";
import { RichTextEditor } from "../../shared/RichTextEditor";
import {
  getAllCourses,
  saveCourse,
  updateCourse,
  changeCourseStatus,
  getCourseMaterials,
  deleteCourseMaterial,
  uploadCourseMaterial,
  downloadCourseMaterial,
  saveCourseMaterialText,
  courseFileUrl
} from "../../../../services/courseService";
const MAX_MATERIAL_UPLOAD_BYTES = 500 * 1024 * 1024;
function CoursesScreen() {
  const pageSize = 10;
  const [rows, setRows] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formSaleRate, setFormSaleRate] = useState("0");
  const [formDiscount, setFormDiscount] = useState("0");
  const [formIsForMobile, setFormIsForMobile] = useState(true);
  const [formDescription, setFormDescription] = useState("");
  const [formDuration, setFormDuration] = useState("");
  const [formLevel, setFormLevel] = useState("");
  const [formInstructor, setFormInstructor] = useState("");
  const [formPrice30, setFormPrice30] = useState("");
  const [formPrice45, setFormPrice45] = useState("");
  const [formPrice60, setFormPrice60] = useState("");
  const [formPrice90, setFormPrice90] = useState("");
  const [formPhoto, setFormPhoto] = useState(null);
  const [formPhotoPreview, setFormPhotoPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [materialCourse, setMaterialCourse] = useState(null);
  const [materials, setMaterials] = useState([]);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [materialsError, setMaterialsError] = useState(null);
  const [materialType, setMaterialType] = useState("PDF");
  const [materialFile, setMaterialFile] = useState(null);
  const [materialTitle, setMaterialTitle] = useState("");
  const [materialContent, setMaterialContent] = useState("");
  const [downloadingIds, setDownloadingIds] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [savingText, setSavingText] = useState(false);
  const [previewMaterial, setPreviewMaterial] = useState(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const showToast = (type, message) => setToast({ type, message });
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
    getAllCourses({ pageNumber: page, pageSize, searchTerm: debouncedSearch }).then((res) => {
      if (cancelled) return;
      setRows(res.data ?? []);
      setTotalRecords(res.totalRecords ?? 0);
    }).catch((err) => {
      if (cancelled) return;
      setError(err instanceof Error ? err.message : "Failed to load courses.");
      setRows([]);
      setTotalRecords(0);
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [page, debouncedSearch]);
  useEffect(() => load(), [load]);
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const goToPage = (p) => setPage(Math.max(1, Math.min(p, totalPages)));
  const coursePhotoUrl = (url) => !url ? null : /^https?:\/\//i.test(url) ? url : courseFileUrl(url);
  const updatePhotoPreview = (next) => setFormPhotoPreview((prev) => {
    if (prev && prev.startsWith("blob:") && prev !== next) URL.revokeObjectURL(prev);
    return next;
  });
  const pickPhotoFile = (file) => {
    setFormPhoto(file ?? null);
    updatePhotoPreview(file ? URL.createObjectURL(file) : null);
  };
  const openAdd = () => {
    setEditing(null);
    setFormCode("");
    setFormName("");
    setFormSaleRate("0");
    setFormDiscount("0");
    setFormIsForMobile(true);
    setFormDescription("");
    setFormDuration("");
    setFormLevel("");
    setFormInstructor("");
    setFormPrice30("");
    setFormPrice45("");
    setFormPrice60("");
    setFormPrice90("");
    setFormPhoto(null);
    updatePhotoPreview(null);
    setFormError(null);
    setFormOpen(true);
  };
  const openEdit = (c) => {
    setEditing(c);
    setFormCode(c.courseCode);
    setFormName(c.courseName);
    setFormSaleRate(String(c.saleRate ?? 0));
    setFormDiscount(String(c.discount ?? 0));
    setFormIsForMobile(c.isForMobile !== false);
    setFormDescription(c.courseDescription ?? "");
    setFormDuration(c.courseDuration ?? "");
    setFormLevel(c.courseLevel ?? "");
    setFormInstructor(c.instructorName ?? "");
    setFormPrice30(String(c.price30Days ?? ""));
    setFormPrice45(String(c.price45Days ?? ""));
    setFormPrice60(String(c.price60Days ?? ""));
    setFormPrice90(String(c.price90Days ?? ""));
    setFormPhoto(null);
    updatePhotoPreview(coursePhotoUrl(c.coursePhotourl));
    setFormError(null);
    setFormOpen(true);
  };
  const handleSaveCourse = async (e) => {
    e.preventDefault();
    const code = formCode.trim();
    const name = formName.trim();
    const saleRate = Number(formSaleRate);
    const discount = Number(formDiscount);
    const price30 = Number(formPrice30);
    const price45 = Number(formPrice45);
    const price60 = Number(formPrice60);
    const price90 = Number(formPrice90);
    if (!code || !name) {
      setFormError("Please enter both Course Code and Course Name.");
      return;
    }
    if (formSaleRate.trim() === "" || Number.isNaN(saleRate) || saleRate < 0) {
      setFormError("Please enter a valid Sale Rate (0 or greater).");
      return;
    }
    if (formDiscount.trim() === "" || Number.isNaN(discount) || discount < 0 || discount > 100) {
      setFormError("Please enter a valid Discount percentage between 0 and 100.");
      return;
    }
    if ([price30, price45, price60, price90].some((v) => Number.isNaN(v) || v <= 0)) {
      setFormError("Please enter valid prices for 30, 45, 60 and 90 days (all required).");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const fd = new FormData();
      fd.append("CourseCode", code);
      fd.append("CourseName", name);
      fd.append("SaleRate", String(saleRate));
      fd.append("Discount", String(discount));
      fd.append("IsForMobile", formIsForMobile ? "true" : "false");
      fd.append("CourseDescription", formDescription);
      fd.append("CourseDuration", formDuration);
      fd.append("CourseLevel", formLevel);
      fd.append("InstructorName", formInstructor);
      fd.append("Price30Days", String(price30));
      fd.append("Price45Days", String(price45));
      fd.append("Price60Days", String(price60));
      fd.append("Price90Days", String(price90));
      if (formPhoto) fd.append("CoursePhoto", formPhoto);
      if (editing) {
        fd.append("CourseId", String(editing.courseId));
        const msg = await updateCourse(fd);
        showToast("success", msg || "Course updated successfully");
      } else {
        const msg = await saveCourse(fd);
        showToast("success", msg || "Course saved successfully");
      }
      setFormOpen(false);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save course.");
    } finally {
      setSaving(false);
    }
  };
  const toggleStatus = async (c) => {
    if (!window.confirm(`Are you sure to change status of "${c.courseName}"?`)) return;
    try {
      const msg = await changeCourseStatus(c.courseId);
      showToast("success", msg || "Status updated successfully");
      load();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to change status.");
    }
  };
  const openAttachments = (c) => {
    setMaterialCourse(c);
    setMaterials([]);
    setMaterialsError(null);
    setMaterialType("PDF");
    setMaterialFile(null);
    setMaterialTitle("");
    setMaterialContent("");
    setUploadProgress(0);
    loadMaterials(c.courseId);
  };
  const loadMaterials = async (courseId) => {
    setMaterialsLoading(true);
    setMaterialsError(null);
    try {
      const list = await getCourseMaterials(courseId);
      setMaterials(list.filter((m) => m.materialType !== "MCQS"));
    } catch (err) {
      setMaterialsError(err instanceof Error ? err.message : "Failed to load attachments.");
    } finally {
      setMaterialsLoading(false);
    }
  };
  const downloadMaterial = async (m) => {
    const id = m.courseMaterialId;
    if (!id || downloadingIds.includes(id)) return;
    setDownloadingIds((prev) => [...prev, id]);
    try {
      await downloadCourseMaterial(id);
    } catch {
      showToast("error", "Could not download the file.");
    } finally {
      setDownloadingIds((prev) => prev.filter((x) => x !== id));
    }
  };
  const handleDeleteMaterial = async (m) => {
    if (!window.confirm("Are you sure to delete this attachment?")) return;
    try {
      const msg = await deleteCourseMaterial(m.courseMaterialId);
      showToast("success", msg || "Deleted successfully");
      loadMaterials(m.courseId);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to delete attachment.");
    }
  };
  const handleUploadMaterial = async (e) => {
    e.preventDefault();
    if (!materialCourse) return;
    if (!materialFile) {
      setMaterialsError("Please choose a file to upload.");
      return;
    }
    if (materialFile.size > MAX_MATERIAL_UPLOAD_BYTES) {
      setMaterialsError("The file is too large. Maximum upload size is 500 MB.");
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    setMaterialsError(null);
    try {
      const fd = new FormData();
      fd.append("CourseId", String(materialCourse.courseId));
      fd.append("MaterialType", materialType);
      fd.append("Title", materialTitle);
      fd.append("ContentHtml", materialContent);
      fd.append("CourseUrl", materialFile);
      const msg = await uploadCourseMaterial(fd, setUploadProgress);
      showToast("success", msg || "Uploaded successfully");
      setMaterialFile(null);
      setMaterialTitle("");
      setMaterialContent("");
      await loadMaterials(materialCourse.courseId);
    } catch (err) {
      setMaterialsError(err instanceof Error ? err.message : "Failed to upload file.");
    } finally {
      setUploading(false);
    }
  };
  const handleSaveTextMaterial = async (e) => {
    e.preventDefault();
    if (!materialCourse) return;
    if (!materialContent.trim()) {
      setMaterialsError("Please enter text for the course material.");
      return;
    }
    setSavingText(true);
    setMaterialsError(null);
    try {
      const msg = await saveCourseMaterialText({
        courseId: materialCourse.courseId,
        materialType: "Text",
        title: materialTitle.trim() || "Text Material",
        contentHtml: materialContent,
        courseUrl: "",
        sortOrder: materials.length + 1
      });
      showToast("success", msg || "Text material saved successfully");
      setMaterialTitle("");
      setMaterialContent("");
      await loadMaterials(materialCourse.courseId);
    } catch (err) {
      setMaterialsError(err instanceof Error ? err.message : "Failed to save text material.");
    } finally {
      setSavingText(false);
    }
  };
  const typeBadge = (t) => t === "PDF" ? "bg-red-50 text-red-600" : t === "Video" ? "bg-blue-50 text-blue-600" : t === "Text" ? "bg-emerald-50 text-emerald-600" : "bg-purple-50 text-purple-600";
  const materialTypeIcon = (t) => t === "PDF" ? <File size={12} /> : t === "Video" ? <Video size={12} /> : t === "Text" ? <FileText size={12} /> : <Mic size={12} />;
  const searching = search.trim() !== debouncedSearch;
  return <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-[#1A202C]">Courses</h1>
        <Btn variant="primary" icon={<Plus size={14} />} onClick={openAdd}>Add Course</Btn>
      </div>

      {
    /* Search */
  }
      <Card className="p-4">
        <div className="relative max-w-md">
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
    placeholder="Search course name…"
    className="h-9 w-full pl-9 pr-8 rounded-lg border border-[rgba(0,0,0,0.12)] bg-white text-sm focus:outline-none focus:border-[#C41E3A] focus:ring-1 focus:ring-[#C41E3A] transition"
  />
          {searching && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-medium text-[#718096] pointer-events-none">Searching…</span>}
          {search && !searching && <button
    onClick={() => setSearch("")}
    title="Clear search"
    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 transition"
  >
              <X size={13} />
            </button>}
        </div>
      </Card>

      {
    /* Table */
  }
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[rgba(0,0,0,0.06)] bg-[#F7FAFC]">
                {["ID", "Photo", "Course Code", "Course Name", "Level", "Duration", "Instructor", "Sale Rate", "Discount", "Mobile", "Attachment", "Status", "Actions"].map((h) => <th key={h} className="text-left px-4 py-3 text-[11px] font-semibold text-[#718096] uppercase tracking-wide whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => <tr key={c.courseId} className="border-b border-[rgba(0,0,0,0.04)] hover:bg-[#F7FAFC] transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-[#718096] font-medium whitespace-nowrap" title="Course ID">{c.courseId}</td>
                  <td className="px-4 py-3">
                    {c.coursePhotourl ? <img
    src={coursePhotoUrl(c.coursePhotourl)}
    alt={c.courseName ?? "Course"}
    className="w-10 h-10 rounded-lg object-cover border border-[rgba(0,0,0,0.08)] bg-white"
  /> : <span title="No photo" className="inline-flex w-10 h-10 rounded-lg bg-[#F7FAFC] border border-dashed border-[rgba(0,0,0,0.12)] items-center justify-center text-gray-300">
                        <ImageIcon size={14} />
                      </span>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#C41E3A] font-medium whitespace-nowrap">{c.courseCode}</td>
                  <td className="px-4 py-3 font-medium text-[#1A202C]">{c.courseName}</td>
                  <td className="px-4 py-3 text-xs text-[#1A202C] whitespace-nowrap">{c.courseLevel ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-[#1A202C] whitespace-nowrap">{c.courseDuration ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-[#1A202C] whitespace-nowrap">{c.instructorName ?? "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#1A202C] whitespace-nowrap">{Number(c.saleRate ?? 0).toFixed(2)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {Number(c.discount ?? 0) > 0 ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-[#C41E3A] border border-rose-200">{Number(c.discount).toFixed(0)}%</span> : <span className="text-xs text-gray-400">&mdash;</span>}
                  </td>
                  <td className="px-4 py-3">
                    {c.isForMobile ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <Smartphone size={11} /> Mobile
                      </span> : <span className="text-xs text-gray-400">&mdash;</span>}
                  </td>
                  <td className="px-4 py-3">
                    <button
    onClick={() => openAttachments(c)}
    title="View attachments"
    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#C41E3A] bg-[#FFF0F2] hover:bg-[#F5DCE2] transition"
  >
                      <Paperclip size={12} /> Attachment
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button
    role="switch"
    aria-checked={c.isActive}
    onClick={() => toggleStatus(c)}
    title={c.isActive ? "Active \u2014 click to deactivate" : "Inactive \u2014 click to activate"}
    className={`w-11 h-6 rounded-full transition-colors duration-200 relative ${c.isActive ? "bg-[#C41E3A]" : "bg-gray-300"}`}
  >
                      <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200 ${c.isActive ? "translate-x-5" : "translate-x-0"}`} />
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button title="Edit course" onClick={() => openEdit(c)} className="p-1.5 rounded-lg text-[#718096] hover:text-blue-600 hover:bg-blue-50 transition"><Edit2 size={14} /></button>
                      <button title="Delete is not available" disabled className="p-1.5 rounded-lg text-[#718096] opacity-40 cursor-not-allowed"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>)}
            </tbody>
          </table>
          {loading && <BouncingDots label={rows.length ? "Refreshing results\u2026" : "Loading courses\u2026"} />}
          {!loading && error && <div className="py-10 text-center">
              <AlertCircle size={28} className="mx-auto text-red-400 mb-2" />
              <p className="text-sm text-red-600 font-medium">{error}</p>
              <p className="text-xs text-gray-400 mt-1">Make sure you are logged in and the API is running.</p>
            </div>}
          {!loading && !error && totalRecords === 0 && <div className="py-16 text-center">
              <BookOpen size={36} className="mx-auto text-gray-300 mb-3" />
              <p className="text-[#718096] font-medium">No courses found</p>
              <p className="text-xs text-gray-400 mt-1">{search.trim() ? "Try clearing your search" : "Add a course to get started"}</p>
            </div>}
        </div>
        {
    /* Pagination */
  }
        <div className="flex items-center justify-between px-4 py-3 border-t border-[rgba(0,0,0,0.06)]">
          <span className="text-xs text-[#718096]">
            {loading ? "Loading\u2026" : totalRecords === 0 ? "No results" : `Showing ${start + 1}\u2013${Math.min(start + pageSize, totalRecords)} of ${totalRecords} course${totalRecords === 1 ? "" : "s"}`}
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

      {
    /* Add / Edit modal */
  }
      {formOpen && <Modal title={editing ? "Edit Course" : "Add New Course"} onClose={() => setFormOpen(false)}>
          <form onSubmit={handleSaveCourse} className="flex flex-col gap-4">
            <Input label="Course Code" placeholder="e.g. MDS-101" value={formCode} onChange={(e) => setFormCode(e.target.value)} required />
            <Input label="Course Name" placeholder="Full course name" value={formName} onChange={(e) => setFormName(e.target.value)} required />
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Course Description</label>
              <div className="rounded-lg border border-[rgba(0,0,0,0.12)] bg-white">
                <RichTextEditor
                  value={formDescription}
                  onChange={setFormDescription}
                  placeholder="Describe this course... (supports rich text, images and lists)"
                  minHeight="min-h-[90px]"
                  maxHeight="max-h-[180px]"
                  showSymbols={false}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <Input label="Level" placeholder="e.g. Beginner" value={formLevel} onChange={(e) => setFormLevel(e.target.value)} />
              <Input label="Duration" placeholder="e.g. 12 weeks" value={formDuration} onChange={(e) => setFormDuration(e.target.value)} />
              <Input label="Instructor" placeholder="Instructor name" value={formInstructor} onChange={(e) => setFormInstructor(e.target.value)} />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Sale Rate</label>
                <input
    type="number"
    min="0"
    step="0.01"
    placeholder="0.00"
    value={formSaleRate}
    onChange={(e) => setFormSaleRate(e.target.value)}
    className="h-10 px-3 rounded-lg border border-[rgba(0,0,0,0.12)] bg-white text-sm text-[#1A202C] placeholder-[#A0AEC0] focus:outline-none focus:border-[#C41E3A] focus:ring-1 focus:ring-[#C41E3A] transition"
  />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Discount (%)</label>
                <input
    type="number"
    min="0"
    max="100"
    step="1"
    placeholder="0"
    value={formDiscount}
    onChange={(e) => setFormDiscount(e.target.value)}
    className="h-10 px-3 rounded-lg border border-[rgba(0,0,0,0.12)] bg-white text-sm text-[#1A202C] placeholder-[#A0AEC0] focus:outline-none focus:border-[#C41E3A] focus:ring-1 focus:ring-[#C41E3A] transition"
  />
                <span className="text-[11px] text-[#718096]">Leave 0 for no discount.</span>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Course Photo</label>
                <input
    type="file"
    accept="image/*"
    onChange={(e) => pickPhotoFile(e.target.files?.[0] ?? null)}
    className="h-10 px-2 rounded-lg border border-[rgba(0,0,0,0.12)] bg-white text-sm text-[#1A202C] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#FFF0F2] file:text-[#C41E3A] file:text-xs file:font-medium"
  />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Duration Prices (Required)</label>
                <span className="text-[11px] text-[#718096]">Shown to users during registration</span>
              </div>
              <div className="grid grid-cols-4 gap-3">
                {[{label:'30 Days', val:formPrice30, set:setFormPrice30},{label:'45 Days', val:formPrice45, set:setFormPrice45},{label:'60 Days', val:formPrice60, set:setFormPrice60},{label:'90 Days', val:formPrice90, set:setFormPrice90}].map((d)=> (
                  <div key={d.label} className="flex flex-col gap-1">
                    <label className="text-[11px] font-semibold text-[#718096]">{d.label}</label>
                    <input type="number" min="1" step="0.01" placeholder="Price" value={d.val} onChange={(e)=>d.set(e.target.value)} className="h-10 px-3 rounded-lg border border-[rgba(0,0,0,0.12)] bg-white text-sm text-[#1A202C] placeholder-[#A0AEC0] focus:outline-none focus:border-[#C41E3A] focus:ring-1 focus:ring-[#C41E3A] transition" />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
    type="checkbox"
    checked={formIsForMobile}
    onChange={(e) => setFormIsForMobile(e.target.checked)}
    className="w-4 h-4 rounded border-gray-300 accent-[#C41E3A]"
  />
                <span className="text-sm text-[#1A202C]">Show this course in the mobile app</span>
              </label>
              {formPhotoPreview && <img
    src={formPhotoPreview}
    alt="Course preview"
    className="w-16 h-16 rounded-lg object-cover border border-[rgba(0,0,0,0.08)] bg-white"
  />}
            </div>
            {formError && <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                <AlertCircle size={14} /> {formError}
              </div>}
            <div className="flex gap-2 justify-end mt-2">
              <Btn variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Btn>
              <Btn type="submit" variant="primary" disabled={saving} className={saving ? "cursor-wait" : ""}>
                {saving && <Loader2 size={14} className="animate-spin" />}
                {editing ? "Save Changes" : "Create Course"}
              </Btn>
            </div>
          </form>
        </Modal>}

      {
    /* Attachment modal */
  }
      {materialCourse && <Modal title={`Attachments \u2014 ${materialCourse.courseName}`} onClose={() => setMaterialCourse(null)} className="max-w-2xl">
          <div className="flex flex-col gap-4">
            <div className="overflow-x-auto rounded-lg border border-[rgba(0,0,0,0.06)]">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[rgba(0,0,0,0.06)] bg-[#F7FAFC]">
                    {["File Name", "Type", "Actions"].map((h) => <th key={h} className="text-left px-4 py-2.5 text-[11px] font-semibold text-[#718096] uppercase tracking-wide">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {materials.map((m) => <tr key={m.courseMaterialId} className="border-b border-[rgba(0,0,0,0.04)] hover:bg-[#F7FAFC] transition-colors">
                      <td className="px-4 py-2.5 text-[#1A202C]">{m.fileName ?? "\u2014"}</td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${typeBadge(m.materialType)}`}>
                          {materialTypeIcon(m.materialType)} {m.materialType}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1">
                          {m.contentHtml ? <button
                            title="View text material"
                            onClick={() => setPreviewMaterial(m)}
                            className="p-1.5 rounded-lg text-[#718096] hover:text-emerald-600 hover:bg-emerald-50 transition"
                          >
                            <BookOpen size={14} />
                          </button> : <button
                            title={downloadingIds.includes(m.courseMaterialId) ? "Downloading…" : "Download"}
                            onClick={() => downloadMaterial(m)}
                            disabled={downloadingIds.includes(m.courseMaterialId)}
                            className="p-1.5 rounded-lg text-[#718096] hover:text-[#C41E3A] hover:bg-red-50 transition disabled:opacity-60 disabled:cursor-wait"
                          >
                            {downloadingIds.includes(m.courseMaterialId)
                              ? <Loader2 size={14} className="animate-spin" />
                              : <Download size={14} />}
                          </button>}
                          <button title="Delete attachment" onClick={() => handleDeleteMaterial(m)} className="p-1.5 rounded-lg text-[#718096] hover:text-red-600 hover:bg-red-50 transition"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>)}
                </tbody>
              </table>
              {materialsLoading && <BouncingDots label="Loading attachments…" />}
              {!materialsLoading && materialsError && <div className="py-6 text-center">
                  <AlertCircle size={22} className="mx-auto text-red-400 mb-2" />
                  <p className="text-sm text-red-600 font-medium">{materialsError}</p>
                </div>}
              {!materialsLoading && !materialsError && materials.length === 0 && <div className="py-10 text-center">
                  <Paperclip size={28} className="mx-auto text-gray-300 mb-2" />
                  <p className="text-sm text-[#718096]">No attachments yet</p>
                </div>}
            </div>

            {
    /* Add new attachment */
  }
            <form onSubmit={handleUploadMaterial} className="flex flex-col gap-3 border border-[rgba(0,0,0,0.08)] rounded-xl p-4">
              <p className="text-xs font-semibold text-[#1A202C] uppercase tracking-wide">Add New Attachment</p>
              <div className="grid grid-cols-2 gap-3">
                <Select label="Course Material" options={["PDF", "Video", "Audio"]} value={materialType} onChange={setMaterialType} />
                <Input label="Title (optional)" placeholder="e.g. Lecture 1" value={materialTitle} onChange={(e) => setMaterialTitle(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold text-[#1A202C] uppercase tracking-wide">Course File</label>
                <input
    type="file"
    accept=".pdf,video/*,audio/*"
    onChange={(e) => setMaterialFile(e.target.files?.[0] ?? null)}
    className="h-10 px-2 rounded-lg border border-[rgba(0,0,0,0.12)] bg-white text-sm text-[#1A202C] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#FFF0F2] file:text-[#C41E3A] file:text-xs file:font-medium"
  />
              </div>
              {uploading && <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#718096] flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Uploading…</span>
                    <span className="font-medium text-[#C41E3A]">{uploadProgress}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#EDF2F7] overflow-hidden">
                    <div className="h-full bg-[#C41E3A] transition-all duration-200" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>}
              <div className="flex gap-2 justify-end">
              <Btn variant="ghost" onClick={() => { setMaterialFile(null); setMaterialTitle(""); }}>Reset</Btn>
              <Btn type="submit" variant="primary" disabled={uploading} className={uploading ? "cursor-wait" : ""}>
                {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                Upload
              </Btn>
            </div>
          </form>

          {
    /* Add rich text material */
  }
          <form onSubmit={handleSaveTextMaterial} className="flex flex-col gap-3 border border-[rgba(0,0,0,0.08)] rounded-xl p-4">
            <p className="text-xs font-semibold text-[#1A202C] uppercase tracking-wide">Add Text Material</p>
            <Input label="Title (optional)" placeholder="e.g. Chapter notes" value={materialTitle} onChange={(e) => setMaterialTitle(e.target.value)} />
            <div className="rounded-lg border border-[rgba(0,0,0,0.12)] bg-white">
              <RichTextEditor
                value={materialContent}
                onChange={setMaterialContent}
                placeholder="Write course material here... (supports bold, lists, images and symbols)"
                minHeight="min-h-[100px]"
                maxHeight="max-h-[220px]"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Btn variant="ghost" onClick={() => { setMaterialTitle(""); setMaterialContent(""); }}>Reset</Btn>
              <Btn type="submit" variant="primary" disabled={savingText} className={savingText ? "cursor-wait" : ""}>
                {savingText && <Loader2 size={14} className="animate-spin" />}
                Save Text Material
              </Btn>
            </div>
          </form>
          </div>
        </Modal>}

      {previewMaterial && <Modal title={previewMaterial.title || previewMaterial.fileName || "Text Material"} onClose={() => setPreviewMaterial(null)} className="max-w-3xl">
          <div className="text-sm text-[#1A202C] leading-relaxed [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5" dangerouslySetInnerHTML={{ __html: previewMaterial.contentHtml ?? "" }} />
        </Modal>}

      {
    /* Toast */
  }
      {toast && <div className={`fixed top-5 right-5 z-[60] flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white ${toast.type === "success" ? "bg-emerald-500" : "bg-red-500"}`}>
          {toast.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
          {toast.message}
          <button onClick={() => setToast(null)} className="ml-2 opacity-70 hover:opacity-100"><X size={14} /></button>
        </div>}
    </div>;
}
export {
  CoursesScreen
};
