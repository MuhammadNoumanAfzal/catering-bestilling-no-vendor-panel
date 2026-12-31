import { useCallback, useEffect, useMemo, useState } from "react";
import i18n from "../../../i18n/index.js";
import { loadStoredAuthSession } from "../../auth/store/authStorage";
import {
  changeVendorPassword,
  deactivateVendorStore,
  deleteVendorSpecialClosure,
  deleteVendorStore,
  getVendorComplianceDocuments,
  getVendorSettingsPage,
  resetVendorSettingsToDefault,
  updateVendorAccountProfile,
  updateVendorBusinessProfile,
  updateVendorSettingsImages,
  updateVendorNotificationPreferences,
  updateVendorRegionalPreferences,
  uploadVendorComplianceDocument,
  upsertVendorPayoutProfile,
  upsertVendorSpecialClosure,
} from "../api/settingsApi";
import {
  defaultApplicationReviewState,
  buildAccountProfileInput,
  buildBusinessProfileInput,
  buildVendorSettingsImagesInput,
  buildNotificationPreferencesInput,
  buildPasswordChangeInput,
  buildPayoutProfileInput,
  buildRegionalPreferencesInput,
  buildSpecialClosureInput,
  buildStorePasswordInput,
  defaultSettingsOptions,
  defaultSettingsState,
  getComparablePasswordState,
  getComparableSettingsState,
  mapVendorSettingsPage,
} from "../api/settingsMappers";
import {
  confirmVendorDeactivateStore,
  confirmVendorResetSettings,
  confirmVendorDeleteStore,
  promptVendorPasswordConfirmation,
  showVendorErrorAlert,
  showVendorSuccessToast,
} from "../../../utils/vendorAlerts";
import { dispatchVendorProfileUpdated } from "../../../utils/vendorProfileEvents";
import { mergePayoutDraft } from "../api/payoutProfileDraft.js";
import { uploadFileAsset, uploadMenuImage } from "../../menu/api/menuUploadApi";
import {
  getCurrentYear,
  isPastDateValue,
  isValidEstablishedYear,
} from "../../../utils/dateValidation";

const emptyPasswordForm = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

const SETTINGS_DRAFT_STORAGE_KEY = "vendor-settings-draft";
const defaultComplianceDocuments = [
  {
    type: "BUSINESS_REGISTRATION",
    title: "Business Registration",
    description: "Official business registration or company incorporation proof.",
    acceptedFormatsLabel: "PDF, PNG, JPG, WEBP",
    isRequired: true,
    fileName: "",
    fileUrl: "",
    fileId: "",
    uploadedAt: "",
    reviewedAt: "",
    status: "PENDING",
    reviewNote: "",
    rejectionReason: "",
  },
  {
    type: "FOOD_SAFETY_LICENSE",
    title: "Food Safety License",
    description: "Valid food handling, catering, or hygiene permit.",
    acceptedFormatsLabel: "PDF, PNG, JPG, WEBP",
    isRequired: true,
    fileName: "",
    fileUrl: "",
    fileId: "",
    uploadedAt: "",
    reviewedAt: "",
    status: "PENDING",
    reviewNote: "",
    rejectionReason: "",
  },
  {
    type: "VAT_TAX_ID",
    title: "VAT / Tax ID",
    description: "Tax registration, VAT certificate, or organization number proof.",
    acceptedFormatsLabel: "PDF, PNG, JPG, WEBP",
    isRequired: true,
    fileName: "",
    fileUrl: "",
    fileId: "",
    uploadedAt: "",
    reviewedAt: "",
    status: "PENDING",
    reviewNote: "",
    rejectionReason: "",
  },
  {
    type: "LIABILITY_INSURANCE",
    title: "Liability Insurance",
    description: "Current insurance certificate showing business coverage.",
    acceptedFormatsLabel: "PDF, PNG, JPG, WEBP",
    isRequired: true,
    fileName: "",
    fileUrl: "",
    fileId: "",
    uploadedAt: "",
    reviewedAt: "",
    status: "PENDING",
    reviewNote: "",
    rejectionReason: "",
  },
];

