import { occasionIds, productOccasionInput } from "../utils/productOccasions.js";
import { formatMoney } from "../../../utils/formatMoney.js";
import { independentAddOnsEnabled, isIndependentAddOn, standaloneInput } from "../utils/addOnTypes";
import {
  formatChoiceLabel,
  pricingTypeLabelMap,
  statusLabelMap,
} from "../menuConstants";

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeString(value) {
  return value == null ? "" : String(value);
}

function resolveIconUrl(value) {
  const url = normalizeString(value).trim();
  if (!url || /^(?:data:|blob:)/i.test(url)) return url;

  const apiUrl = import.meta.env.VITE_GRAPHQL_API_URL ?? import.meta.env.VITE_GRAPHQL_URL ?? "https://api.gocatering.no/graphql/";
  const parsedUrl = new URL(url, apiUrl);
  return parsedUrl.pathname.startsWith("/media/")
    ? new URL(`${parsedUrl.pathname}${parsedUrl.search}`, apiUrl).toString()
    : parsedUrl.toString();
}

function parseDecimalStringOrNull(value) {
  const trimmedValue = normalizeString(value).trim();

  if (!trimmedValue) {
    return null;
  }

  const normalized = trimmedValue.replace(/,/g, "").replace(/[^\d.-]/g, "");
  return normalized || null;
}

function parseDecimalNumberOrNull(value) {
  const normalized = parseDecimalStringOrNull(value);

  if (normalized == null) {
    return null;
  }

  const nextValue = Number(normalized);
  return Number.isFinite(nextValue) ? nextValue : null;
}

function formatDecimalStringOrNull(value, digits = 2) {
  const normalizedNumber = parseDecimalNumberOrNull(value);

  if (normalizedNumber == null) {
    return null;
  }

  return normalizedNumber.toFixed(digits);
}

function parseIntegerOrNull(value) {
  const trimmedValue = normalizeString(value).trim();

  if (!trimmedValue) {
    return null;
  }

  const normalized = trimmedValue.replace(/[^\d-]/g, "");
  return normalized ? Number(normalized) : null;
}

function getEdgeNodes(connection) {
  return safeArray(connection?.edges).map((edge) => edge?.node).filter(Boolean);
}

function getCategoryItems(categoriesValue) {
  if (Array.isArray(categoriesValue)) {
    return categoriesValue;
  }

  return getEdgeNodes(categoriesValue);
}

function getCategoryNames(categoriesValue, fallbackCategory = null) {
  const names = getCategoryItems(categoriesValue)
    .map((category) => category?.name || "")
    .filter(Boolean);

  if (names.length) {
    return names;
  }

  if (fallbackCategory?.name) {
    return [fallbackCategory.name];
  }

  return [];
}

function getCategoryIds(categoriesValue, fallbackCategory = null) {
  const ids = getCategoryItems(categoriesValue)
    .map((category) => category?.id || category?.slug || "")
    .filter(Boolean);

  if (ids.length) {
    return ids;
  }

  if (fallbackCategory?.id || fallbackCategory?.slug) {
    return [fallbackCategory.id || fallbackCategory.slug];
  }

  return [];
}

export function resolveMediaUrl(media) {
  if (!media) {
    return "";
  }

  const mediaUrl = typeof media === "string" ? media : media.fileUrl || media.imageUrl || "";
  const url = normalizeString(mediaUrl).trim();

  if (!url || /^(?:data:|blob:)/i.test(url)) {
    return url;
  }

  const apiUrl = import.meta.env.VITE_GRAPHQL_API_URL ?? import.meta.env.VITE_GRAPHQL_URL ?? "https://api.gocatering.no/graphql/";
  return new URL(url, apiUrl).toString();
}

export function normalizeUploadedAsset(asset) {
  if (!asset) {
    return null;
  }

  return {
    fileId: asset.fileId,
    fileUrl: asset.fileUrl,
  };
}

export function mapChoiceOptions(choices = []) {
  return safeArray(choices).map((choice) => ({
    label: formatChoiceLabel(choice),
    value: choice,
  }));
}

