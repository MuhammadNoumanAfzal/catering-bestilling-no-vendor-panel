import i18n from "../../../i18n";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import {
  createFoodType,
  createOccasion,
  createVendorCategory,
  deleteVendorCategory,
  deleteFoodType,
  deleteOccasion,
  getVendorMenuDetail,
  getVendorMenuFormBootstrap,
  getVendorMenus,
  saveVendorMenu,
} from "../api/menuApi";
import {
  buildSaveVendorMenuVariables,
  mapAllergensToOptions,
  mapCategoriesToOptions,
  mapChoiceOptions,
  mapDietaryTagsToOptions,
  mapFoodTypesToOptions,
  mapOccasionsToOptions,
  mapMenuListResponse,
  mapVendorMenuDetailToForm,
  resolveMediaUrl,
} from "../api/menuMappers";
import { uploadMenuImage } from "../api/menuUploadApi";
import { hasRequiredMenuItems } from "../utils/menuSaveValidation";
import { allergenOptions as defaultAllergenOptions } from "../menuConstants";
import {
  createEmptyMenuItem,
  getInitialMenuState,
  toAddOnDisplay,
  toImportedMenuItem,
} from "../utils/menuEditorUtils";
import {
  showVendorErrorAlert,
  showVendorSuccessToast,
} from "../../../utils/vendorAlerts";

const emptyFieldErrors = {
  menuTitle: "",
  category: "",
  menuTypes: "",
  selectedOccasions: "",
  basePrice: "",
  minimumGuests: "",
};

const MENU_EDITOR_DRAFT_STORAGE_KEY = "vendor-menu-editor-draft";

function normalizeMenuItemsForEditor(menuItems = []) {
  return menuItems.length
    ? menuItems.map((item, index) => ({
      ...item,
      isSaved: item.isSaved ?? Boolean(item.title?.trim() || item.description?.trim() || item.image),
      isExpanded: item.isExpanded ?? index === 0,
    }))
    : [createEmptyMenuItem()];
}

function getDraftStorageKey(mode, menuId) {
  return `${MENU_EDITOR_DRAFT_STORAGE_KEY}:${mode || "create"}:${menuId || "new"}`;
}

function loadStoredMenuDraft(mode, menuId) {
  if (typeof window === "undefined" || !menuId || mode === "create") {
    return null;
  }

  try {
    const rawValue = window.localStorage.getItem(getDraftStorageKey(mode, menuId));
    if (!rawValue) {
      return null;
    }

    const parsed = JSON.parse(rawValue);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function persistMenuDraft(mode, menuId, payload) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(getDraftStorageKey(mode, menuId), JSON.stringify(payload));
}

function clearStoredMenuDraft(mode, menuId) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(getDraftStorageKey(mode, menuId));
}

function sanitizeDraftFormState(state) {
  return {
    ...state,
    isImportModalOpen: false,
    isAddCategoryModalOpen: false,
    isAddMealTypeModalOpen: false,
    isAddOccasionModalOpen: false,
    isAddAllergenModalOpen: false,
    menuItems: normalizeMenuItemsForEditor(
      (Array.isArray(state?.menuItems) ? state.menuItems : []).map((item, index) => ({
        ...item,
        isExpanded: item?.isExpanded ?? index === 0,
      })),
    ),
  };
}

function mapMenuMutationErrors(errors = []) {
  const fieldMap = {
    name: "menuTitle",
    title: "menuTitle",
    category: "category",
    foodTypes: "menuTypes",
    occasions: "selectedOccasions",
    priceWithTax: "basePrice",
    minimumGuests: "minimumGuests",
  };

  return errors.reduce((accumulator, item) => {
    const targetField = fieldMap[item?.field] || item?.field;

    if (!targetField || !item?.message) {
      return accumulator;
    }

    accumulator[targetField] = accumulator[targetField]
      ? `${accumulator[targetField]} ${item.message}`
      : item.message;

    return accumulator;
  }, {});
}