const emptyFieldErrors = {
  fullName: "",
  emailAddress: "",
  phoneNumber: "",
  username: "",
  establishedYear: "",
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

function hasPasswordChangeIntent(passwordForm) {
  return (
    String(passwordForm.newPassword || "").trim() ||
    String(passwordForm.confirmPassword || "").trim()
  );
}

function getDraftStorageKey(userId) {
  return `${SETTINGS_DRAFT_STORAGE_KEY}:${userId || "anonymous"}`;
}

function loadStoredSettingsDraft(userId) {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const rawValue = window.localStorage.getItem(getDraftStorageKey(userId));
    if (!rawValue) {
      return null;
    }

    const parsed = JSON.parse(rawValue);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function persistSettingsDraft(userId, payload) {
  if (typeof window === "undefined" || !userId) {
    return;
  }

  window.localStorage.setItem(getDraftStorageKey(userId), JSON.stringify(payload));
}

function clearStoredSettingsDraft(userId) {
  if (typeof window === "undefined" || !userId) {
    return;
  }

  window.localStorage.removeItem(getDraftStorageKey(userId));
}

function mergeComplianceDocuments(apiItems = []) {
  return defaultComplianceDocuments.map((item) => {
    const matched = Array.isArray(apiItems)
      ? apiItems.find((apiItem) => `${apiItem?.type ?? ""}`.trim().toUpperCase() === item.type)
      : null;

    return matched
      ? {
          ...item,
          ...matched,
          fileName: matched.fileName || matched.title || item.title,
        }
      : item;
  });
}

function formatMutationErrors(errors = []) {
  const normalizedErrors = errors
    .map((item) => {
      const field = item?.field ? `${item.field}: ` : "";
      const message = item?.message || "";

      return `${field}${message}`.trim();
    })
    .filter(Boolean);

  return normalizedErrors.join("\n");
}

function mapMutationErrorsByField(errors = []) {
  return errors.reduce((accumulator, item) => {
    const field = item?.field;
    const message = item?.message || "";

    if (!field || !message) {
      return accumulator;
    }

    accumulator[field] = accumulator[field]
      ? `${accumulator[field]} ${message}`
      : message;

    return accumulator;
  }, {});
}

function resolveNavbarProfileImage(settings) {
  return (
    settings?.account?.avatar?.fileUrl ||
    settings?.profileImage?.fileUrl ||
    ""
  );
}

function notifyVendorProfileUpdated(settings) {
  try {
    dispatchVendorProfileUpdated({
      businessName: settings?.businessName,
      profileImageUrl: resolveNavbarProfileImage(settings),
    });
  } catch {
    // Keep settings save/upload flow working even if navbar refresh fails.
  }
}

function getMutationErrorMessage(result, fallbackMessage) {
  const details = (result?.errors || [])
    .map((error) => error?.message || error?.field)
    .filter(Boolean);

  return details.length ? details.join(". ") : result?.message || fallbackMessage;
}
export default function useSettingsPageState() {
  const authUser = useMemo(() => {
    const authSession = loadStoredAuthSession();
    return authSession?.user || null;
  }, []);
  const [activeTab, setActiveTab] = useState("business");
  const [savedSettings, setSavedSettings] = useState(defaultSettingsState);
  const [settings, setSettings] = useState(defaultSettingsState);
  const [settingsOptions, setSettingsOptions] = useState(defaultSettingsOptions);
  const [applicationReview, setApplicationReview] = useState(defaultApplicationReviewState);
  const [complianceDocuments, setComplianceDocuments] = useState(defaultComplianceDocuments);
  const [passwordForm, setPasswordForm] = useState(emptyPasswordForm);
  const [passwordVisibility, setPasswordVisibility] = useState({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });
  const [fieldErrors, setFieldErrors] = useState(emptyFieldErrors);
  const [saveMessage, setSaveMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  async function refreshSettingsPageState() {
    const refreshedResult = await getVendorSettingsPage();
    const mappedPage = mapVendorSettingsPage(refreshedResult, { authUser });
    const complianceResult = await getVendorComplianceDocuments();
    const storedDraft = loadStoredSettingsDraft(authUser?.id);
    const nextActiveTab =
      storedDraft?.activeTab === "security" || storedDraft?.activeTab === "business"
        ? storedDraft.activeTab
        : "business";
    const nextSettings = storedDraft?.settings
      ? {
          ...mappedPage.settings,
          ...storedDraft.settings,
          payoutProfile: mergePayoutDraft(mappedPage.settings.payoutProfile, storedDraft.settings.payoutProfile),
          account: {
            ...mappedPage.settings.account,
            ...(storedDraft.settings.account || {}),
          },
          notifications: {
            ...mappedPage.settings.notifications,
            ...(storedDraft.settings.notifications || {}),
          },
        }
      : mappedPage.settings;

    setSavedSettings(mappedPage.settings);
    setSettings(nextSettings);
    setSettingsOptions(mappedPage.options);
    setApplicationReview(mappedPage.applicationReview || defaultApplicationReviewState);
    setComplianceDocuments(mergeComplianceDocuments(complianceResult.documents));
    setActiveTab(nextActiveTab);

    return mappedPage;
  }

  useEffect(() => {
    let isCancelled = false;

    async function loadSettingsPage() {
      setIsLoading(true);

      try {
        const [result, complianceResult] = await Promise.all([
          getVendorSettingsPage(),
          getVendorComplianceDocuments(),
        ]);

        if (isCancelled) {
          return;
        }

        const mappedPage = mapVendorSettingsPage(result, { authUser });
        const storedDraft = loadStoredSettingsDraft(authUser?.id);
        const nextActiveTab =
          storedDraft?.activeTab === "security" || storedDraft?.activeTab === "business"
            ? storedDraft.activeTab
            : "business";
        const nextSettings = storedDraft?.settings
          ? {
              ...mappedPage.settings,
              ...storedDraft.settings,
              payoutProfile: mergePayoutDraft(mappedPage.settings.payoutProfile, storedDraft.settings.payoutProfile),
              account: {
                ...mappedPage.settings.account,
                ...(storedDraft.settings.account || {}),
              },
              notifications: {
                ...mappedPage.settings.notifications,
                ...(storedDraft.settings.notifications || {}),
              },
            }
          : mappedPage.settings;

        setSavedSettings(mappedPage.settings);
        setSettings(nextSettings);
        setSettingsOptions(mappedPage.options);
        setApplicationReview(mappedPage.applicationReview || defaultApplicationReviewState);
        setComplianceDocuments(mergeComplianceDocuments(complianceResult.documents));
        setActiveTab(nextActiveTab);
      } catch (error) {
        if (!isCancelled) {
          await showVendorErrorAlert(
            error.message || "Unable to load settings right now.",
            "Settings unavailable",
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    loadSettingsPage();

    return () => {
      isCancelled = true;
    };
  }, [authUser]);

  useEffect(() => {
    if (!saveMessage) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setSaveMessage("");
    }, 2200);

    return () => window.clearTimeout(timeoutId);
  }, [saveMessage]);

  useEffect(() => {
    if (!authUser?.id || isLoading) {
      return;
    }

    const hasDraftChanges =
      JSON.stringify(getComparableSettingsState(settings)) !==
      JSON.stringify(getComparableSettingsState(savedSettings));

    if (!hasDraftChanges) {
      clearStoredSettingsDraft(authUser.id);
      return;
    }

    const draftPayoutProfile = Object.fromEntries(Object.entries(settings.payoutProfile || {}).filter(([key]) => !key.startsWith("dintero")));
    persistSettingsDraft(authUser.id, {
      activeTab,
      settings: { ...settings, payoutProfile: draftPayoutProfile },
    });
  }, [activeTab, authUser?.id, isLoading, savedSettings, settings]);

  function handleFieldChange(field) {
    return (event) => {
      const value = event.target.value;

      setSettings((current) => {
        if (!field.includes(".")) {
          return {
            ...current,
            [field]: value,
          };
        }

        const [parentKey, childKey] = field.split(".");

        return {
          ...current,
          [parentKey]: {
            ...(current[parentKey] || {}),
            [childKey]: value,
          },
        };
      });
    };
  }

  function handleAccountFieldChange(field) {
    return (event) => {
      setFieldErrors((current) => ({
        ...current,
        [field]: "",
      }));
      setSettings((current) => ({
        ...current,
        account: {
          ...current.account,
          [field]: event.target.value,
        },
      }));
    };
  }

  function handleNotificationToggle(field) {
    setSettings((current) => ({
      ...current,
      notifications: {
        ...current.notifications,
        [field]: !current.notifications[field],
      },
    }));
  }

  function handlePasswordChange(field) {
    return (event) => {
      setFieldErrors((current) => ({
        ...current,
        [field]: "",
      }));
      setPasswordForm((current) => ({
        ...current,
        [field]: event.target.value,
      }));
    };
  }

  async function handleProfileImageUpload(file) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      await showVendorErrorAlert("Please upload a PNG, JPG, or WEBP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      await showVendorErrorAlert("Please upload an image under 5MB.");
      return;
    }

    try {
      setIsSaving(true);
      const uploadedAsset = await uploadMenuImage(file);

      setSettings((current) => ({
        ...current,
        profileImage: uploadedAsset,
      }));
      setSaveMessage("Logo uploaded. Save changes to apply.");
      await showVendorSuccessToast("Logo uploaded. Save changes to apply.");
    } catch (error) {
      await showVendorErrorAlert(error.message || "Unable to upload the selected image.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleBannerImageUpload(file) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      await showVendorErrorAlert("Please upload a PNG, JPG, or WEBP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      await showVendorErrorAlert("Please upload an image under 5MB.");
      return;
    }

    try {
      setIsSaving(true);
      const uploadedAsset = await uploadMenuImage(file);

      setSettings((current) => ({
        ...current,
        bannerImage: uploadedAsset,
      }));
      setSaveMessage("Banner uploaded.");
      await showVendorSuccessToast("Banner uploaded.");
    } catch (error) {
      await showVendorErrorAlert(error.message || "Unable to upload the selected image.");
    } finally {
      setIsSaving(false);
    }
  }

  function handleRemoveProfileImage() {
    setSettings((current) => ({
      ...current,
      profileImage: null,
    }));
    setSaveMessage("Logo removed. Save changes to apply.");
  }

  function handleRemoveBannerImage() {
    setSettings((current) => ({
      ...current,
      bannerImage: null,
    }));
    setSaveMessage("Banner removed.");
  }

  function handleTogglePasswordVisibility(field) {
    setPasswordVisibility((current) => ({
      ...current,
      [field]: !current[field],
    }));
  }

  async function handleCancel() {
    setSettings(savedSettings);
    setPasswordForm(emptyPasswordForm);
    setFieldErrors(emptyFieldErrors);
    setSaveMessage("Changes discarded.");
    clearStoredSettingsDraft(authUser?.id);
    await showVendorSuccessToast("Settings changes discarded.");
  }

  async function handleComplianceDocumentUpload(type, file) {
    if (!["application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type)) {
      await showVendorErrorAlert(
        "Please upload a PDF, PNG, JPG, JPEG, or WEBP file for this compliance proof.",
        "Unsupported document format",
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      await showVendorErrorAlert("Please upload a document image under 5MB.");
      return;
    }

    try {
      setIsSaving(true);
      const uploadedAsset = await uploadFileAsset(file);
      const matchedDocument = complianceDocuments.find((item) => item.type === type);
      const result = await uploadVendorComplianceDocument({
        type,
        title: matchedDocument?.title || file.name,
        subtitle: matchedDocument?.description || null,
        fileUrl: uploadedAsset.fileUrl,
        fileName: file.name,
        mimeType: file.type,
        isRequired: true,
      });

      if (!result.success || !result.document) {
        await showVendorErrorAlert(result.message || "Unable to upload this compliance document.");
        return;
      }

      setComplianceDocuments((current) =>
        mergeComplianceDocuments(
          current
            .filter((item) => item.fileUrl && item.type !== type)
            .map((item) => ({
              ...item,
            }))
            .concat(result.document),
        ),
      );
      await showVendorSuccessToast(result.message || "Compliance document uploaded.");
    } catch (error) {
      await showVendorErrorAlert(error.message || "Unable to upload this compliance document.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleComplianceDocumentsRefresh() {
    try {
      setIsSaving(true);
      await refreshSettingsPageState();
      await showVendorSuccessToast("Compliance review status refreshed.");
    } catch (error) {
      await showVendorErrorAlert(
        error.message || "Unable to refresh compliance review status right now.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSave() {
    setFieldErrors(emptyFieldErrors);

    if (hasPasswordChangeIntent(passwordForm)) {
      if (!String(passwordForm.currentPassword || "").trim()) {
        setFieldErrors((current) => ({
          ...current,
          currentPassword: "Enter your current password to change it.",
        }));
        await showVendorErrorAlert(
          "Enter your current password to change it.",
          "Current password required",
        );
        setSaveMessage("Current password required.");
        return;
      }

      if (passwordForm.newPassword.length < 8) {
        setFieldErrors((current) => ({
          ...current,
          newPassword: "Use at least 8 characters for the new password.",
        }));
        await showVendorErrorAlert(
          "Use at least 8 characters for the new password.",
          "Password too short",
        );
        setSaveMessage("Use at least 8 characters for the new password.");
        return;
      }

      if (passwordForm.newPassword !== passwordForm.confirmPassword) {
        setFieldErrors((current) => ({
          ...current,
          confirmPassword: "New password and confirm password must match.",
        }));
        await showVendorErrorAlert(
          "New password and confirm password must match.",
          "Password mismatch",
        );
        setSaveMessage("New password and confirm password must match.");
        return;
      }
    }

    if (!isValidEstablishedYear(settings.establishedYear)) {
      setFieldErrors((current) => ({
        ...current,
        establishedYear: `Enter a valid 4-digit year between 1900 and ${getCurrentYear()}.`,
      }));
      await showVendorErrorAlert(
        `Enter a valid 4-digit year between 1900 and ${getCurrentYear()}.`,
        "Invalid established year",
      );
      setSaveMessage("Please correct the established year.");
      return;
    }

    setIsSaving(true);

    try {
      const comparableSaved = getComparableSettingsState(savedSettings);
      const comparableCurrent = getComparableSettingsState(settings);
      let nextSettings = settings;
      const confirmations = [];

      if (
        JSON.stringify(comparableSaved.vendorImages) !==
        JSON.stringify(comparableCurrent.vendorImages)
      ) {
        const result = await updateVendorSettingsImages(
          buildVendorSettingsImagesInput(settings),
        );

        if (!result.success) {
          await showVendorErrorAlert(result.message || "Unable to save vendor images.");
          return;
        }

        nextSettings = {
          ...nextSettings,
          profileImage: result.instance?.logoUrl
            ? {
                fileUrl: result.instance.logoUrl,
                fileId: result.instance?.fileId || nextSettings.profileImage?.fileId || "",
              }
            : null,
          bannerImage: result.instance?.coverPhotoUrl
            ? {
                fileUrl: result.instance.coverPhotoUrl,
                fileId:
                  result.instance?.coverPhotoFileId ||
                  nextSettings.bannerImage?.fileId ||
                  "",
              }
            : null,
        };
        confirmations.push(result.message || "Vendor images saved.");
      }

      if (
        JSON.stringify(comparableSaved.businessProfile) !==
        JSON.stringify(comparableCurrent.businessProfile)
      ) {
        const result = await updateVendorBusinessProfile(
          buildBusinessProfileInput(settings),
        );

        if (!result.success) {
          await showVendorErrorAlert(result.message || "Unable to save business profile.");
          return;
        }

        nextSettings = {
          ...nextSettings,
          businessName:
            result.businessProfile?.businessName || nextSettings.businessName,
          businessEmail:
            result.businessProfile?.businessEmail || nextSettings.businessEmail,
          phoneNumber:
            result.businessProfile?.phoneNumber || nextSettings.phoneNumber,
          businessAddress:
            result.businessProfile?.businessAddress || nextSettings.businessAddress,
          businessDescription:
            result.businessProfile?.businessDescription ??
            nextSettings.businessDescription,
          cuisineType:
            result.businessProfile?.cuisineType?.id ||
            result.businessProfile?.cuisineType?.slug ||
            nextSettings.cuisineType,
          cuisineTypeIds: Array.isArray(result.businessProfile?.cuisineTypes)
            ? result.businessProfile.cuisineTypes.map((item) => item?.id || item?.slug).filter(Boolean)
            : nextSettings.cuisineTypeIds,
          customCuisineType:
            result.businessProfile?.customCuisineType ??
            nextSettings.customCuisineType,
          businessType:
            result.businessProfile?.businessType?.id ||
            result.businessProfile?.businessType?.slug ||
            nextSettings.businessType,
          customBusinessType:
            result.businessProfile?.customBusinessType ??
            nextSettings.customBusinessType,
          establishedYear:
            result.businessProfile?.establishedYear != null
              ? String(result.businessProfile.establishedYear)
              : nextSettings.establishedYear,
          taxId: result.businessProfile?.taxId ?? nextSettings.taxId,
          profileImage:
            result.businessProfile?.profileImage ?? nextSettings.profileImage,
        };

        confirmations.push(result.message || "Business profile saved.");
      }

      if (
        JSON.stringify(comparableSaved.account) !==
        JSON.stringify(comparableCurrent.account)
      ) {
        const result = await updateVendorAccountProfile(buildAccountProfileInput(settings));

        if (!result.success) {
          setFieldErrors((current) => ({
            ...current,
            ...mapMutationErrorsByField(result.errors),
          }));
          await showVendorErrorAlert(
            formatMutationErrors(result.errors) ||
              result.message ||
              "Unable to save account profile.",
            "Account profile validation failed",
          );
          return;
        }

        nextSettings = {
          ...nextSettings,
          account: {
            ...nextSettings.account,
            id: result.account?.id || nextSettings.account.id,
            fullName: result.account?.fullName || nextSettings.account.fullName,
            emailAddress:
              result.account?.emailAddress || nextSettings.account.emailAddress,
            phoneNumber:
              result.account?.phoneNumber ?? nextSettings.account.phoneNumber,
            role: result.account?.role || nextSettings.account.role,
            username: result.account?.username || nextSettings.account.username,
            accountId: result.account?.accountId || nextSettings.account.accountId,
            avatar: result.account?.avatar ?? nextSettings.account.avatar,
          },
        };
        confirmations.push(result.message || "Account profile saved.");
      }

      if (
        JSON.stringify(comparableSaved.payoutProfile) !==
        JSON.stringify(comparableCurrent.payoutProfile)
      ) {
        const result = await upsertVendorPayoutProfile(
          buildPayoutProfileInput(settings),
        );

        if (!result.success) {
          const isNo = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "nb");
          const rawMsg = String(result.message || "");
          const isAccountError = /account|iban|bban|mod.?11|digit|konto|number/i.test(rawMsg);
          await showVendorErrorAlert(
            isAccountError
              ? isNo
                ? "Ugyldig kontonummer. Skriv inn et gyldig norsk kontonummer (11 siffer)."
                : "Wrong account number. Please enter a valid Norwegian bank account number (11 digits)."
              : rawMsg || (isNo ? "Kunne ikke lagre bankdetaljer." : "Unable to save bank payout details."),
          );
          return;
        }

        nextSettings = {
          ...nextSettings,
          payoutProfile: {
            ...nextSettings.payoutProfile,
            ...result.payoutProfile,
            payoutMethod:
              result.payoutProfile?.payoutMethod || nextSettings.payoutProfile.payoutMethod,
            dinteroAccountId: result.payoutProfile?.dinteroAccountId ?? nextSettings.payoutProfile.dinteroAccountId,
            bankDetailsVerified: Boolean(result.payoutProfile?.bankDetailsVerified),
            verificationStatus:
              result.payoutProfile?.verificationStatus || nextSettings.payoutProfile.verificationStatus,
            verificationNote:
              result.payoutProfile?.verificationNote || nextSettings.payoutProfile.verificationNote,
            accountHolderName:
              result.payoutProfile?.accountHolderName || nextSettings.payoutProfile.accountHolderName,
            bankName: result.payoutProfile?.bankName || nextSettings.payoutProfile.bankName,
            accountNumber:
              result.payoutProfile?.accountNumber || nextSettings.payoutProfile.accountNumber,
            iban: result.payoutProfile?.iban || nextSettings.payoutProfile.iban,
            swiftBic: result.payoutProfile?.swiftBic || nextSettings.payoutProfile.swiftBic,
            routingNumber:
              result.payoutProfile?.routingNumber || nextSettings.payoutProfile.routingNumber,
            branchName:
              result.payoutProfile?.branchName || nextSettings.payoutProfile.branchName,
            branchCode:
              result.payoutProfile?.branchCode || nextSettings.payoutProfile.branchCode,
            billingAddress:
              result.payoutProfile?.billingAddress || nextSettings.payoutProfile.billingAddress,
            city: result.payoutProfile?.city || nextSettings.payoutProfile.city,
            postalCode:
              (() => { const pc = String(result.payoutProfile?.postalCode || nextSettings.payoutProfile.postalCode || "").trim(); return /^\d{1,4}$/.test(pc) ? pc.padStart(4, "0") : pc; })(),
            country: result.payoutProfile?.country || nextSettings.payoutProfile.country,
          },
        };

        confirmations.push(result.message || "Bank payout details saved.");
      }

      if (
        JSON.stringify(comparableSaved.notifications) !==
        JSON.stringify(comparableCurrent.notifications)
      ) {
        const result = await updateVendorNotificationPreferences(
          buildNotificationPreferencesInput(settings),
        );

        if (!result.success) {
          await showVendorErrorAlert(
            result.message || "Unable to save notification preferences.",
          );
          return;
        }

        confirmations.push(result.message || "Notification preferences saved.");
      }

      if (
        JSON.stringify(comparableSaved.regionalPreferences) !==
        JSON.stringify(comparableCurrent.regionalPreferences)
      ) {
        const result = await updateVendorRegionalPreferences(
          buildRegionalPreferencesInput(settings),
        );

        if (!result.success) {
          await showVendorErrorAlert(result.message || "Unable to save regional preferences.");
          return;
        }

        confirmations.push(result.message || "Regional preferences saved.");
      }

      if (hasPasswordChangeIntent(passwordForm)) {
        const result = await changeVendorPassword(buildPasswordChangeInput(passwordForm));

        if (!result.success) {
          setFieldErrors((current) => ({
            ...current,
            ...mapMutationErrorsByField(result.errors),
          }));
          await showVendorErrorAlert(
            formatMutationErrors(result.errors) ||
              result.message ||
              "Unable to change password.",
            "Password change failed",
          );
          return;
        }

        confirmations.push(result.message || "Password updated.");
      }

      setSavedSettings(nextSettings);
      setSettings(nextSettings);
      setPasswordForm(emptyPasswordForm);
      setFieldErrors(emptyFieldErrors);
      setSaveMessage("Changes saved.");
      clearStoredSettingsDraft(authUser?.id);
      notifyVendorProfileUpdated(nextSettings);
      await showVendorSuccessToast(
        confirmations[confirmations.length - 1] || "Settings saved successfully.",
      );
    } catch (error) {
      await showVendorErrorAlert(error.message || "Unable to save settings right now.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleResetAllSettings() {
    const confirmation = await confirmVendorResetSettings();

    if (!confirmation.isConfirmed) {
      return;
    }

    setIsSaving(true);

    try {
      const result = await resetVendorSettingsToDefault();

      if (!result.success) {
        await showVendorErrorAlert(result.message || "Unable to reset settings.");
        return;
      }

      const refreshedResult = await getVendorSettingsPage();
      const mappedPage = mapVendorSettingsPage(refreshedResult);
      setSavedSettings(mappedPage.settings);
      setSettings(mappedPage.settings);
      setSettingsOptions(mappedPage.options);
      setPasswordForm(emptyPasswordForm);
      setFieldErrors(emptyFieldErrors);
      setSaveMessage("Settings reset to default.");
      clearStoredSettingsDraft(authUser?.id);
      notifyVendorProfileUpdated(mappedPage.settings);
      await showVendorSuccessToast(result.message || "Settings reset to default.");
    } catch (error) {
      await showVendorErrorAlert(error.message || "Unable to reset settings.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeactivateStore() {
    const confirmation = await confirmVendorDeactivateStore();

    if (!confirmation.isConfirmed) {
      return;
    }

    const passwordPrompt = await promptVendorPasswordConfirmation("Deactivate Store");
    const password = String(passwordPrompt.value || "").trim();

    if (!password) {
      return;
    }

    setIsSaving(true);

    try {
      const result = await deactivateVendorStore(buildStorePasswordInput(password));

      if (!result.success) {
        await showVendorErrorAlert(result.message || "Unable to deactivate store.");
        return;
      }

      setSettings((current) => ({
        ...current,
        storeStatus: result.storeStatus || "inactive",
      }));
      setSavedSettings((current) => ({
        ...current,
        storeStatus: result.storeStatus || "inactive",
      }));
      setSaveMessage("Store deactivated.");
      await showVendorSuccessToast(result.message || "Store deactivated.");
    } catch (error) {
      await showVendorErrorAlert(error.message || "Unable to deactivate store.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteStore() {
    const confirmation = await confirmVendorDeleteStore();

    if (!confirmation.isConfirmed) {
      return;
    }

    const passwordPrompt = await promptVendorPasswordConfirmation("Delete Store");
    const password = String(passwordPrompt.value || "").trim();

    if (!password) {
      return;
    }

    setIsSaving(true);

    try {
      const result = await deleteVendorStore(buildStorePasswordInput(password));

      if (!result.success) {
        await showVendorErrorAlert(result.message || "Unable to delete store.");
        return;
      }

      setSavedSettings(defaultSettingsState);
      setSettings(defaultSettingsState);
      setPasswordForm(emptyPasswordForm);
      setFieldErrors(emptyFieldErrors);
      setSaveMessage("Store deleted permanently.");
      clearStoredSettingsDraft(authUser?.id);
      notifyVendorProfileUpdated(defaultSettingsState);
      await showVendorSuccessToast(result.message || "Store deleted permanently.");
    } catch (error) {
      await showVendorErrorAlert(error.message || "Unable to delete store.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveClosure(type, start, end, reason, id) {
    if (isPastDateValue(start) || isPastDateValue(end)) {
      await showVendorErrorAlert(
        "Past dates are not allowed for special closures.",
        "Invalid closure date",
      );
      return;
    }

    if (start && end && end < start) {
      await showVendorErrorAlert(
        "End date must be the same as or after the start date.",
        "Invalid closure range",
      );
      return;
    }

    setIsSaving(true);

    try {
      const result = await upsertVendorSpecialClosure(
        buildSpecialClosureInput(type, start, end, reason, id),
      );

      if (!result.success) {
        await showVendorErrorAlert(getMutationErrorMessage(result, "Unable to save special closure."));
        return;
      }
      await refreshSettingsPageState();

      await showVendorSuccessToast(
        result.message ||
          (id
            ? "Special closure updated successfully."
            : "Special closure added successfully."),
      );
    } catch (error) {
      await showVendorErrorAlert(error.message || "Unable to save special closure.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteClosure(id) {
    setIsSaving(true);

    try {
      const result = await deleteVendorSpecialClosure(id);

      if (!result.success) {
        await showVendorErrorAlert(getMutationErrorMessage(result, "Unable to delete special closure."));
        return;
      }
      await refreshSettingsPageState();
      await showVendorSuccessToast(result.message || "Special closure deleted successfully.");
    } catch (error) {
      await showVendorErrorAlert(error.message || "Unable to delete special closure.");
    } finally {
      setIsSaving(false);
    }
  }

  const passwordStrength = useMemo(() => {
    const value = passwordForm.newPassword;

    if (!value) {
      return {
        filledBars: 0,
        label: i18n.t("settings.passwordStrengthPrompt", { defaultValue: "Add a stronger password to secure your account." }),
        tone: "neutral",
      };
    }

    let score = 0;

    if (value.length >= 8) {
      score += 1;
    }

    if (/[A-Z]/.test(value) && /[a-z]/.test(value)) {
      score += 1;
    }

    if (/\d/.test(value)) {
      score += 1;
    }

    if (/[^A-Za-z0-9]/.test(value)) {
      score += 1;
    }

    if (score <= 1) {
      return {
        filledBars: 1,
        label: "Weak",
        tone: "weak",
      };
    }

    if (score <= 3) {
      return {
        filledBars: 2,
        label: "Medium",
        tone: "medium",
      };
    }

    return {
      filledBars: 3,
      label: "Strong",
      tone: "strong",
    };
  }, [passwordForm.newPassword]);

  const passwordsMatch =
    !!passwordForm.newPassword &&
    !!passwordForm.confirmPassword &&
    passwordForm.newPassword === passwordForm.confirmPassword;

  const hasUnsavedChanges = useMemo(
    () =>
      JSON.stringify(getComparableSettingsState(settings)) !==
        JSON.stringify(getComparableSettingsState(savedSettings)) ||
      JSON.stringify(
        getComparablePasswordState({
          ...passwordForm,
          currentPassword: hasPasswordChangeIntent(passwordForm)
            ? passwordForm.currentPassword
            : "",
        }),
      ) !==
        JSON.stringify(getComparablePasswordState(emptyPasswordForm)),
    [passwordForm, savedSettings, settings],
  );

  async function handleLanguageChange(language) {
    if (isSaving || !["nb", "en"].includes(language)) return;
    setIsSaving(true);
    try {
      const result = await updateVendorRegionalPreferences(buildRegionalPreferencesInput({ ...savedSettings, language }));
      if (!result?.success || result.regionalPreferences?.language?.code !== language) {
        throw new Error(result?.message || "Unable to save language preference.");
      }
      setSavedSettings((current) => ({ ...current, language }));
      setSettings((current) => ({ ...current, language }));
      await i18n.changeLanguage(language);
    } catch (error) {
      await showVendorErrorAlert(error?.message || "Unable to save language preference.");
    } finally {
      setIsSaving(false);
    }
  }

  return {
    activeTab,
    authUser,
    applicationReview,
    complianceDocuments,
    handleAccountFieldChange,
    handleComplianceDocumentsRefresh,
    handleComplianceDocumentUpload,
    handleCancel,
    handleDeactivateStore,
    handleDeleteClosure,
    handleDeleteStore,
    handleFieldChange,
    handleLanguageChange,
    handleNotificationToggle,
    handlePasswordChange,
    handleBannerImageUpload,
    handleProfileImageUpload,
    handleRemoveBannerImage,
    handleRemoveProfileImage,
    handleResetAllSettings,
    handleSave,
    handleSaveClosure,
    handleTogglePasswordVisibility,
    hasUnsavedChanges,
    fieldErrors,
    isLoading,
    isSaving,
    passwordForm,
    passwordStrength,
    passwordsMatch,
    passwordVisibility,
    saveMessage,
    setActiveTab,
    settings,
    settingsOptions,
  };
}