export function mapFoodTypesToOptions(foodTypes = []) {
  return safeArray(foodTypes).map((foodType) => ({
    label: foodType.name || formatChoiceLabel(foodType.slug || ""),
    value: foodType.id || foodType.slug,
    iconUrl: resolveIconUrl(foodType.iconUrl),
  }));
}

export function mapOccasionsToOptions(occasions = []) {
  return safeArray(occasions).map((occasion) => ({
    label: occasion.name || formatChoiceLabel(occasion.slug || ""),
    value: occasion.id || occasion.slug,
    iconUrl: resolveIconUrl(occasion.iconUrl),
  }));
}

export function mapAllergensToOptions(allergens = []) {
  return safeArray(allergens).map((allergen) => ({
    label: allergen.name || formatChoiceLabel(allergen.slug || ""),
    value: allergen.id || allergen.slug,
  }));
}

export function mapDietaryTagsToOptions(dietaryTags = []) {
  return safeArray(dietaryTags)
    .filter((tag) => tag?.id || tag?.slug || tag?.name)
    .map((tag) => ({
      label: tag.name || formatChoiceLabel(tag.slug || ""),
      value: tag.id || tag.slug || tag.name,
    }));
}

function mapSelectedDietaryValues(dietaryTags = []) {
  return safeArray(dietaryTags)
    .map((tag) => {
      if (typeof tag === "string") {
        return tag;
      }

      return tag?.id || tag?.slug || tag?.name || "";
    })
    .filter(Boolean);
}

function formatDietaryTagNames(dietaryTags = []) {
  return safeArray(dietaryTags)
    .map((tag) => {
      if (typeof tag === "string") {
        return tag;
      }

      return tag?.name || formatChoiceLabel(tag?.slug || "");
    })
    .filter(Boolean)
    .join(", ");
}

export function mapCategoriesToOptions(categoriesConnection) {
  return getCategoryItems(categoriesConnection)
    .map((category) => ({
      label: category.name,
      value: category.id || category.slug,
    }));
}

export function mapVendorAddOnNodeToCard(node) {
  const formattedPrice = node.priceWithTax ? formatMoney(node.priceWithTax) : "";
  const categoryNames = getCategoryNames(node.categories, node.category);
  const categorySummary = categoryNames.join(", ");

  return {
    id: node.id,
    title: node.name,
    description: categorySummary || "Optional add-on",
    price: formattedPrice,
    meta: formatDietaryTagNames(node.dietaryTags) || "Available add-on",
    image: node.coverImage?.fileUrl || "",
    status: statusLabelMap[node.menuStatus] || formatChoiceLabel(node.menuStatus || "active"),
    badge: isIndependentAddOn(node) ? "Frittst\u00e5ende produkt" : categoryNames[0] || "Add-on",
    tone: node.menuStatus || "active",
    isAddOn: true,
    isApiManaged: true,
    rawAddon: node,
  };
}

function formatMenuPrice(node) {
  if (!node?.priceWithTax) {
    return "";
  }

  const pricingLabel = pricingTypeLabelMap[node.pricingType];
  const basePrice = formatMoney(node.priceWithTax);

  if (pricingLabel) {
    return `${basePrice} (${pricingLabel})`;
  }

  return basePrice;
}

export function mapVendorMenuNodeToCard(node) {
  return {
    id: node.id,
    title: node.title || node.name,
    description: node.description || "No description provided.",
    price: formatMenuPrice(node),
    meta: node.minimumGuests ? `Minimum ${node.minimumGuests} guests` : "Flexible guest count",
    image: node.coverImage?.fileUrl || "",
    status: statusLabelMap[node.menuStatus] || formatChoiceLabel(node.menuStatus || "draft"),
    badge: node.category?.name || node.menuType || "Menu",
    tone: node.menuStatus || "draft",
    categoryId: node.category?.id || "",
    category: node.category?.name || "",
    menuType: node.menuType || "",
    pricingType: node.pricingType || "",
    basePrice: node.priceWithTax || "",
    minimumGuests: node.minimumGuests ? String(node.minimumGuests) : "",
    updatedOn: node.updatedOn || node.createdOn || "",
    createdOn: node.createdOn || "",
    isApiManaged: true,
    rawMenu: node,
  };
}

export function mapMenuListResponse(data) {
  return getEdgeNodes(data?.vendorMenus).map(mapVendorMenuNodeToCard);
}