export function useMenuEditor() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mode = searchParams.get("mode") || "create";
  const menuId = searchParams.get("id") || "";
  const isViewMode = mode === "view";
  const isEditMode = mode === "edit";
  const isDuplicateMode = mode === "duplicate";
  const shouldPersistDraft = !isViewMode && !isEditMode;

  const [formState, setFormState] = useState(getInitialMenuState);
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [menuTypeOptions, setMenuTypeOptions] = useState([]);
  const [occasionOptions, setOccasionOptions] = useState([]);
  const [allergenOptions, setAllergenOptions] = useState(defaultAllergenOptions);
  const [dietaryOptions, setDietaryOptions] = useState([]);
  const [pricingModes, setPricingModes] = useState([]);
  const [availableAddOns, setAvailableAddOns] = useState([]);
  const [existingMenus, setExistingMenus] = useState([]);
  const [fieldErrors, setFieldErrors] = useState(emptyFieldErrors);
  const [menuItemErrors, setMenuItemErrors] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isCancelled = false;

    async function loadPageData() {
      setIsLoading(true);

      try {
        const [bootstrapResult, menusResult, detailResult] = await Promise.all([
          getVendorMenuFormBootstrap(),
          getVendorMenus(),
          menuId ? getVendorMenuDetail(menuId) : Promise.resolve(null),
        ]);

        if (isCancelled) {
          return;
        }

        const nextCategoryOptions = mapCategoriesToOptions(bootstrapResult.categories);
        const nextProductTypeOptions = mapChoiceOptions(bootstrapResult.productTypeChoices);
        const nextMenuTypeOptions = mapFoodTypesToOptions(bootstrapResult.foodTypes);
        const nextOccasionOptions = mapOccasionsToOptions(bootstrapResult.occasions);
        const nextAllergenOptions = mapAllergensToOptions(bootstrapResult.allergens);
        const nextDietaryOptions = mapDietaryTagsToOptions(bootstrapResult.dietaryTags);
        const nextPricingModes = mapChoiceOptions(bootstrapResult.pricingTypeChoices);
        const nextAddOns = (bootstrapResult.vendorAddOns?.edges || [])
          .map((edge) => edge?.node)
          .filter((node) => node && String(node.addOnType || "DEPENDENT").toUpperCase() !== "INDEPENDENT")
          .map(toAddOnDisplay);

        setCategoryOptions(nextCategoryOptions);
        setMenuTypeOptions(nextMenuTypeOptions);
        setOccasionOptions(nextOccasionOptions);
        setAllergenOptions(nextAllergenOptions);
        setDietaryOptions(nextDietaryOptions);
        setPricingModes(nextPricingModes);
        setAvailableAddOns(nextAddOns);
        setExistingMenus(mapMenuListResponse(menusResult));

        if (detailResult?.vendorMenu) {
          const mappedDetail = mapVendorMenuDetailToForm(detailResult.vendorMenu);

          if (mappedDetail) {
            setFormState({
              ...getInitialMenuState(),
              ...mappedDetail,
              menuItems: normalizeMenuItemsForEditor(
                (mappedDetail.menuItems || []).map((item) => ({
                  ...item,
                  isSaved: true,
                  isExpanded: false,
                })),
              ),
              productType:
                mappedDetail.productType ||
                nextProductTypeOptions.find((option) => option.value === "menu")?.value ||
                nextProductTypeOptions[0]?.value ||
                "",
              id: isDuplicateMode ? "" : mappedDetail.id,
              menuTitle: isDuplicateMode
                ? `${mappedDetail.menuTitle} Copy`
                : mappedDetail.menuTitle,
              status: isDuplicateMode ? "draft" : mappedDetail.status,
            });
            return;
          }
        }

        const storedDraft = shouldPersistDraft ? loadStoredMenuDraft(mode, menuId) : null;

        setFormState((current) => {
          const baseState = {
            ...current,
            menuItems: normalizeMenuItemsForEditor(current.menuItems),
            productType:
              current.productType ||
              nextProductTypeOptions.find((option) => option.value === "menu")?.value ||
              nextProductTypeOptions[0]?.value ||
              "",
            pricingMode: current.pricingMode || nextPricingModes[0]?.value || "",
          };

          if (!storedDraft?.formState) {
            return baseState;
          }

          return {
            ...baseState,
            ...sanitizeDraftFormState(storedDraft.formState),
            productType:
              storedDraft.formState.productType ||
              baseState.productType ||
              nextProductTypeOptions.find((option) => option.value === "menu")?.value ||
              nextProductTypeOptions[0]?.value ||
              "",
            pricingMode:
              storedDraft.formState.pricingMode ||
              baseState.pricingMode ||
              nextPricingModes[0]?.value ||
              "",
          };
        });
      } catch (error) {
        if (!isCancelled) {
          await showVendorErrorAlert(
            error.message || i18n.t("vendorMessages.editorUnavailable"),
            i18n.t("vendorMessages.menuUnavailable"),
          );
          navigate("/menu", { replace: true });
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    loadPageData();

    return () => {
      isCancelled = true;
    };
  }, [isDuplicateMode, menuId, mode, navigate, shouldPersistDraft]);

  useEffect(() => {
    if (!shouldPersistDraft || isLoading) {
      return;
    }

    persistMenuDraft(mode, menuId, {
      formState: sanitizeDraftFormState(formState),
    });
  }, [formState, isLoading, menuId, mode, shouldPersistDraft]);

  const filteredAddOns = useMemo(() => {
    const searchValue = formState.addOnSearch.trim().toLowerCase();

    if (!searchValue) {
      return availableAddOns;
    }

    return availableAddOns.filter((item) => {
      const title = item.name || "";
      const categoryName = item.category?.name || "";
      return (
        title.toLowerCase().includes(searchValue) ||
        categoryName.toLowerCase().includes(searchValue)
      );
    });
  }, [availableAddOns, formState.addOnSearch]);

  function setField(field, value) {
    setFieldErrors((current) => ({
      ...current,
      [field]: "",
    }));
    setFormState((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function toggleDay(dayValue) {
    setFormState((current) => ({
      ...current,
      selectedDays: current.selectedDays.includes(dayValue)
        ? current.selectedDays.filter((item) => item !== dayValue)
        : [...current.selectedDays, dayValue],
    }));
  }

  function toggleDietary(tag) {
    setFormState((current) => ({
      ...current,
      selectedDietary: current.selectedDietary.includes(tag)
        ? current.selectedDietary.filter((item) => item !== tag)
        : [...current.selectedDietary, tag],
    }));
  }

  function updateMenuItem(id, field, value) {
    setMenuItemErrors((current) => {
      if (!current[id]?.[field]) {
        return current;
      }

      return {
        ...current,
        [id]: {
          ...current[id],
          [field]: "",
        },
      };
    });

    setFormState((current) => ({
      ...current,
      menuItems: current.menuItems.map((item) =>
        item.id === id
          ? {
            ...item,
            [field]: value,
            isSaved: false,
          }
          : item,
      ),
    }));
  }

  function toggleMenuItemExpanded(id) {
    setFormState((current) => ({
      ...current,
      menuItems: current.menuItems.map((item) =>
        item.id === id
          ? { ...item, isExpanded: !item.isExpanded }
          : item,
      ),
    }));
  }

  function saveMenuItem(id) {
    const targetItem = formState.menuItems.find((item) => item.id === id);

    if (!targetItem) {
      return false;
    }

    const nextErrors = {
      title: targetItem.title?.trim() ? "" : i18n.t("vendorMessages.itemTitleRequired"),
      description: targetItem.description?.trim() ? "" : i18n.t("vendorMessages.itemDescriptionRequired"),
    };

    if (nextErrors.title || nextErrors.description) {
      setMenuItemErrors((current) => ({
        ...current,
        [id]: nextErrors,
      }));
      return false;
    }

    setMenuItemErrors((current) => {
      if (!current[id]) {
        return current;
      }

      return {
        ...current,
        [id]: {
          ...current[id],
          title: "",
          description: "",
        },
      };
    });

    setFormState((current) => ({
      ...current,
      menuItems: current.menuItems.map((item) =>
        item.id === id
          ? {
            ...item,
            isSaved: true,
            isExpanded: false,
          }
          : item,
      ),
    }));

    return true;
  }

  function addMenuItem() {
    const unsavedItem = formState.menuItems.find((item) => !item.isSaved);

    if (unsavedItem) {
      setFormState((current) => ({
        ...current,
        menuItems: current.menuItems.map((item) =>
          item.id === unsavedItem.id
            ? { ...item, isExpanded: true }
            : item,
        ),
      }));
      return false;
    }

    setFormState((current) => ({
      ...current,
      menuItems: [
        ...current.menuItems.map((item) => ({
          ...item,
          isExpanded: false,
        })),
        createEmptyMenuItem(),
      ],
    }));
    return true;
  }

  function moveMenuItem(id, direction) {
    setFormState((current) => {
      const currentIndex = current.menuItems.findIndex((item) => item.id === id);

      if (currentIndex < 0) {
        return current;
      }

      const nextIndex = currentIndex + direction;

      if (nextIndex < 0 || nextIndex >= current.menuItems.length) {
        return current;
      }

      const nextItems = [...current.menuItems];
      const [movedItem] = nextItems.splice(currentIndex, 1);
      nextItems.splice(nextIndex, 0, movedItem);

      return {
        ...current,
        menuItems: nextItems.map((item, index) => ({
          ...item,
          order: index + 1,
          isSaved: false,
        })),
      };
    });
  }
  function removeMenuItem(id) {
    setMenuItemErrors((current) => {
      if (!current[id]) {
        return current;
      }

      const nextErrors = { ...current };
      delete nextErrors[id];
      return nextErrors;
    });

    setFormState((current) => ({
      ...current,
      menuItems:
        current.menuItems.length === 1
          ? current.menuItems
          : current.menuItems.filter((item) => item.id !== id),
    }));
  }

  function toggleAddOn(id) {
    setFormState((current) => ({
      ...current,
      selectedAddOnIds: current.selectedAddOnIds.includes(id)
        ? current.selectedAddOnIds.filter((item) => item !== id)
        : [...current.selectedAddOnIds, id],
    }));
  }

  function handleAddImportedItems(selectedItemsList) {
    const normalizedItems = selectedItemsList.map(toImportedMenuItem);

    setFormState((current) => {
      const isSingleEmpty =
        current.menuItems.length === 1 &&
        !current.menuItems[0].title &&
        !current.menuItems[0].description &&
        !current.menuItems[0].allergens?.length &&
        !current.menuItems[0].image;

      return {
        ...current,
        menuItems: isSingleEmpty
          ? normalizedItems
          : [
            ...current.menuItems.map((item) => ({
              ...item,
              isExpanded: false,
            })),
            ...normalizedItems,
          ],
      };
    });
  }

  async function handleImageUpload(file, onSuccess) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      await showVendorErrorAlert(i18n.t("vendorMessages.imageType"));
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      await showVendorErrorAlert(i18n.t("vendorMessages.image5MB"));
      return;
    }

    try {
      const uploadedAsset = await uploadMenuImage(file);
      onSuccess(uploadedAsset);
      await showVendorSuccessToast(i18n.t("vendorMessages.imageUploaded"));
    } catch (error) {
      await showVendorErrorAlert(error.message || i18n.t("vendorMessages.uploadFailed"));
    }
  }

  async function handleImportMenuItemsRequest(targetMenuId) {
    const result = await getVendorMenuDetail(targetMenuId);
    const menuItems = result?.vendorMenu?.menuItems || [];

    return menuItems.map((item) => ({
      id: item.id,
      title: item.title || "",
      description: item.description || "",
      image: item.coverImage?.fileUrl || item.image?.fileUrl || item.imageUrl || "",
      allergens: item.allergens || [],
    }));
  }

  function validateBeforeSave(status) {
    if (!formState.menuTitle.trim()) {
      setFieldErrors((current) => ({
        ...current,
        menuTitle: i18n.t("vendorMessages.menuTitleRequired"),
      }));
      return i18n.t("vendorMessages.menuTitleRequired");
    }

    if (!formState.category) {
      setFieldErrors((current) => ({
        ...current,
        category: i18n.t("vendorMessages.categoryRequired"),
      }));
      return i18n.t("vendorMessages.categoryRequired");
    }

    if (!formState.menuTypes.length) {
      setFieldErrors((current) => ({
        ...current,
        menuTypes: i18n.t("vendorMessages.foodTypeRequired"),
      }));
      return i18n.t("vendorMessages.foodTypeRequired");
    }

    if (pricingModes.length > 0 && !formState.pricingMode) {
      return i18n.t("vendorMessages.pricingRequired");
    }

    if (!String(formState.basePrice).trim()) {
      setFieldErrors((current) => ({
        ...current,
        basePrice: i18n.t("vendorMessages.basePriceRequired"),
      }));
      return i18n.t("vendorMessages.basePriceRequired");
    }

    if (!String(formState.minimumGuests).trim()) {
      setFieldErrors((current) => ({
        ...current,
        minimumGuests: i18n.t("vendorMessages.guestsRequired"),
      }));
      return i18n.t("vendorMessages.guestsRequired");
    }

    if (!hasRequiredMenuItems(formState.menuItems, status)) {
      return i18n.t("vendorMessages.menuItemRequired");
    }

    return "";
  }

  async function handleSave(statusOverride) {
    if (isSaving) return;
    setFieldErrors(emptyFieldErrors);
    const validationMessage = validateBeforeSave(statusOverride || formState.status || "draft");

    if (validationMessage) {
      await showVendorErrorAlert(validationMessage);
      return;
    }

    try {
      setIsSaving(true);
      const variables = buildSaveVendorMenuVariables({
        ...formState,
        selectedAddOnIds: formState.selectedAddOnIds.filter((id) => availableAddOns.some((item) => item.id === id)),
      }, statusOverride);
      const result = await saveVendorMenu(variables);
      setFieldErrors(emptyFieldErrors);
      clearStoredMenuDraft(mode, menuId);
      await showVendorSuccessToast(i18n.t("vendorMessages.menuSaved"));
      navigate("/menu", { replace: true });
    } catch (error) {
      setFieldErrors((current) => ({
        ...current,
        ...mapMenuMutationErrors(error?.errors),
      }));
      await showVendorErrorAlert(error.message || i18n.t("vendorMessages.saveFailed"));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveDraft() {
    const draftStatus = isEditMode && formState.status ? formState.status : "draft";
    await handleSave(draftStatus);
  }

  async function handlePublish() {
    await handleSave("active");
  }

  function handleCancel() {
    if (shouldPersistDraft) {
      clearStoredMenuDraft(mode, menuId);
    }
    navigate("/menu");
  }

  function handleAddNewCategoryClick() {
    setField("isAddCategoryModalOpen", true);
  }

  async function handleCreateCategory(categoryName) {
    const result = await createVendorCategory(categoryName);
    const nextOption = {
      label: result.instance?.name || categoryName,
      value: result.instance?.id || categoryName,
    };

    setCategoryOptions((currentOptions) => [...currentOptions, nextOption]);
    setFormState((current) => ({
      ...current,
      category: nextOption.value,
      isAddCategoryModalOpen: false,
    }));
    await showVendorSuccessToast(i18n.t("vendorMessages.categoryCreated"));
  }

  async function handleEditCategory(id, newName) {
    const result = await createVendorCategory({ id, name: newName });
    const updatedOption = {
      label: result.instance?.name || newName,
      value: result.instance?.id || id,
    };

    setCategoryOptions((currentOptions) =>
      currentOptions.map((opt) => (opt.value === id ? updatedOption : opt)),
    );
    setFormState((current) => ({
      ...current,
      category: current.category === id ? updatedOption.value : current.category,
    }));
    await showVendorSuccessToast(i18n.t("vendorMessages.categoryUpdated"));
  }

  function handleAddMealTypeClick() {
    setField("isAddMealTypeModalOpen", true);
  }

  async function handleCreateMealType(mealTypeName) {
    const result = await createFoodType(mealTypeName);
    const nextOption = {
      label: result.instance?.name || mealTypeName,
      value: result.instance?.id || result.instance?.slug || mealTypeName,
    };

    setMenuTypeOptions((currentOptions) => [...currentOptions, nextOption]);
    setFormState((current) => ({
      ...current,
      menuTypes: current.menuTypes.includes(nextOption.value)
        ? current.menuTypes
        : [...current.menuTypes, nextOption.value],
      isAddMealTypeModalOpen: false,
    }));
    await showVendorSuccessToast(i18n.t("vendorMessages.foodCreated"));
  }

  async function handleEditMealType(id, newName) {
    const result = await createFoodType({ id, name: newName });
    const updatedOption = {
      label: result.instance?.name || newName,
      value: result.instance?.id || result.instance?.slug || id,
    };

    setMenuTypeOptions((currentOptions) =>
      currentOptions.map((opt) => (opt.value === id ? updatedOption : opt)),
    );
    setFormState((current) => ({
      ...current,
      menuTypes: current.menuTypes.map((val) => (val === id ? updatedOption.value : val)),
    }));
    await showVendorSuccessToast(i18n.t("vendorMessages.foodUpdated"));
  }

  function handleAddOccasionClick() {
    setField("isAddOccasionModalOpen", true);
  }

  async function handleCreateOccasion(occasionName) {
    const result = await createOccasion(occasionName);
    const nextOption = {
      label: result.instance?.name || occasionName,
      value: result.instance?.id || result.instance?.slug || occasionName,
    };

    setOccasionOptions((currentOptions) => [...currentOptions, nextOption]);
    setFormState((current) => ({
      ...current,
      selectedOccasions: current.selectedOccasions.includes(nextOption.value)
        ? current.selectedOccasions
        : [...current.selectedOccasions, nextOption.value],
      isAddOccasionModalOpen: false,
    }));
    await showVendorSuccessToast(i18n.t("vendorMessages.occasionCreated"));
  }

  async function handleEditOccasion(id, newName) {
    const result = await createOccasion({ id, name: newName });
    const updatedOption = {
      label: result.instance?.name || newName,
      value: result.instance?.id || result.instance?.slug || id,
    };

    setOccasionOptions((currentOptions) =>
      currentOptions.map((opt) => (opt.value === id ? updatedOption : opt)),
    );
    setFormState((current) => ({
      ...current,
      selectedOccasions: current.selectedOccasions.map((val) =>
        val === id ? updatedOption.value : val,
      ),
    }));
    await showVendorSuccessToast(i18n.t("vendorMessages.occasionUpdated"));
  }

  async function handleDeleteCategory(id) {
    const result = await deleteVendorCategory(id);
    setCategoryOptions((currentOptions) =>
      currentOptions.filter((opt) => opt.value !== id),
    );
    setFormState((current) => ({
      ...current,
      category: current.category === id ? "" : current.category,
    }));
    await showVendorSuccessToast(i18n.t("vendorMessages.categoryDeleted"));
  }

  async function handleDeleteMealType(id) {
    const result = await deleteFoodType(id);
    setMenuTypeOptions((currentOptions) =>
      currentOptions.filter((opt) => opt.value !== id),
    );
    setFormState((current) => ({
      ...current,
      menuTypes: current.menuTypes.filter((val) => val !== id),
    }));
    await showVendorSuccessToast(i18n.t("vendorMessages.foodDeleted"));
  }

  async function handleDeleteOccasion(id) {
    const result = await deleteOccasion(id);
    setOccasionOptions((currentOptions) =>
      currentOptions.filter((opt) => opt.value !== id),
    );
    setFormState((current) => ({
      ...current,
      selectedOccasions: current.selectedOccasions.filter((val) => val !== id),
    }));
    await showVendorSuccessToast(i18n.t("vendorMessages.occasionDeleted"));
  }

  const menuItemsForDisplay = formState.menuItems.map((item) => ({
    ...item,
    image: resolveMediaUrl(item.image),
  }));

  return {
    categoryOptions,
    existingMenus,
    fieldErrors,
    allergenOptions,
    dietaryOptions,
    filteredAddOns,
    formState,
    isDuplicateMode,
    isEditMode,
    isLoading,
    isSaving,
    isViewMode,
    menuTypeOptions,
    mode,
    pricingModes,
    menuItemsForDisplay,
    occasionOptions,
    resolveMediaUrl,
    actions: {
      addMenuItem,
      saveMenuItem,
      handleAddImportedItems,
      handleAddMealTypeClick,
      handleAddOccasionClick,
      handleAddNewCategoryClick,
      handleCancel,
      handleCreateCategory,
      handleCreateMealType,
      handleCreateOccasion,
      handleDeleteCategory,
      handleDeleteMealType,
      handleDeleteOccasion,
      handleEditCategory,
      handleEditMealType,
      handleEditOccasion,
      handleImageUpload,
      handleImportMenuItemsRequest,
      handlePublish,
      handleSaveDraft,
      moveMenuItem,
      removeMenuItem,
      setField,
      setFormState,
      toggleMenuItemExpanded,
      toggleAddOn,
      toggleDay,
      toggleDietary,
      updateMenuItem,
    },
    menuItemErrors,
  };
}
