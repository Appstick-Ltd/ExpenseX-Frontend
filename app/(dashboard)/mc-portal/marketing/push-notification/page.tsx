'use client';
import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  sendPushNotification,
  getPushNotificationHistory,
  deletePushNotificationRecord,
  deleteAllPushNotificationRecords,
  getUsers,
  fetchSettings,
  getPushNotificationCountries,
  postSingleImage,
  extractListFromResponse,
} from "../../../../helpers/backend";
import {
  Send,
  Users,
  Globe,
  User,
  Search,
  Trash2,
  Copy,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  BellRing,
  Smartphone,
  Sparkles,
  CheckCircle2,
  Upload,
  X,
} from "lucide-react";
import { ShimmerTableRows } from "../../../../components/common/Shimmer";
import { showSuccessAlert, showErrorToast, showConfirmDialog } from "../../../../helpers/notification";

const WORLD_COUNTRIES = [
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Argentina", "Armenia", "Australia",
  "Austria", "Azerbaijan", "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium",
  "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei",
  "Bulgaria", "Cambodia", "Cameroon", "Canada", "Chile", "China", "Colombia", "Costa Rica",
  "Croatia", "Cyprus", "Czech Republic", "Denmark", "Dominican Republic", "Ecuador", "Egypt",
  "Estonia", "Ethiopia", "Finland", "France", "Georgia", "Germany", "Ghana", "Greece", "Guatemala",
  "Hong Kong", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel",
  "Italy", "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kuwait", "Latvia", "Lebanon",
  "Lithuania", "Luxembourg", "Malaysia", "Maldives", "Malta", "Mexico", "Monaco", "Morocco",
  "Nepal", "Netherlands", "New Zealand", "Nigeria", "Norway", "Oman", "Pakistan", "Panama",
  "Peru", "Philippines", "Poland", "Portugal", "Qatar", "Romania", "Russia", "Saudi Arabia",
  "Senegal", "Serbia", "Singapore", "Slovakia", "Slovenia", "South Africa", "South Korea",
  "Spain", "Sri Lanka", "Sweden", "Switzerland", "Taiwan", "Thailand", "Tunisia", "Turkey",
  "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay",
  "Uzbekistan", "Vietnam", "Yemen", "Zambia", "Zimbabwe"
];

type FormFieldKey = "country" | "user" | "title" | "message";

function assertApiSuccess(res: any, fallbackMessage: string) {
  if (!res || res.success === false || (typeof res.statusCode === "number" && res.statusCode >= 400)) {
    const msg =
      res?.errorMessage ||
      res?.errorDetails?.issues?.[0]?.message ||
      res?.message ||
      fallbackMessage;
    throw new Error(msg);
  }
  return res;
}

function normalizeCountryList(res: any): Array<{ name: string; userCount?: number; tokenCount?: number }> {
  const candidates = Array.isArray(res)
    ? res
    : Array.isArray(res?.data)
    ? res.data
    : Array.isArray(res?.data?.countries)
    ? res.data.countries
    : Array.isArray(res?.data?.items)
    ? res.data.items
    : [];

  const seen = new Set<string>();
  const out: Array<{ name: string; userCount?: number; tokenCount?: number }> = [];
  candidates.forEach((item: any) => {
    const name = (typeof item === "string" ? item : item?.country || item?.name || "").trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      name,
      userCount: typeof item?.userCount === "number" ? item.userCount : undefined,
      tokenCount: typeof item?.tokenCount === "number" ? item.tokenCount : undefined,
    });
  });
  return out;
}