export function mapVendorAddOnDetailToForm(addOn) {
  if (!addOn) {
    return null;
  }

  const coverImage = addOn.coverImage
    ? normalizeUploadedAsset({
        fileId: addOn.coverImage.fileId,
        fileUrl: addOn.coverImage.fileUrl,
      })
    : null;

  return {
    id: addOn.id,
    addOnType: isIndependentAddOn(addOn) ? "INDEPENDENT" : "DEPENDENT",
    pricingType: isIndependentAddOn(addOn) ? "per-person" : addOn.pricingType || "fixed",
    minimumGuests: String(addOn.minimumGuests || 1),
    minimumQuantity: String(addOn.minimumQuantity || 1),
    allergens: safeArray(addOn.allergens).map((item) => item.id).filter(Boolean),
    selectedOccasions: occasionIds(addOn.occasions),
    addOnName: addOn.name || "",
    description: addOn.description || "",
    price: addOn.priceWithTax ? String(addOn.priceWithTax) : "",
    categories: [],
    customCategory: "",
    image: coverImage,
    mealTypes: safeArray(addOn.foodTypes)
      .map((foodType) => foodType?.id || foodType?.slug || "")
      .filter(Boolean),
    selectedDietary: mapSelectedDietaryValues(addOn.dietaryTags),
    availableImmediately: addOn.menuStatus === "active",
    status: addOn.menuStatus || "draft",
  };
}

export function mapVendorMenuDetailToForm(menu) {
  if (!menu) {
    return null;
  }

  const coverImage = menu.coverImage
    ? normalizeUploadedAsset({
        fileId: menu.coverImage.fileId,
        fileUrl: menu.coverImage.fileUrl,
      })
    : null;

  const galleryImages = getEdgeNodes(menu.attachments)
    .filter((attachment) => !attachment.isCover)
    .map((attachment) =>
      normalizeUploadedAsset({
        fileId: attachment.fileId,
        fileUrl: attachment.fileUrl,
      }),
    );

  const optionalAddOns = safeArray(menu.optionalAddOns);
  const selectedAddOnIds = optionalAddOns.flatMap((addOn) => {
    if (Array.isArray(addOn?.options) && addOn.options.length) {
      return addOn.options.map((option) => option.id).filter(Boolean);
    }

    return addOn?.id ? [addOn.id] : [];
  });

  return {
    id: menu.id,
    menuTitle: menu.title || menu.name || "",
    description: menu.description || "",
    category: menu.category?.id || "",
    productType: menu.menuType || "",
    menuTypes: safeArray(menu.foodTypes)
      .map((foodType) => foodType?.id || foodType?.slug || "")
      .filter(Boolean),
    selectedOccasions: safeArray(menu.occasions)
      .map((occasion) => occasion?.id || occasion?.slug || "")
      .filter(Boolean),
    coverImage,
    galleryImages,
    selectedDays: safeArray(menu.availableDays),
    leadTime: menu.minLeadTimeHours ? String(menu.minLeadTimeHours) : "24",
    blackoutDate: safeArray(menu.blackoutDates)[0] || "",
    selectedDietary: mapSelectedDietaryValues(menu.dietaryTags),
    customDietary: menu.customDietary || "",
    pricingMode: menu.pricingType || "",
    basePrice: menu.priceWithTax || "",
    minimumGuests: menu.minimumGuests ? String(menu.minimumGuests) : "",
    menuItems: safeArray(menu.menuItems)
      .map((item, index) => ({ item, index }))
      .sort((left, right) => {
        const leftOrder = Number(left.item?.order ?? left.item?.sortOrder ?? left.index + 1);
        const rightOrder = Number(right.item?.order ?? right.item?.sortOrder ?? right.index + 1);
        return leftOrder - rightOrder;
      })
      .map(({ item, index }) => ({
      id: item.id || `menu-item-${index + 1}`,
      order: Number(item.order ?? item.sortOrder ?? index + 1),
      title: item.title || "",
      description: item.description || "",
      allergens: safeArray(item.allergens)
        .map((allergen) => {
          if (typeof allergen === "string") {
            return allergen;
          }

          return allergen?.id || allergen?.slug || "";
        })
        .filter(Boolean),
      image: item.coverImage?.fileUrl || item.image?.fileUrl || item.imageUrl
        ? normalizeUploadedAsset({
            fileId: item.coverImage?.fileId || item.image?.fileId || item.fileId,
            fileUrl: item.coverImage?.fileUrl || item.image?.fileUrl || item.imageUrl,
          })
        : null,
    })),
    selectedAddOnIds,
    status: menu.menuStatus || "draft",
    hasAvailabilityWindow: Boolean(menu.isAvailabilityWindowEnabled),
    availabilityStart: menu.availableFrom || "",
    availabilityEnd: menu.availableUntil || "",
  };
}

export function buildSaveVendorMenuVariables(formState, statusOverride, options = {}) {
  const includeAllergens = options.includeAllergens !== false;
  const selectedStatus = statusOverride || formState.status || "draft";
  const input = {
    ...(formState.id ? { id: formState.id } : {}),
    name: formState.menuTitle.trim(),
    title: formState.menuTitle.trim(),
    description: formState.description.trim(),
    category: formState.category,
    menuType: formState.productType,
    foodTypes: safeArray(formState.menuTypes).filter(Boolean),
    occasions: safeArray(formState.selectedOccasions).filter(Boolean),
    priceWithTax: formatDecimalStringOrNull(formState.basePrice),
    pricingType: formState.pricingMode,
    minimumGuests: parseIntegerOrNull(formState.minimumGuests),
    menuStatus: selectedStatus,
    dietaryTags: safeArray(formState.selectedDietary),
    customDietary: formState.customDietary?.trim() || "",
  };

  if (formState.coverImage?.fileUrl) {
    input.coverImageUrl = formState.coverImage.fileUrl;
    input.coverImageFileId = formState.coverImage.fileId;
  }

  const attachments = safeArray(formState.galleryImages)
    .filter((asset) => asset?.fileUrl && asset?.fileId)
    .map((asset) => ({
      fileUrl: asset.fileUrl,
      fileId: asset.fileId,
      isCover: false,
    }));

  const menuItems = safeArray(formState.menuItems)
    .filter((item) => item.title?.trim())
    .map((item, index) => {
      const nextItem = {
        title: item.title.trim(),
        description: item.description?.trim() || "",
        order: index + 1,
      };

      const itemAllergens = safeArray(item.allergens)
        .map((allergen) => String(allergen || "").trim())
        .filter(Boolean);

      if (includeAllergens && itemAllergens.length) {
        nextItem.allergens = itemAllergens;
      }

      if (item.image?.fileUrl) {
        nextItem.coverImageUrl = item.image.fileUrl;
        nextItem.coverImageFileId = item.image.fileId;
      }

      return nextItem;
    });

  return {
    input,
    ingredients: [],
    attachments,
    menuItems,
    optionalAddOnIds: safeArray(formState.selectedAddOnIds),
  };
}

export function buildSaveVendorAddOnVariables(formState) {
  if (isIndependentAddOn(formState) && !independentAddOnsEnabled) {
    throw new Error("Independent add-ons require the backend update before they can be saved.");
  }
  const selectedStatus = formState.availableImmediately ? "active" : formState.status || "draft";
  const attachments = formState.image?.fileUrl
    ? [
        {
          fileUrl: formState.image.fileUrl,
          fileId: formState.image.fileId,
          isCover: true,
        },
      ]
    : [];

  return {
    input: {
      ...(formState.id ? { id: formState.id } : {}),
      ...(independentAddOnsEnabled ? { ...standaloneInput(formState), ...productOccasionInput(formState) } : {}),
      name: formState.addOnName.trim(),
      description: formState.description?.trim() || "",
      categories: [],
      priceWithTax: formatDecimalStringOrNull(formState.price),
      menuStatus: selectedStatus,
      dietaryTags: safeArray(formState.selectedDietary),
      customDietary: "",
      availableDays: [],
      foodTypes: safeArray(formState.mealTypes).filter(Boolean),
      ...(formState.image?.fileUrl
        ? {
            coverImageUrl: formState.image.fileUrl,
            coverImageFileId: formState.image.fileId,
          }
        : {}),
    },
    attachments,
  };
}