export default function PushNotificationPage() {
  // Campaign History State
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);

  // Composer Form State
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [image, setImage] = useState("");
  const [bannerPreviewError, setBannerPreviewError] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const messageInputRef = useRef<HTMLTextAreaElement | null>(null);
  const countrySelectRef = useRef<HTMLSelectElement | null>(null);
  const userSearchInputRef = useRef<HTMLInputElement | null>(null);
  const userDropdownRef = useRef<HTMLDivElement | null>(null);
  const [targetType, setTargetType] = useState<"all" | "single" | "country">("all");
  const [country, setCountry] = useState("");
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FormFieldKey, string>>>({});

  // Auto-loaded Branding & Data
  const [siteLogo, setSiteLogo] = useState("");
  const [registeredCountries, setRegisteredCountries] = useState<
    Array<{ name: string; userCount?: number; tokenCount?: number }>
  >([]);

  // User Search State for Single User Target
  const [userQuery, setUserQuery] = useState("");
  const [userSearchResults, setUserSearchResults] = useState<any[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [hasSearchedUsers, setHasSearchedUsers] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  // Preview Mode
  const [previewPlatform, setPreviewPlatform] = useState<"ios" | "android">("ios");

  // Debounce log search & reset to page 1 on filter change
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setBannerPreviewError(false);
  }, [image]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setShowUserDropdown(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowUserDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Fetch History
  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPushNotificationHistory({
        page,
        limit,
        search: debouncedSearch || undefined,
        targetType: typeFilter || undefined,
      });

      assertApiSuccess(res, "Failed to load push notification logs.");
      const parsed = extractListFromResponse(res);
      setCampaigns(parsed.items);
      setTotal(parsed.total);
    } catch (err: any) {
      console.error("Failed to fetch push notification history:", err);
      setCampaigns([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, typeFilter]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // Load siteLogo and registered user countries
  useEffect(() => {
    fetchSettings()
      .then((res: any) => {
        const d = res?.data || res;
        if (d?.siteLogo) setSiteLogo(d.siteLogo);
      })
      .catch((err: any) => console.error("Failed to load settings logo", err));

    getPushNotificationCountries()
      .then((res: any) => {
        if (res?.success === false) return;
        setRegisteredCountries(normalizeCountryList(res));
      })
      .catch((err: any) => console.error("Failed to load registered countries", err));
  }, []);

  // Search users for single target
  useEffect(() => {
    if (targetType !== "single" || selectedUser || !userQuery.trim()) {
      setUserSearchResults([]);
      setIsSearchingUsers(false);
      setHasSearchedUsers(false);
      return;
    }

    let cancelled = false;
    setIsSearchingUsers(true);
    const timer = setTimeout(async () => {
      try {
        const res = await getUsers({ search: userQuery.trim(), limit: 8 });
        if (cancelled) return;
        assertApiSuccess(res, "Failed to search users.");
        const list = extractListFromResponse(res);
        setUserSearchResults(list.items);
        setHasSearchedUsers(true);
        setShowUserDropdown(true);
      } catch (err) {
        if (!cancelled) {
          console.error("Error searching users:", err);
          setUserSearchResults([]);
          setHasSearchedUsers(true);
        }
      } finally {
        if (!cancelled) setIsSearchingUsers(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userQuery, targetType, selectedUser]);

  // Compress large banner images (> 500KB) so Android/iOS FCM always renders them reliably (< 1MB limit)
  const compressBannerImageIfNeeded = async (file: File): Promise<File> => {
    if (file.size <= 500 * 1024 || file.type === "image/gif") return file;
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Failed to read image"));
        reader.readAsDataURL(file);
      });
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Failed to decode image"));
        el.src = dataUrl;
      });
      const maxWidth = 1200;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const targetWidth = Math.max(1, Math.round(img.width * scale));
      const targetHeight = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      let blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85)
      );
      if (blob && blob.size > 900 * 1024) {
        blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.7)
        );
      }
      if (!blob || blob.size >= file.size) return file;
      const baseName = file.name.replace(/\.[^.]+$/, "") || "banner";
      return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
    } catch {
      return file;
    }
  };

  // Handle Banner Image Upload
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showErrorToast("Image size must be less than 5MB.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsUploadingImage(true);
    try {
      const uploadFile = await compressBannerImageIfNeeded(file);
      const res = await postSingleImage({ image: uploadFile });
      assertApiSuccess(res, "Failed to upload banner image.");
      const uploadedUrl =
        res?.image || res?.data?.image || res?.url || res?.data?.url || res?.data?.fileUrl || "";
      if (!uploadedUrl || uploadedUrl.startsWith("blob:")) {
        throw new Error("Server did not return a hosted image URL.");
      }
      setImage(uploadedUrl);
    } catch (err: any) {
      showErrorToast(err?.message || "Failed to upload banner image. Please try again.");
    } finally {
      setIsUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = () => {
    setImage("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Handle Send Campaign
  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedUserQuery = userQuery.trim();
    const isDirectEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedUserQuery);

    const nextErrors: Partial<Record<FormFieldKey, string>> = {};
    if (targetType === "country" && !country.trim()) {
      nextErrors.country = "Please select a target country.";
    }
    if (targetType === "single" && !selectedUser?._id && !isDirectEmail) {
      nextErrors.user = "Please select a target user or enter a valid email.";
    }
    if (!title.trim()) {
      nextErrors.title = "Please provide a notification title.";
    }
    if (!message.trim()) {
      nextErrors.message = "Please provide a message body.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const firstKey = (["country", "user", "title", "message"] as FormFieldKey[]).find(
        (key) => nextErrors[key]
      );
      if (firstKey === "country") countrySelectRef.current?.focus();
      else if (firstKey === "user") userSearchInputRef.current?.focus();
      else if (firstKey === "title") titleInputRef.current?.focus();
      else if (firstKey === "message") messageInputRef.current?.focus();
      if (firstKey) showErrorToast(nextErrors[firstKey]!);
      return;
    }

    setFieldErrors({});
    setIsSending(true);
    try {
      const safeImage = image.trim();
      const payload: any = {
        title: title.trim(),
        message: message.trim(),
        targetType,
        image: safeImage && !safeImage.startsWith("blob:") ? safeImage : undefined,
      };

      if (targetType === "single") {
        if (selectedUser?._id) payload.userId = selectedUser._id;
        if (selectedUser?.email) payload.email = selectedUser.email;
        else if (isDirectEmail) payload.email = trimmedUserQuery.toLowerCase();
      }
      if (targetType === "country" && country.trim()) payload.country = country.trim();

      const res = await sendPushNotification(payload);
      assertApiSuccess(res, "Failed to dispatch push notification.");

      showSuccessAlert(
        "Push notification queued! Delivery is proceeding immediately in the background.",
        "Notification Dispatched"
      );

      // Reset form
      setTitle("");
      setMessage("");
      setImage("");
      setSelectedUser(null);
      setUserQuery("");
      setCountry("");
      setPage(1);

      // Refresh history list
      setTimeout(() => {
        fetchHistory();
      }, 600);
    } catch (err: any) {
      showErrorToast(err?.message || "Failed to dispatch push notification.");
    } finally {
      setIsSending(false);
    }
  };

  // Handle Duplicate Campaign into Composer
  const handleDuplicateCampaign = (c: any) => {
    setTitle(c.title || "");
    setMessage(c.message || "");
    setImage(c.image || "");
    setBannerPreviewError(false);
    setFieldErrors({});

    const nextTarget: "all" | "single" | "country" =
      c.targetType === "single" || c.targetType === "country" ? c.targetType : "all";
    setTargetType(nextTarget);

    if (nextTarget === "country") {
      setCountry(c.country || "");
      setSelectedUser(null);
      setUserQuery("");
    } else if (nextTarget === "single") {
      setCountry("");
      if (c.targetUser?._id || c.user) {
        setSelectedUser({
          _id: c.targetUser?._id || c.user,
          name: c.targetUser?.name || "User",
          email: c.targetUser?.email,
          phone: c.targetUser?.phone,
          country: c.targetUser?.country,
        });
      } else {
        setSelectedUser(null);
      }
      setUserQuery("");
    } else {
      setCountry("");
      setSelectedUser(null);
      setUserQuery("");
    }

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    setTimeout(() => {
      titleInputRef.current?.focus();
    }, 250);
  };

  // Handle Delete All Campaigns
  const handleDeleteAllCampaigns = async () => {
    if (total === 0 && campaigns.length === 0) return;

    const confirmed = await showConfirmDialog({
      title: "Delete All Logs?",
      text: "Are you sure you want to permanently delete all push notification logs?",
      confirmButtonText: "Yes, delete all",
    });

    if (!confirmed) return;

    try {
      const res = await deleteAllPushNotificationRecords();
      assertApiSuccess(res, "Failed to delete all records.");
      showSuccessAlert("All push notification logs deleted successfully.");
      setPage(1);
      fetchHistory();
    } catch (err: any) {
      showErrorToast(err?.message || "Failed to delete all records.");
    }
  };

  // Handle Delete Campaign
  const handleDeleteCampaign = async (c: any) => {
    const confirmed = await showConfirmDialog({
      title: "Delete Campaign Record?",
      text: `Are you sure you want to delete the record for "${c.title}"?`,
      confirmButtonText: "Yes, delete",
    });

    if (!confirmed) return;

    try {
      const res = await deletePushNotificationRecord(c._id);
      assertApiSuccess(res, "Failed to delete record.");
      showSuccessAlert("Record deleted successfully.");
      fetchHistory();
    } catch (err: any) {
      showErrorToast(err?.message || "Failed to delete record.");
    }
  };

  const registeredCountryNames = new Set(registeredCountries.map((c) => c.name.toLowerCase()));
  const remainingWorldCountries = WORLD_COUNTRIES.filter(
    (c) => !registeredCountryNames.has(c.toLowerCase())
  );

  const totalPages = Math.ceil(total / limit) || 1;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24, paddingBottom: 60 }}>
      {/* PAGE HEADER */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 32,
                height: 32,
                borderRadius: 8,
                background: "linear-gradient(135deg, rgba(109,61,245,0.15) 0%, rgba(255,90,54,0.15) 100%)",
                color: "var(--mc-brand-purple)",
              }}
            >
              <BellRing size={18} />
            </span>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: "var(--mc-text-main)" }}>
              Marketing & Push Notifications
            </h1>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--mc-text-muted)" }}>
            Broadcast real-time push notifications to all users, specific countries, or single accounts without holding requests.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            onClick={() => fetchHistory()}
            disabled={loading}
            className="mc-btn mc-btn-secondary"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, padding: "8px 14px" }}
          >
            <RefreshCw size={14} className={loading ? "spin-animate" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* COMPOSER + LIVE PREVIEW GRID */}
      <div className="mc-composer-grid">
        {/* COMPOSER CARD */}
        <div className="mc-card" style={{ padding: 24, borderRadius: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18, borderBottom: "1px solid var(--mc-border)", paddingBottom: 14 }}>
            <Sparkles size={18} color="var(--mc-brand-purple)" />
            <h3 id="mc-composer-heading" style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "var(--mc-text-main)" }}>
              Create Push Notification
            </h3>
          </div>

          <form aria-labelledby="mc-composer-heading" noValidate onSubmit={handleSendCampaign} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* TARGET AUDIENCE SELECTOR */}
            <fieldset style={{ border: "none", padding: 0, margin: 0 }}>
              <legend style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--mc-text-main)", marginBottom: 8 }}>
                Target Audience <span style={{ color: "var(--mc-danger)" }} aria-hidden="true">*</span>
              </legend>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                <button
                  type="button"
                  aria-pressed={targetType === "all"}
                  onClick={() => {
                    setTargetType("all");
                    setSelectedUser(null);
                    setFieldErrors((prev) => ({ ...prev, country: undefined, user: undefined }));
                  }}
                  style={{
                    padding: "10px 8px",
                    borderRadius: 8,
                    border: targetType === "all" ? "2px solid var(--mc-brand-purple)" : "1px solid var(--mc-border)",
                    background: targetType === "all" ? "rgba(109,61,245,0.06)" : "#FFFFFF",
                    color: targetType === "all" ? "var(--mc-brand-purple)" : "var(--mc-text-main)",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 4,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  <Users size={16} />
                  <span>All Users</span>
                </button>

                <button
                  type="button"
                  aria-pressed={targetType === "country"}
                  onClick={() => {
                    setTargetType("country");
                    setSelectedUser(null);
                    setFieldErrors((prev) => ({ ...prev, user: undefined }));
                  }}
                  style={{
                    padding: "10px 8px",
                    borderRadius: 8,
                    border: targetType === "country" ? "2px solid var(--mc-brand-purple)" : "1px solid var(--mc-border)",
                    background: targetType === "country" ? "rgba(109,61,245,0.06)" : "#FFFFFF",
                    color: targetType === "country" ? "var(--mc-brand-purple)" : "var(--mc-text-main)",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 4,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  <Globe size={16} />
                  <span>By Country</span>
                </button>

                <button
                  type="button"
                  aria-pressed={targetType === "single"}
                  onClick={() => {
                    setTargetType("single");
                    setFieldErrors((prev) => ({ ...prev, country: undefined }));
                  }}
                  style={{
                    padding: "10px 8px",
                    borderRadius: 8,
                    border: targetType === "single" ? "2px solid var(--mc-brand-purple)" : "1px solid var(--mc-border)",
                    background: targetType === "single" ? "rgba(109,61,245,0.06)" : "#FFFFFF",
                    color: targetType === "single" ? "var(--mc-brand-purple)" : "var(--mc-text-main)",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 4,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  <User size={16} />
                  <span>Single User</span>
                </button>
              </div>
            </fieldset>

            {/* CONDITIONAL: COUNTRY SELECTOR */}
            {targetType === "country" && (
              <div style={{ background: "#F8FAFC", padding: 14, borderRadius: 10, border: "1px solid var(--mc-border)" }}>
                <label htmlFor="push-target-country" style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--mc-text-main)", marginBottom: 6 }}>
                  Select Target Country <span style={{ color: "var(--mc-danger)" }} aria-hidden="true">*</span>
                </label>
                <select
                  ref={countrySelectRef}
                  id="push-target-country"
                  name="country"
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    if (fieldErrors.country) setFieldErrors((prev) => ({ ...prev, country: undefined }));
                  }}
                  aria-invalid={Boolean(fieldErrors.country)}
                  className="mc-input"
                  style={{
                    width: "100%",
                    fontSize: 13,
                    height: 42,
                    background: "#FFFFFF",
                    cursor: "pointer",
                    borderColor: fieldErrors.country
                      ? "var(--mc-danger)"
                      : country
                      ? "var(--mc-brand-purple)"
                      : "var(--mc-border)",
                  }}
                  required
                >
                  <option value="">-- Choose Country --</option>
                  {registeredCountries.length > 0 && (
                    <optgroup label="📍 Countries with Active Users">
                      {registeredCountries.map((c) => (
                        <option key={`reg-${c.name}`} value={c.name}>
                          {c.name}
                          {typeof c.userCount === "number" ? ` (${c.userCount} users)` : ""}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="🌐 All World Countries">
                    {remainingWorldCountries.map((c) => (
                      <option key={`all-${c}`} value={c}>
                        {c}
                      </option>
                    ))}
                  </optgroup>
                </select>
                {fieldErrors.country && (
                  <p role="alert" style={{ margin: "6px 0 0 0", fontSize: 12, color: "var(--mc-danger)", fontWeight: 500 }}>
                    {fieldErrors.country}
                  </p>
                )}
              </div>
            )}

            {/* CONDITIONAL: SINGLE USER SELECTOR */}
            {targetType === "single" && (
              <div
                ref={userDropdownRef}
                style={{ position: "relative", background: "#F8FAFC", padding: 12, borderRadius: 10, border: "1px solid var(--mc-border)" }}
              >
                <label htmlFor="push-target-user" style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--mc-text-main)", marginBottom: 6 }}>
                  Select Target User <span style={{ color: "var(--mc-danger)" }} aria-hidden="true">*</span>
                </label>

                {selectedUser ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "8px 12px",
                      background: "#FFFFFF",
                      borderRadius: 8,
                      border: "1px solid var(--mc-brand-purple)",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--mc-text-main)" }}>
                        {selectedUser.name || "User"}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--mc-text-muted)" }}>
                        {selectedUser.email || selectedUser.phone || selectedUser._id}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Clear selected user"
                      onClick={() => {
                        setSelectedUser(null);
                        setUserQuery("");
                      }}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "var(--mc-text-subtle)", padding: 4 }}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <div>
                    <div style={{ position: "relative" }}>
                      <input
                        ref={userSearchInputRef}
                        id="push-target-user"
                        name="targetUserSearch"
                        type="search"
                        value={userQuery}
                        onChange={(e) => {
                          setUserQuery(e.target.value);
                          if (fieldErrors.user) setFieldErrors((prev) => ({ ...prev, user: undefined }));
                        }}
                        onFocus={() => {
                          if (userSearchResults.length > 0 || hasSearchedUsers) setShowUserDropdown(true);
                        }}
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        aria-invalid={Boolean(fieldErrors.user)}
                        placeholder="Search user by name, email or phone..."
                        className="mc-input"
                        style={{ width: "100%", fontSize: 13, paddingLeft: 32, paddingRight: isSearchingUsers ? 32 : 14 }}
                      />
                      <Search
                        size={14}
                        style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--mc-text-subtle)" }}
                      />
                      {isSearchingUsers && (
                        <RefreshCw
                          size={13}
                          className="spin-animate"
                          style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--mc-brand-purple)" }}
                        />
                      )}
                    </div>

                    {showUserDropdown && (userSearchResults.length > 0 || (hasSearchedUsers && !isSearchingUsers && userQuery.trim())) && (
                      <div
                        style={{
                          position: "absolute",
                          left: 12,
                          right: 12,
                          top: "100%",
                          background: "#FFFFFF",
                          boxShadow: "var(--mc-shadow-lg)",
                          borderRadius: 8,
                          border: "1px solid var(--mc-border)",
                          zIndex: 20,
                          maxHeight: 200,
                          overflowY: "auto",
                          marginTop: 4,
                        }}
                      >
                        {userSearchResults.length === 0 ? (
                          <div style={{ padding: "12px 14px", fontSize: 12, color: "var(--mc-text-muted)", textAlign: "center" }}>
                            No matching users found for &ldquo;{userQuery.trim()}&rdquo;
                          </div>
                        ) : (
                          userSearchResults.map((u) => (
                            <button
                              type="button"
                              key={u._id}
                              onClick={() => {
                                setSelectedUser(u);
                                setShowUserDropdown(false);
                                setFieldErrors((prev) => ({ ...prev, user: undefined }));
                              }}
                              style={{
                                width: "100%",
                                textAlign: "left",
                                background: "#FFFFFF",
                                padding: "8px 12px",
                                border: "none",
                                borderBottom: "1px solid var(--mc-border-light)",
                                cursor: "pointer",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                              }}
                            >
                              <div>
                                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--mc-text-main)" }}>
                                  {u.name || "User"}
                                </div>
                                <div style={{ fontSize: 11, color: "var(--mc-text-muted)" }}>
                                  {u.email || u.phone || u._id}
                                </div>
                              </div>
                              {u.country && (
                                <span style={{ fontSize: 10, color: "var(--mc-text-subtle)", padding: "2px 6px", background: "#F1F5F9", borderRadius: 4 }}>
                                  {u.country}
                                </span>
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                    {fieldErrors.user && (
                      <p role="alert" style={{ margin: "6px 0 0 0", fontSize: 12, color: "var(--mc-danger)", fontWeight: 500 }}>
                        {fieldErrors.user}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* NOTIFICATION TITLE */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <label htmlFor="push-title" style={{ fontSize: 12, fontWeight: 600, color: "var(--mc-text-main)" }}>
                  Notification Title <span style={{ color: "var(--mc-danger)" }} aria-hidden="true">*</span>
                </label>
                <span style={{ fontSize: 11, color: title.length > 60 ? "var(--mc-danger)" : "var(--mc-text-subtle)" }}>
                  {title.length}/65
                </span>
              </div>
              <input
                ref={titleInputRef}
                id="push-title"
                name="title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title && e.target.value.trim()) {
                    setFieldErrors((prev) => ({ ...prev, title: undefined }));
                  }
                }}
                maxLength={65}
                enterKeyHint="next"
                aria-invalid={Boolean(fieldErrors.title)}
                placeholder="e.g. Special Discount for Pro Members 🚀"
                className="mc-input"
                style={{ width: "100%", fontSize: 13 }}
                required
              />
              {fieldErrors.title && (
                <p role="alert" style={{ margin: "6px 0 0 0", fontSize: 12, color: "var(--mc-danger)", fontWeight: 500 }}>
                  {fieldErrors.title}
                </p>
              )}
            </div>

            {/* NOTIFICATION MESSAGE */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <label htmlFor="push-message" style={{ fontSize: 12, fontWeight: 600, color: "var(--mc-text-main)" }}>
                  Notification Body <span style={{ color: "var(--mc-danger)" }} aria-hidden="true">*</span>
                </label>
                <span style={{ fontSize: 11, color: message.length > 210 ? "var(--mc-danger)" : "var(--mc-text-subtle)" }}>
                  {message.length}/240
                </span>
              </div>
              <textarea
                ref={messageInputRef}
                id="push-message"
                name="message"
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (fieldErrors.message && e.target.value.trim()) {
                    setFieldErrors((prev) => ({ ...prev, message: undefined }));
                  }
                }}
                maxLength={240}
                rows={3}
                aria-invalid={Boolean(fieldErrors.message)}
                placeholder="Type your notification message body..."
                className="mc-input mc-textarea-auto"
                style={{ width: "100%", fontSize: 13 }}
                required
              />
              {fieldErrors.message && (
                <p role="alert" style={{ margin: "6px 0 0 0", fontSize: 12, color: "var(--mc-danger)", fontWeight: 500 }}>
                  {fieldErrors.message}
                </p>
              )}
            </div>

            {/* OPTIONAL BANNER IMAGE UPLOAD */}
            <div>
              <label htmlFor="push-banner-upload" style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--mc-text-main)", marginBottom: 6 }}>
                Banner Image <span style={{ fontSize: 11, fontWeight: 400, color: "var(--mc-text-subtle)" }}>(Optional)</span>
              </label>

              <input
                ref={fileInputRef}
                id="push-banner-upload"
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                style={{ display: "none" }}
              />

              {image ? (
                <div
                  style={{
                    position: "relative",
                    borderRadius: 10,
                    border: "1px solid var(--mc-border)",
                    padding: 10,
                    background: "#F8FAFC",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <img
                    src={image}
                    alt="Uploaded Banner"
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 6,
                      objectFit: "cover",
                      background: "#FFFFFF",
                      border: "1px solid var(--mc-border)",
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "var(--mc-text-main)", display: "flex", alignItems: "center", gap: 6 }}>
                      <CheckCircle2 size={14} color="#059669" />
                      <span>Image attached</span>
                    </div>
                    <div style={{ fontSize: 11, color: "var(--mc-text-muted)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      Will be delivered as notification banner
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    title="Remove image"
                    className="mc-btn mc-btn-secondary"
                    style={{
                      padding: "6px 10px",
                      fontSize: 12,
                      color: "var(--mc-danger)",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Trash2 size={13} />
                    <span>Remove</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingImage}
                  style={{
                    width: "100%",
                    padding: "16px 12px",
                    borderRadius: 10,
                    border: "1.5px dashed var(--mc-border)",
                    background: "#F8FAFC",
                    cursor: isUploadingImage ? "not-allowed" : "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    transition: "all 0.2s ease",
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.borderColor = "var(--mc-brand-purple)";
                    (e.currentTarget as HTMLElement).style.background = "#F5F3FF";
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.borderColor = "var(--mc-border)";
                    (e.currentTarget as HTMLElement).style.background = "#F8FAFC";
                  }}
                >
                  {isUploadingImage ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--mc-brand-purple)", fontSize: 13, fontWeight: 600 }}>
                      <RefreshCw size={16} className="spin-animate" />
                      <span>Uploading Image...</span>
                    </div>
                  ) : (
                    <>
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: "50%",
                          background: "#EEF2FF",
                          color: "var(--mc-brand-purple)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Upload size={18} />
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--mc-text-main)" }}>
                        Click to upload banner image
                      </div>
                      <div style={{ fontSize: 11, color: "var(--mc-text-subtle)" }}>
                        PNG, JPG, WEBP, or GIF (up to 5MB)
                      </div>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* DISPATCH BUTTON */}
            <button
              type="submit"
              disabled={isSending || isUploadingImage}
              className="mc-btn mc-btn-primary"
              style={{
                marginTop: 6,
                padding: "12px 18px",
                fontSize: 14,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                borderRadius: 8,
              }}
            >
              <Send size={16} />
              <span>{isSending ? "Sending..." : "Send Push Notification"}</span>
            </button>
          </form>
        </div>

        {/* SMARTPHONE PUSH NOTIFICATION PREVIEW */}
        <div className="mc-composer-preview">
          <div
            className="mc-card"
            style={{
              padding: 20,
              borderRadius: 14,
              background: "#FFFFFF",
              border: "1px solid var(--mc-border)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Smartphone size={16} color="var(--mc-brand-purple)" />
                <span style={{ fontSize: 13, fontWeight: 700, color: "var(--mc-text-main)" }}>Live Device Preview</span>
              </div>

              {/* iOS / Android Toggle */}
              <div style={{ display: "flex", background: "#F1F5F9", borderRadius: 6, padding: 2 }}>
                <button
                  type="button"
                  onClick={() => setPreviewPlatform("ios")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 5,
                    border: "none",
                    background: previewPlatform === "ios" ? "#FFFFFF" : "transparent",
                    color: previewPlatform === "ios" ? "var(--mc-text-main)" : "var(--mc-text-muted)",
                    fontWeight: 600,
                    fontSize: 11,
                    cursor: "pointer",
                    boxShadow: previewPlatform === "ios" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                  }}
                >
                  iOS
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPlatform("android")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 5,
                    border: "none",
                    background: previewPlatform === "android" ? "#FFFFFF" : "transparent",
                    color: previewPlatform === "android" ? "var(--mc-text-main)" : "var(--mc-text-muted)",
                    fontWeight: 600,
                    fontSize: 11,
                    cursor: "pointer",
                    boxShadow: previewPlatform === "android" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                  }}
                >
                  Android
                </button>
              </div>
            </div>

            {/* MOCKUP DISPLAY */}
            <div
              style={{
                background: "linear-gradient(180deg, #1E1B4B 0%, #0F172A 100%)",
                borderRadius: 20,
                padding: "24px 16px 36px 16px",
                boxShadow: "0 20px 40px -10px rgba(15,23,42,0.3)",
                color: "#FFFFFF",
                position: "relative",
                minHeight: 250,
              }}
            >
              {/* STATUS BAR */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10, color: "#94A3B8", marginBottom: 20, padding: "0 6px" }}>
                <span>9:41</span>
                <div style={{ width: 60, height: 12, background: "#000000", borderRadius: 10, margin: "0 auto" }} />
                <span>5G · 100%</span>
              </div>

              {/* NOTIFICATION CARD */}
              <div
                style={{
                  background: previewPlatform === "ios" ? "rgba(255, 255, 255, 0.88)" : "#FFFFFF",
                  backdropFilter: previewPlatform === "ios" ? "blur(20px)" : "none",
                  borderRadius: previewPlatform === "ios" ? 16 : 8,
                  padding: 12,
                  color: "#0F172A",
                  boxShadow: "0 8px 32px rgba(0,0,0,0.25)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {siteLogo ? (
                      <img
                        src={siteLogo}
                        alt="Logo"
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 4,
                          objectFit: "contain",
                          background: "#FFFFFF",
                          padding: 1,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 4,
                          background: "var(--mc-brand-purple)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#FFFFFF",
                          fontWeight: 800,
                          fontSize: 9,
                        }}
                      >
                        X
                      </div>
                    )}
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#1E293B" }}>
                      ExpenseX AI
                    </span>
                  </div>
                  <span style={{ fontSize: 10, color: "#64748B" }}>now</span>
                </div>

                <div style={{ fontSize: 13, fontWeight: 700, color: "#0F172A", marginBottom: 2, lineHeight: 1.3 }}>
                  {title.trim() || "Notification Title Preview"}
                </div>

                <div style={{ fontSize: 12, color: "#334155", lineHeight: 1.4, wordBreak: "break-word" }}>
                  {message.trim() || "Type in the composer to view live delivery banner on smartphone."}
                </div>

                {/* Optional Banner Image Preview */}
                {image.trim() && !bannerPreviewError && (
                  <div style={{ marginTop: 8, borderRadius: 8, overflow: "hidden", maxHeight: 120, background: "#F1F5F9" }}>
                    <img
                      src={image.trim()}
                      alt="Banner Preview"
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      onError={() => setBannerPreviewError(true)}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CAMPAIGN HISTORY LOGS TABLE */}
      <div className="mc-card mc-card-table" style={{ borderRadius: 14 }}>
        <div className="mc-table-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "var(--mc-text-main)" }}>
              Push Notification Logs
            </h3>
            <p style={{ margin: "2px 0 0 0", fontSize: 12, color: "var(--mc-text-muted)" }}>
              Stored in <code>push_notification</code> collection · {total} recorded
            </p>
          </div>

          <search style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ position: "relative" }}>
              <input
                type="search"
                aria-label="Search push notification logs"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search logs..."
                className="mc-input"
                style={{ fontSize: 12, paddingLeft: 28, height: 32 }}
              />
              <Search size={13} style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", color: "var(--mc-text-subtle)" }} />
            </div>

            <select
              aria-label="Filter logs by audience"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="mc-input mc-select-auto"
              style={{ fontSize: 12, height: 32 }}
            >
              <option value="">All Audiences</option>
              <option value="all">Broadcast (All)</option>
              <option value="country">Country</option>
              <option value="single">Single User</option>
            </select>

            <button
              type="button"
              onClick={handleDeleteAllCampaigns}
              disabled={loading || (total === 0 && campaigns.length === 0)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                height: 32,
                padding: "0 12px",
                borderRadius: 8,
                border: "1px solid rgba(239, 68, 68, 0.25)",
                background: "rgba(239, 68, 68, 0.08)",
                color: "var(--mc-danger)",
                fontSize: 12,
                fontWeight: 600,
                cursor: loading || (total === 0 && campaigns.length === 0) ? "not-allowed" : "pointer",
                opacity: loading || (total === 0 && campaigns.length === 0) ? 0.5 : 1,
              }}
            >
              <Trash2 size={13} />
              <span>Delete All</span>
            </button>
          </search>
        </div>

        <div className="mc-table-wrap">
          {loading ? (
            <table className="mc-table">
              <tbody>
                <ShimmerTableRows
                  rows={5}
                  columns={[
                    { width: "220px", hasSubtitle: true },
                    { width: "110px", isBadge: true },
                    { width: "90px", isBadge: true },
                    { width: "120px" },
                    { width: "70px", align: "right" },
                  ]}
                />
              </tbody>
            </table>
          ) : campaigns.length === 0 ? (
            <div style={{ padding: 48, textAlign: "center", color: "var(--mc-text-subtle)" }}>
              <BellRing size={36} style={{ margin: "0 auto 12px auto", opacity: 0.4 }} />
              <div style={{ fontSize: 14, fontWeight: 600, color: "var(--mc-text-muted)" }}>
                No push notification records found
              </div>
              <div style={{ fontSize: 12, marginTop: 4 }}>
                Send your first marketing push campaign above.
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Table View */}
              <div className="mc-desktop-only">
                <table className="mc-table">
                  <thead>
                    <tr>
                      <th>Notification</th>
                      <th>Audience</th>
                      <th>Status</th>
                      <th>Sent At</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.map((c) => {
                      const targetLabel =
                        c.targetType === "all"
                          ? "All Users"
                          : c.targetType === "country"
                          ? `Country: ${c.country || "All"}`
                          : c.targetUser?.name || c.targetUser?.email || "Single User";

                      const badgeClass =
                        c.status === "completed"
                          ? "mc-badge-active"
                          : c.status === "processing"
                          ? "mc-badge-purple"
                          : "mc-badge-tier";

                      return (
                        <tr key={c._id}>
                          <td style={{ maxWidth: 280 }}>
                            <div style={{ fontWeight: 600, color: "var(--mc-text-main)", fontSize: 13, marginBottom: 2 }}>
                              {c.title}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: "var(--mc-text-muted)",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {c.message}
                            </div>
                          </td>

                          <td>
                            <span
                              className="mc-badge"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                fontSize: 11,
                                padding: "3px 8px",
                                background: c.targetType === "all" ? "#EFF6FF" : c.targetType === "country" ? "#FEF3C7" : "#F3E8FF",
                                color: c.targetType === "all" ? "#1D4ED8" : c.targetType === "country" ? "#B45309" : "#6D28D9",
                              }}
                            >
                              {c.targetType === "all" ? <Users size={12} /> : c.targetType === "country" ? <Globe size={12} /> : <User size={12} />}
                              <span>{targetLabel}</span>
                            </span>
                          </td>

                          <td>
                            <span className={`mc-badge ${badgeClass}`} style={{ fontSize: 11, textTransform: "capitalize" }}>
                              {c.status}
                            </span>
                          </td>

                          <td>
                            <div style={{ fontSize: 11, color: "var(--mc-text-muted)", whiteSpace: "nowrap" }}>
                              {c.createdAt ? new Date(c.createdAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : "-"}
                            </div>
                          </td>

                          <td style={{ textAlign: "right" }}>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => handleDuplicateCampaign(c)}
                                title="Duplicate & edit"
                                style={{
                                  background: "none",
                                  border: "1px solid var(--mc-border)",
                                  borderRadius: 6,
                                  padding: "4px 6px",
                                  cursor: "pointer",
                                  color: "var(--mc-brand-purple)",
                                }}
                              >
                                <Copy size={13} />
                              </button>
                              <button
                                onClick={() => handleDeleteCampaign(c)}
                                title="Delete log"
                                style={{
                                  background: "none",
                                  border: "1px solid var(--mc-border)",
                                  borderRadius: 6,
                                  padding: "4px 6px",
                                  cursor: "pointer",
                                  color: "var(--mc-danger)",
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Native Card View (< 768px) */}
              <div className="mc-mobile-only">
                <div className="mc-mobile-card-list" style={{ padding: 12 }}>
                  {campaigns.map((c) => {
                    const targetLabel =
                      c.targetType === "all"
                        ? "All Users"
                        : c.targetType === "country"
                        ? `Country: ${c.country || "All"}`
                        : c.targetUser?.name || c.targetUser?.email || "Single User";

                    const badgeClass =
                      c.status === "completed"
                        ? "mc-badge-active"
                        : c.status === "processing"
                        ? "mc-badge-purple"
                        : "mc-badge-tier";

                    return (
                      <div key={c._id} className="mc-mobile-card">
                        <div className="mc-mobile-card-header">
                          <div style={{ minWidth: 0 }}>
                            <div className="mc-mobile-card-title">{c.title}</div>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
                              <span
                                className="mc-badge"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  fontSize: 10,
                                  padding: "2px 6px",
                                  background: c.targetType === "all" ? "#EFF6FF" : c.targetType === "country" ? "#FEF3C7" : "#F3E8FF",
                                  color: c.targetType === "all" ? "#1D4ED8" : c.targetType === "country" ? "#B45309" : "#6D28D9",
                                }}
                              >
                                {c.targetType === "all" ? <Users size={11} /> : c.targetType === "country" ? <Globe size={11} /> : <User size={11} />}
                                <span>{targetLabel}</span>
                              </span>
                              <span className={`mc-badge ${badgeClass}`} style={{ fontSize: 10, textTransform: "capitalize" }}>
                                {c.status}
                              </span>
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                            <button
                              type="button"
                              onClick={() => handleDuplicateCampaign(c)}
                              title="Duplicate & edit"
                              style={{
                                background: "none",
                                border: "1px solid var(--mc-border)",
                                borderRadius: 6,
                                padding: "6px",
                                cursor: "pointer",
                                color: "var(--mc-brand-purple)",
                              }}
                            >
                              <Copy size={14} />
                            </button>
                            <button
                              onClick={() => handleDeleteCampaign(c)}
                              title="Delete log"
                              style={{
                                background: "none",
                                border: "1px solid var(--mc-border)",
                                borderRadius: 6,
                                padding: "6px",
                                cursor: "pointer",
                                color: "var(--mc-danger)",
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div className="mc-mobile-card-body">
                          <div style={{ fontSize: 12, color: "var(--mc-text-muted)", lineHeight: 1.4 }}>
                            {c.message}
                          </div>
                          <div className="mc-mobile-card-row" style={{ marginTop: 4 }}>
                            <span className="mc-mobile-card-label">Sent At:</span>
                            <span className="mc-mobile-card-value">
                              {c.createdAt ? new Date(c.createdAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : "-"}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* PAGINATION */}
        {!loading && total > 0 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
              padding: "12px 18px",
              borderTop: "1px solid var(--mc-border)",
              fontSize: 12,
              color: "var(--mc-text-muted)",
            }}
          >
            <div>
              Showing {total > 0 ? (page - 1) * limit + 1 : 0} to{" "}
              {Math.min(page * limit, total)} of {total} records
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 12, color: "var(--mc-text-muted)" }}>Per Page:</span>
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  style={{
                    height: 30,
                    padding: "0 8px",
                    borderRadius: 6,
                    border: "1px solid var(--mc-border)",
                    fontSize: 12,
                    fontWeight: 600,
                    outline: "none",
                    background: "#FFFFFF",
                    cursor: "pointer",
                  }}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="mc-btn mc-btn-secondary"
                  style={{ padding: "5px 10px", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}
                >
                  <ChevronLeft size={14} />
                  <span>Prev</span>
                </button>

                <span
                  style={{
                    padding: "4px 10px",
                    fontWeight: 700,
                    fontSize: 12,
                    color: "var(--mc-brand-purple)",
                    background: "#F1F5F9",
                    borderRadius: 6,
                  }}
                >
                  Page {page} of {totalPages}
                </span>

                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="mc-btn mc-btn-secondary"
                  style={{ padding: "5px 10px", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
