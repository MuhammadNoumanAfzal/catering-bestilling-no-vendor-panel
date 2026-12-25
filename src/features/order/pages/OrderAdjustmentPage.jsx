import { formatMoney, parseMoney } from "../../../utils/formatMoney.js";
import i18n from "../../../i18n";
import { AlertTriangle, ChevronLeft, ChevronRight, Minus, Plus, Search, UtensilsCrossed } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { showOrderStatusUpdated, showVendorErrorAlert, showVendorSuccessToast } from "../../../utils/vendorAlerts";
import {
  createVendorOrderAdjustment,
  getVendorOrderDetail,
  searchVendorAdjustmentItems,
} from "../api/orderApi";
import { mapVendorOrderDetail, normalizeBackendStatus } from "../api/orderMappers";
import { savePendingAdjustment } from "../utils/pendingAdjustments";
import { uniqueMenuItems } from "../utils/menuItems.js";
import { getVendorMenuDetail, getVendorMenus } from "../../menu/api/menuApi";
import { resolveMediaUrl } from "../../menu/api/menuMappers";
import VendorPageLoadingState from "../../../components/shared/VendorPageLoadingState";

const REASON_OPTIONS = [
  "Item unavailable",
  "Need item replacement",
];

const REASON_ENUM_MAP = {
  "Item unavailable": "ITEM_UNAVAILABLE",
  "Need item replacement": "OTHER",
};

function createIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `adj-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function extractDatabaseId(id) {
  if (!id) return null;
  const strId = String(id).trim();

  try {
    let base64 = strId;
    while (base64.length % 4 !== 0) {
      base64 += "=";
    }
    const decoded = atob(base64);
    if (decoded.includes(":")) {
      const parts = decoded.split(":");
      return parts[parts.length - 1];
    }
  } catch {
    // Ignore error and return original id
  }

  return strId;
}

function mapErrorsByField(errors) {
  if (!Array.isArray(errors)) {
    return {};
  }

  return errors.reduce((accumulator, error) => {
    if (error?.field && error?.message && !accumulator[error.field]) {
      accumulator[error.field] = error.message;
    }

    return accumulator;
  }, {});
}

function parseCurrencyValue(value) {
  return parseMoney(value);
}

const formatCurrency = formatMoney;

function normalizeLookupKey(value) {
  return normalizeString(value).trim().toLowerCase();
}

function normalizeString(value) {
  return value == null ? "" : String(value);
}

function canAdjustOrder(status) {
  const normalizedStatus = normalizeBackendStatus(status);
  return normalizedStatus !== "Delivered" && normalizedStatus !== "Canceled";
}

function hasOpenAdjustmentRequest(adjustment) {
  const normalizedStatus = `${adjustment?.status ?? ""}`.trim().toUpperCase();
  if (!normalizedStatus) {
    return false;
  }

  return !["APPROVED", "REJECTED", "DECLINED", "CANCELED", "CANCELLED", "DELIVERED"].includes(
    normalizedStatus,
  );
}

function buildRemovableItems(orderDetail) {
  const orderItems = Array.isArray(orderDetail?.raw?.items) ? orderDetail.raw.items : [];
  const carts = Array.isArray(orderDetail?.raw?.orderCarts) ? orderDetail.raw.orderCarts : [];

  if (orderItems.length > 0) {
    return orderItems.map((item, index) => {
      const product = item?.product || {};
      const selectedAddons = Array.isArray(item?.selectedAddons) ? item.selectedAddons : [];
      const addonsLabel = selectedAddons
        .map((addon) => addon?.name || addon?.title || "")
        .filter(Boolean)
        .join(", ");

      return {
        id: item?.id || product?.id || `order-item-${index}`,
        itemId: item?.id || null,
        productId: item?.productId || product?.id || null,
        name: item?.productName || product?.name || item?.name || i18n.t("orders.detail.item"),
        quantity: Number(item?.quantity ?? 0) || 0,
        totalPrice: parseCurrencyValue(item?.lineTotal ?? item?.lineSubtotal ?? item?.unitPrice),
        image: resolveMediaUrl(product?.coverImage || product?.image || product?.imageUrl || ""),
        description: product?.description || item?.description || addonsLabel,
        menuItems: uniqueMenuItems(product?.menuItems),
      };
    });
  }

  return carts.map((cart, index) => {
    const item = cart?.item || {};

    return {
      id: cart?.id || item?.id || `cart-${index}`,
      itemId: cart?.id || item?.id || null,
      productId: item?.id || null,
      name: item?.title || item?.name || i18n.t("orders.detail.item"),
      quantity: Number(cart?.quantity ?? 0) || 0,
      totalPrice: parseCurrencyValue(cart?.totalPriceWithTax ?? cart?.priceWithTax),
      image: resolveMediaUrl(item?.coverImage || item?.image || item?.imageUrl || ""),
      description: item?.description || "",
      menuItems: uniqueMenuItems(item?.menuItems),
    };
  });
}

export default function OrderAdjustmentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { orderId } = useParams();
  const decodedOrderId = useMemo(() => decodeURIComponent(orderId || ""), [orderId]);
  const [orderDetail, setOrderDetail] = useState(null);
  const [ineligibilityReason, setIneligibilityReason] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const [reason, setReason] = useState("");
  const [isReasonDropdownOpen, setIsReasonDropdownOpen] = useState(false);
  const [modifiedItemIds, setModifiedItemIds] = useState([]);
  const [modifiedItemQuantities, setModifiedItemQuantities] = useState({});
  const [requestedMenuItemChanges, setRequestedMenuItemChanges] = useState({});
  const [activeReplacementKey, setActiveReplacementKey] = useState("");
  const [pendingReplacementItem, setPendingReplacementItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const [expandAllSuggestions, setExpandAllSuggestions] = useState(false);
  const replacementSectionRef = useRef(null);
  const [menuSuggestionsError, setMenuSuggestionsError] = useState(false);
  const [menuSuggestionsLoading, setMenuSuggestionsLoading] = useState(true);
  const [suggestedList, setSuggestedList] = useState([]);
  const [availableSuggestions, setAvailableSuggestions] = useState([]);
  const [vendorMenuItemSuggestions, setVendorMenuItemSuggestions] = useState([]);
  const [vendorMenuImageLookup, setVendorMenuImageLookup] = useState({});
  const [additionalDetails, setAdditionalDetails] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuggestionLoading, setIsSuggestionLoading] = useState(false);

  useEffect(() => {
    let isCancelled = false;

    async function loadOrderDetail() {
      setIsLoading(true);
      setIneligibilityReason("");

      try {
        const result = await getVendorOrderDetail(decodedOrderId);
        if (isCancelled) {
          return;
        }

        const mappedOrder = mapVendorOrderDetail(result, decodedOrderId);
        if (mappedOrder?.raw?.canAdjust !== true) {
          setIneligibilityReason(mappedOrder?.raw?.adjustmentIneligibilityReason || t("orders.adjustment.noAdjustableItems", { defaultValue: "Order adjustment is only available for menus that contain sub-items." }));
          return;
        }
        if (!canAdjustOrder(mappedOrder?.status)) {
          await showVendorErrorAlert(
            t("orders.adjustment.onlyBeforeDelivered", { defaultValue: "Order adjustment is only available before an order is delivered or canceled." }),
            t("orders.detail.adjustmentUnavailable", { defaultValue: "Adjustment unavailable" }),
          );
          navigate(`/orders/${encodeURIComponent(decodedOrderId)}`);
          return;
        }

        const hasPendingCustomerModification =
          `${mappedOrder?.raw?.pendingModificationRequest?.status ?? ""}`.trim().toUpperCase() === "PENDING";
        const existingAdjustment = Array.isArray(mappedOrder?.adjustments)
          ? mappedOrder.adjustments[0]
          : null;

        if (hasPendingCustomerModification || hasOpenAdjustmentRequest(existingAdjustment)) {
          await showVendorErrorAlert(
            hasPendingCustomerModification
              ? t("orders.adjustment.customerPending", { defaultValue: "A customer modification request is already pending for this order. Please resolve it from the order details page first." })
              : t("orders.adjustment.vendorPending", { defaultValue: "A vendor adjustment is already pending for this order. Please wait for the customer to respond from the order details page." }),
            t("orders.detail.adjustmentUnavailable", { defaultValue: "Adjustment unavailable" }),
          );
          navigate(`/orders/${encodeURIComponent(decodedOrderId)}`);
          return;
        }

        setOrderDetail(mappedOrder);
        setModifiedItemIds([]);
        setSuggestedList([]);
      } catch (error) {
        if (!isCancelled) {
          await showVendorErrorAlert(
            error instanceof Error ? error.message : t("orders.detail.unableLoadDetails", { defaultValue: "Unable to load the order details." }),
          );
          setOrderDetail(null);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    if (decodedOrderId) {
      loadOrderDetail();
    }

    return () => {
      isCancelled = true;
    };
  }, [decodedOrderId]);

  useEffect(() => {
    let isCancelled = false;

    async function loadMenus() {
      const menus = [];
      let after;
      const cursors = new Set();
      do {
        const result = await getVendorMenus(after ? { after } : {});
        const connection = result?.vendorMenus;
        if (!Array.isArray(connection?.edges)) throw new Error("Invalid menu list");
        menus.push(...connection.edges.map(edge => edge?.node).filter(Boolean));
        if (!connection.pageInfo?.hasNextPage) break;
        after = connection.pageInfo.endCursor;
        if (!after || cursors.has(after)) throw new Error("Incomplete menu list");
        cursors.add(after);
      } while (!isCancelled);
      const details = await Promise.allSettled(menus.map(menu => getVendorMenuDetail(menu.id)));
      return { menus: menus.map((menu, index) => ({ ...menu, ...details[index].value?.vendorMenu })), incomplete: details.some(result => result.status === "rejected" || !result.value?.vendorMenu) };
    }
    loadMenus()
      .then(({ menus, incomplete }) => {
        if (isCancelled) return;
        setMenuSuggestionsError(incomplete);
        const imageLookup = menus.reduce((lookup, menu) => {
          const image = resolveMediaUrl(menu.coverImage || menu.image || menu.imageUrl || "");

          if (!image) {
            return lookup;
          }

          [menu.id, menu.name, menu.title]
            .map(normalizeLookupKey)
            .filter(Boolean)
            .forEach((key) => {
              lookup[key] = image;
            });

          return lookup;
        }, {});
        const includedDishes = menus.flatMap((menu) =>
          (Array.isArray(menu.menuItems) ? menu.menuItems : [])
            .filter((item) => item?.title || item?.name)
            .map((item) => ({
              id: `included-dish-${menu.id}-${item.id || item.title}`,
              name: item.title || item.name,
              description: item.description || "",
              sourceMenuName: menu.title || menu.name || i18n.t("orders.adjustment.fromYourMenu"),
              sourceMenuId: menu.id,
              menuItemId: item.id,
              image: resolveMediaUrl(
                item.coverImage || item.image || item.imageUrl || menu.coverImage || "",
              ),
              isMenuItemSuggestion: true,
              price: 0,
            })),
        );
        setVendorMenuImageLookup(imageLookup);
        setVendorMenuItemSuggestions(includedDishes);
      })
      .catch(() => {
        if (!isCancelled) { setVendorMenuItemSuggestions([]); setMenuSuggestionsError(true); }
      }).finally(() => { if (!isCancelled) setMenuSuggestionsLoading(false); });

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function loadSuggestions() {
      const query = searchTerm.trim();

      if (!query && !showAllSuggestions) {
        setAvailableSuggestions([]);
        setIsSuggestionLoading(false);
        return;
      }

      setIsSuggestionLoading(true);

      try {
        const items = query ? await searchVendorAdjustmentItems({ search: query, first: 10 }) : [];
        if (!isCancelled) {
          const matchingIncludedDishes = vendorMenuItemSuggestions.filter((item) =>
            `${item.name} ${item.description} ${item.sourceMenuName}`.toLowerCase().includes(query.toLowerCase()),
          );
          const itemsWithFallbackImages = items.map((item) => ({
            ...item,
            image:
              item.image ||
              vendorMenuImageLookup[normalizeLookupKey(item.backendId || item.id)] ||
              vendorMenuImageLookup[normalizeLookupKey(item.name)],
          }));
          setAvailableSuggestions([...matchingIncludedDishes, ...itemsWithFallbackImages]);
        }
      } catch {
        if (!isCancelled) {
          setAvailableSuggestions(
            vendorMenuItemSuggestions.filter((item) =>
              `${item.name} ${item.description} ${item.sourceMenuName}`.toLowerCase().includes(query.toLowerCase()),
            ),
          );
        }
      } finally {
        if (!isCancelled) {
          setIsSuggestionLoading(false);
        }
      }
    }

    const timeoutId = setTimeout(loadSuggestions, 250);

    return () => {
      isCancelled = true;
      clearTimeout(timeoutId);
    };
  }, [searchTerm, showAllSuggestions, vendorMenuImageLookup, vendorMenuItemSuggestions]);

  useEffect(() => {
    if (!activeReplacementKey || !pendingReplacementItem) {
      return;
    }

    setRequestedMenuItemChanges((current) => {
      if (!current[activeReplacementKey]) {
        return current;
      }

      return {
        ...current,
        [activeReplacementKey]: {
          ...current[activeReplacementKey],
          replacement: pendingReplacementItem,
        },
      };
    });
    setPendingReplacementItem(null);
  }, [activeReplacementKey, pendingReplacementItem]);

  const removableItems = useMemo(() => buildRemovableItems(orderDetail), [orderDetail]);

  const modifiedItems = useMemo(
    () =>
      removableItems
        .filter((item) => modifiedItemIds.includes(item.id))
        .map((item) => ({
          ...item,
          adjustmentQuantity: Math.min(
            item.quantity,
            Math.max(1, Number(modifiedItemQuantities[item.id] || item.quantity)),
          ),
        })),
    [modifiedItemIds, modifiedItemQuantities, removableItems],
  );

  const oldTotal = useMemo(() => {
    const totalLine = orderDetail?.financialSummary?.find(
      (item) => normalizeString(item.label).toLowerCase() === "total",
    );

    return parseCurrencyValue(totalLine?.value);
  }, [orderDetail]);

  const removedCost = useMemo(
    () =>
      modifiedItems.reduce(
        (sum, item) => sum + item.totalPrice * (item.adjustmentQuantity / Math.max(1, item.quantity)),
        0,
      ),
    [modifiedItems],
  );

  const addedCost = useMemo(
    () => suggestedList
      .filter((item) => !item.isCustomAlternative && !item.isMenuItemSuggestion)
      .reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0),
    [suggestedList],
  );

  const newTotal = useMemo(
    () => Math.max(0, oldTotal - removedCost + addedCost),
    [addedCost, oldTotal, removedCost],
  );

  const hasPricingChanges = useMemo(
    () =>
      modifiedItemIds.length > 0 ||
      suggestedList.some((item) => !item.isCustomAlternative && !item.isMenuItemSuggestion),
    [modifiedItemIds.length, suggestedList],
  );

  const effectiveNewTotal = hasPricingChanges ? newTotal : oldTotal;

  const hasFormChanges = useMemo(() => {
    return (
      Boolean(reason) ||
      modifiedItemIds.length > 0 ||
      Object.keys(requestedMenuItemChanges).length > 0 ||
      suggestedList.length > 0 ||
      Boolean(normalizeString(additionalDetails).trim())
    );
  }, [
    additionalDetails,
    modifiedItemIds.length,
    requestedMenuItemChanges,
    reason,
    suggestedList.length,
  ]);
  const hasCompletedDishReplacements = Object.values(requestedMenuItemChanges).some(
    (item) => item.replacement,
  );

  function toggleItem(itemId) {
    const item = removableItems.find((currentItem) => currentItem.id === itemId);
    const isRemoving = !modifiedItemIds.includes(itemId);
    setModifiedItemIds((currentIds) =>
      currentIds.includes(itemId) ? currentIds.filter((currentId) => currentId !== itemId) : [...currentIds, itemId],
    );
    if (item) {
      setModifiedItemQuantities((current) => ({ ...current, [itemId]: current[itemId] || item.quantity }));
      void showVendorSuccessToast(
        isRemoving ? t("orders.adjustment.itemAdded", { item: item.name, defaultValue: `${item.name} added to the adjustment.` }) : t("orders.adjustment.itemRestored", { item: item.name, defaultValue: `${item.name} restored to the order.` }),
      );
    }
  }

  function updateModifiedQuantity(itemId, change) {
    const item = removableItems.find((currentItem) => currentItem.id === itemId);
    if (!item) return;
    setModifiedItemQuantities((current) => ({
      ...current,
      [itemId]: Math.min(item.quantity, Math.max(1, Number(current[itemId] || item.quantity) + change)),
    }));
  }

  function toggleMenuItemChange(orderItem, menuItem) {
    const key = `${orderItem.id}:${menuItem.id || menuItem.title || menuItem.name}`;

    if (requestedMenuItemChanges[key]) {
      const remaining = { ...requestedMenuItemChanges };
      delete remaining[key];
      setRequestedMenuItemChanges(remaining);
      if (activeReplacementKey === key) setActiveReplacementKey("");
      void showVendorSuccessToast(t("orders.adjustment.includedDishRemoved", { item: menuItem.title || menuItem.name || t("orders.adjustment.includedDish", { defaultValue: "Included dish" }), defaultValue: `${menuItem.title || menuItem.name || i18n.t("orders.adjustment.includedDish")} removed from the adjustment.` }));
      return;
    }

    setRequestedMenuItemChanges((current) => ({
      ...current,
      [key]: {
        orderItemId: orderItem.itemId || orderItem.id,
        removedMenuItemId: menuItem.id,
        menuName: orderItem.name,
        itemName: menuItem.title || menuItem.name || t("orders.adjustment.includedItem", { defaultValue: "Included item" }),
        replacement: null,
      },
    }));
    setActiveReplacementKey(key);
    void showVendorSuccessToast(t("orders.adjustment.selectReplacementFor", { item: menuItem.title || menuItem.name || t("orders.adjustment.thisIncludedDish", { defaultValue: "this included dish" }), defaultValue: `Select a replacement for ${menuItem.title || menuItem.name || "this included dish"}.` }));
  }

  function openReplacementChoices(orderItem, menuItem, isRequested, key) {
    if (isRequested) setActiveReplacementKey(key);
    else toggleMenuItemChange(orderItem, menuItem);
    setSearchTerm("");
    setShowAllSuggestions(true);
    window.requestAnimationFrame(() => replacementSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function assignMenuItemReplacement(item) {
    const replacement = {
      menuId: item.sourceMenuId,
      menuItemId: item.menuItemId,
      menuName: item.sourceMenuName,
      itemName: item.name,
    };

    if (!activeReplacementKey) {
      setPendingReplacementItem(replacement);
      return;
    }

    const selectedDish = requestedMenuItemChanges[activeReplacementKey];
    if (!selectedDish) {
      setPendingReplacementItem(replacement);
      return;
    }

    setRequestedMenuItemChanges((current) => ({
      ...current,
      [activeReplacementKey]: {
        ...selectedDish,
        replacement,
      },
    }));
    setPendingReplacementItem(null);
    void showVendorSuccessToast(t("orders.adjustment.replacementSelected", { item: replacement.itemName, defaultValue: `${replacement.itemName} selected as the replacement.` }));
    setFormErrors((current) => {
      const next = { ...current };
      delete next.replacement;
      return next;
    });
  }

  function addSuggestion(item) {
    if (item.isMenuItemSuggestion) {
      assignMenuItemReplacement(item);
      return;
    }

    setSuggestedList((currentItems) =>
      currentItems.some((currentItem) => currentItem.id === item.id)
        ? currentItems
        : [...currentItems, { ...item, quantity: 1 }],
    );
    void showVendorSuccessToast(`${item.name} added to the adjustment.`);
  }

  function updateSuggestionQuantity(itemId, change) {
    setSuggestedList((currentItems) =>
      currentItems.map((item) =>
        item.id === itemId
          ? { ...item, quantity: Math.max(1, Number(item.quantity || 1) + change) }
          : item,
      ),
    );
  }

  function removeSuggestion(itemId) {
    const item = suggestedList.find((currentItem) => currentItem.id === itemId);
    setSuggestedList((currentItems) =>
      currentItems.filter((currentItem) => currentItem.id !== itemId),
    );
    if (item) {
      void showVendorSuccessToast(t("orders.adjustment.itemRemoved", { item: item.name, defaultValue: `${item.name} removed from the adjustment.` }));
    }
  }

  async function handleAdjustOrderSubmit() {
    if (!hasFormChanges) {
      await showVendorErrorAlert(
        i18n.t("vendorMessages.changeRequired"),
        i18n.t("vendorMessages.nothingSubmit"),
      );
      return;
    }

      if (!reason) {
        setFormErrors({ reason: t("orders.adjustment.reasonRequired", { defaultValue: "Please select a reason for the change." }) });
        await showVendorErrorAlert(t("orders.adjustment.reasonRequired", { defaultValue: "Please select a reason for the change." }), t("orders.adjustment.validationError", { defaultValue: "Validation Error" }));
        return;
      }

      setFormErrors({});
    setSubmitError("");
    setIsSubmitting(true);

    let removedItemsJson = [];
    let addedItemsJson = [];
    let includedDishReplacements = [];

    try {
      const requestedDishChanges = Object.values(requestedMenuItemChanges);
      if (requestedDishChanges.some((item) => !item.replacement)) {
        setFormErrors({ replacement: t("orders.adjustment.replacementEveryDish", { defaultValue: "Choose a replacement dish for every selected included dish." }) });
        await showVendorErrorAlert(
          i18n.t("vendorMessages.replacementRequired"),
          i18n.t("vendorMessages.replacementTitle"),
        );
        return;
      }

      includedDishReplacements = requestedDishChanges.map((item) => ({
        orderItemId: item.orderItemId,
        removedMenuItemId: item.removedMenuItemId,
        replacementMenuId: item.replacement.menuId,
        replacementMenuItemId: item.replacement.menuItemId,
        quantity: 1,
      }));

      removedItemsJson = modifiedItems
        .map((item) => ({
          orderItemId: item.itemId || item.id || null,
          quantity: item.adjustmentQuantity,
        }))
        .filter((item) => item.orderItemId);

      addedItemsJson = suggestedList
        .filter((item) => !item.isCustomAlternative && !item.isMenuItemSuggestion)
        .map((item) => ({
          productId: item.backendId || item.id || null,
          quantity: Math.max(1, Number(item.quantity ?? 1) || 1),
          ...(Array.isArray(item.selectedAddons) && item.selectedAddons.length > 0
            ? { selectedAddons: item.selectedAddons }
            : {}),
        }))
        .filter(Boolean);

      const vendorNote = [
        additionalDetails.trim(),
        suggestedList.some((item) => !item.isCustomAlternative && !item.isMenuItemSuggestion)
          ? `Suggested menu additions: ${suggestedList.filter((item) => !item.isCustomAlternative && !item.isMenuItemSuggestion).map((item) => item.name).join(", ")}`
          : "",
        suggestedList.filter((item) => item.isCustomAlternative).length
          ? `Custom alternative suggestions: ${suggestedList.filter((item) => item.isCustomAlternative).map((item) => `${item.name}${item.description ? ` (${item.description})` : ""}`).join("; ")}`
          : "",
        modifiedItems.length
          ? `Requested removals: ${modifiedItems.map((item) => item.name).join(", ")}`
          : "",
        requestedDishChanges.length
          ? `Included dish replacements: ${requestedDishChanges.map((item) => `${item.menuName} - ${item.itemName} to ${item.replacement.menuName} - ${item.replacement.itemName}`).join("; ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      const mutationInput = {
        orderId: orderDetail?.rawId || decodedOrderId,
        reason: REASON_ENUM_MAP[reason] || "OTHER",
        vendorNote,
        removedItemsJson: JSON.stringify(removedItemsJson),
        addedItemsJson,
        includedDishReplacements,
        idempotencyKey: createIdempotencyKey(),
      };

      if (hasPricingChanges) {
        mutationInput.oldTotal = oldTotal;
        mutationInput.newTotal = newTotal;
      }

      const payload = await createVendorOrderAdjustment(mutationInput);

      if (!payload?.success) {
        setFormErrors(mapErrorsByField(payload?.errors));
        const eligibilityError = payload?.errors?.find((error) => ["ORDER_HAS_NO_ADJUSTABLE_MENU_ITEMS", "ORDER_ITEM_HAS_NO_SUB_ITEMS"].includes(error.code));
        const errMsg = eligibilityError?.message || payload?.message || payload?.errors?.map(error => error.message).filter(Boolean).join(" ") || i18n.t("vendorMessages.adjustmentFailed");
        setSubmitError(errMsg);
        await showVendorErrorAlert(errMsg, i18n.t("vendorMessages.adjustmentRejected"));
        return;
      }

      savePendingAdjustment(orderDetail?.rawId || decodedOrderId, {
        id: payload?.adjustment?.id || createIdempotencyKey(),
        status: payload?.adjustment?.status || "PENDING",
        reason,
        vendorNote,
        removedItemsJson,
        addedItemsJson,
        removedItemNames: modifiedItems.map((item) => item.name),
        addedItemNames: suggestedList.map((item) => item.name),
        proposedEventDate: null,
        proposedDeliveryWindowStart: null,
        proposedGuestCount: null,
        proposedAddressLine1: null,
        proposedAddressLine2: null,
        proposedCity: null,
        proposedPostalCode: null,
        oldTotal: hasPricingChanges ? oldTotal : null,
        newTotal: hasPricingChanges ? newTotal : null,
        createdOn: payload?.adjustment?.createdOn || new Date().toISOString(),
      });

      await showOrderStatusUpdated(
        t("orders.adjustment.submittedSuccessfully", { id: orderDetail?.id || decodedOrderId, defaultValue: `Order ${orderDetail?.id || decodedOrderId} adjustment submitted successfully.` }),
      );
      navigate(`/orders/${encodeURIComponent(decodedOrderId)}`);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : t("orders.adjustment.unableSubmit", { defaultValue: "Unable to submit the order adjustment." });
      setSubmitError(errMsg);
      await showVendorErrorAlert(errMsg, t("orders.adjustment.submissionError", { defaultValue: "Submission Error" }));
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) {
    return <VendorPageLoadingState variant="form" />;
  }

  if (ineligibilityReason) {
    return <section className="space-y-4"><Link to={`/orders/${encodeURIComponent(decodedOrderId)}`} className="inline-flex items-center gap-1 text-sm font-semibold text-[#cf6e38] hover:underline"><ChevronLeft size={16} />{t("orders.backToOrder", { defaultValue: "Back to order" })}</Link><div role="alert" className="rounded-xl border border-[#ead8cb] bg-white p-6"><h1 className="text-lg font-semibold">{t("orders.detail.adjustmentUnavailable", { defaultValue: "Adjustment unavailable" })}</h1><p className="mt-2 text-sm text-[#67584d]">{ineligibilityReason}</p></div></section>;
  }

  if (!orderDetail) {
    return (
      <section className="flex flex-col gap-3">
        <Link className="inline-flex items-center gap-1 text-[13px] font-bold text-[#cf6e38] no-underline transition hover:underline" to="/orders">
          <ChevronLeft size={16} />
          {t("orders.backToOrders", { defaultValue: "Back to Orders" })}
        </Link>
        <div className="rounded-xl border border-[#dfd8cf] bg-white px-2 pb-2.5 pt-2 shadow-[0_2px_8px_rgba(42,27,18,0.06)]">
          <h1 className="type-h3">{t("orders.detail.orderNotFound", { defaultValue: "Order not found" })}</h1>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <header className="flex flex-col gap-1">
        <Link
          className="inline-flex items-center gap-1 text-[13px] font-bold text-[#cf6e38] no-underline transition hover:underline"
          to={`/orders/${encodeURIComponent(decodedOrderId)}`}
        >
          <ChevronLeft size={16} />
          {t("orders.adjustment.backToOrderDetails", { defaultValue: "Back to Order Details" })}
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[32px] font-bold leading-tight tracking-[-0.04em] text-[#19130f]">
            {t("orders.detail.orderAdjustment", { defaultValue: "Order Adjustment" })}
          </h1>
          <p className="m-0 text-[13px] font-medium text-[#3d322b]">
            {t("orders.adjustment.subtitle", { defaultValue: "Let the customer know what needs to be changed in this order." })}
          </p>
        </div>
      </header>

      <div className="min-w-0 rounded-[16px] border border-[#dfd8cf] bg-white p-3 shadow-[0_2px_8px_rgba(42,27,18,0.06)] sm:p-5 lg:p-6">
        <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(260px,0.85fr)] xl:gap-6">
          <div className="flex min-w-0 flex-col gap-5">
            <div className="flex items-start gap-3 rounded-[10px] border border-[#ffe2cc] bg-[#fff8f2] p-3 text-[13px] font-semibold leading-[1.45] text-[#d96e39]">
              <AlertTriangle size={16} strokeWidth={2.4} className="mt-[2px] shrink-0" />
              <span>
                <strong> {i18n.t("vendorMessages.important")} </strong> {i18n.t("vendorMessages.callCustomer")} </span>
            </div>

            {submitError ? (
              <div className="rounded-[10px] border border-[#ffd0cc] bg-[#fff2f1] px-3 py-3 text-[13px] font-semibold text-[#b42318]">
                {submitError}
              </div>
            ) : null}

            <div className="relative flex flex-col gap-1.5">
              <span className="text-[16px] font-extrabold text-[#1c1510]">{t("orders.adjustment.reasonTitle", { defaultValue: "1. Reason for Change" })}</span>
              <span className="text-[13px] font-bold text-[#1f1711]">
                {t("orders.adjustment.reasonHelp", { defaultValue: "Please select the main reason for requesting changes." })}
              </span>
              <button
                className="flex h-10 w-full cursor-pointer items-center justify-between rounded-[8px] border border-[#d8cec4] bg-white px-3 text-left text-[13px] font-bold text-[#2b231e] transition hover:border-[#cf6e38]"
                onClick={() => setIsReasonDropdownOpen((current) => !current)}
                type="button"
              >
                <span>{reason ? t(`orders.adjustment.reasons.${reason}`, { defaultValue: reason }) : t("orders.adjustment.selectReason", { defaultValue: "Select reason for changes" })}</span>
                <ChevronRight
                  size={16}
                  className={`transform transition-transform ${
                    isReasonDropdownOpen ? "rotate-90" : ""
                  }`}
                />
              </button>

              {isReasonDropdownOpen ? (
                <div className="absolute left-0 top-[calc(100%+4px)] z-20 max-h-[180px] w-full overflow-y-auto rounded-[8px] border border-[#d8cec4] bg-white p-1 shadow-lg">
                  {REASON_OPTIONS.map((option) => (
                    <button
                      key={option}
                      className="w-full cursor-pointer rounded-[6px] px-3 py-2 text-left text-[13px] font-bold text-[#44382e] transition hover:bg-[#faf7f4]"
                      onClick={() => {
                        setReason(option);
                        setIsReasonDropdownOpen(false);
                      }}
                      type="button"
                    >
                      {option}
                    </button>
                  ))}
                </div>
              ) : null}

              {formErrors.reason ? (
                <span className="text-[12px] font-bold text-[#b42318]">{formErrors.reason}</span>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[16px] font-extrabold text-[#1c1510]">{t("orders.adjustment.itemsToModify", { defaultValue: "2. Items to Modify" })}</span>
              <span className="text-[13px] font-bold text-[#1f1711]">
                {t("orders.adjustment.itemsHelp", { defaultValue: "Select an included dish, then choose a replacement from one of your menus." })}
              </span>
              <div className="flex flex-col gap-2 rounded-[10px] border border-[#efe6de] bg-[#faf9f6] p-1.5">
                {removableItems.length > 0 ? removableItems.map((item) => {
                  return (
                    <article
                      key={item.id}
                      className="rounded-[12px] border border-[#f2ece6] bg-white p-3.5 transition hover:bg-[#faf9f6]"
                    >
                      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                        {item.image ? (
                          <img
                            alt={item.name}
                            src={item.image}
                            className="h-12 w-16 shrink-0 rounded-[8px] border border-[#efe6de] object-cover"
                          />
                        ) : (
                          <div className="h-12 w-16 shrink-0 rounded-[8px] border border-[#efe6de] bg-[#f7f2ec]" />
                        )}
                        <div className="flex min-w-0 flex-col">
                          <span
                            className="break-words text-[14px] font-extrabold leading-5 text-[#2b231e]"
                          >
                            {item.name}
                          </span>
                          <span className="mt-0.5 text-[11px] font-semibold text-[#1f1711]">
                            {t("orders.adjustment.orderedQuantity", { defaultValue: "Ordered quantity" })}: {item.quantity}
                          </span>
                          {item.description ? (
                            <span className="mt-1 line-clamp-3 text-[12px] leading-5 text-[#88796e]">
                              {item.description}
                            </span>
                          ) : null}
                        </div>
                        </div>
                      <div className="ml-auto flex shrink-0 flex-col items-end gap-2">
                        <span className="whitespace-nowrap text-[14px] font-extrabold text-[#2b231e]">{formatCurrency(item.totalPrice)}</span>
                        <button type="button" onClick={() => toggleItem(item.id)} disabled={!modifiedItemIds.includes(item.id) && Object.values(requestedMenuItemChanges).some(change => change.orderItemId === (item.itemId || item.id))} className="rounded-lg border border-[#e6c9ba] bg-white px-3 py-2 text-[12px] font-bold text-[#a64e31] hover:bg-[#fff3ee] disabled:cursor-not-allowed disabled:opacity-50">{modifiedItemIds.includes(item.id) ? t("orders.adjustment.restore", { defaultValue: "Restore" }) : t("orders.remove", { defaultValue: "Remove" })}</button>
                      </div>
                      </div>
                      {!modifiedItemIds.includes(item.id) && item.menuItems.length ? (
                        <div className="mt-3 border-t border-[#eee5de] pt-3">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-extrabold uppercase tracking-[0.08em] text-[#1f1711]">{t("orders.adjustment.includedDishes", { defaultValue: "Included dishes" })}</span>
                            <span className="text-[12px] font-semibold text-[#5a4d45]">{t("orders.adjustment.selectDishHelp", { defaultValue: "Select a dish to request a change" })}</span>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            {item.menuItems.map((menuItem, menuItemIndex) => {
                              const menuItemKey = `${item.id}:${menuItem.id || menuItem.title || menuItem.name}`;
                              const isRequested = Boolean(requestedMenuItemChanges[menuItemKey]);
                              const requestedChange = requestedMenuItemChanges[menuItemKey];
                              const isActiveReplacement = activeReplacementKey === menuItemKey;

                              return (
                                <div
                                  key={menuItemKey}
                                  className={`flex h-full flex-col justify-between gap-3 rounded-[14px] border p-3.5 transition ${
                                    isRequested
                                      ? "border-[#cf6e38] bg-[#fff7f1] shadow-xs"
                                      : "border-[#eae0d7] bg-white hover:border-[#dfc7b6] hover:shadow-2xs"
                                  }`}
                                >
                                  <div className="flex items-start gap-2.5">
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#fff0e5] text-[11px] font-extrabold text-[#cf6e38]">
                                      {menuItemIndex + 1}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p className="m-0 break-words text-[13px] font-bold leading-snug text-[#1f1711]">
                                        {menuItem.title || menuItem.name || t("orders.adjustment.includedItem", { defaultValue: "Included item" })}
                                      </p>
                                      {menuItem.description ? (
                                        <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-[#4a3e36]">
                                          {menuItem.description}
                                        </p>
                                      ) : null}
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2 border-t border-[#f2e8e0] pt-2.5">
                                    <button
                                      type="button"
                                      onClick={() => toggleMenuItemChange(item, menuItem)}
                                      className={`cursor-pointer rounded-[8px] border px-3 py-1.5 text-[11px] font-bold transition ${
                                        isRequested
                                          ? "border-[#bf4335] bg-[#bf4335] text-white hover:bg-[#a63629]"
                                          : "border-[#f0c9c4] bg-[#fff5f3] text-[#bf4335] hover:border-[#bf4335] hover:bg-[#ffebe8]"
                                      }`}
                                    >
                                      {isRequested
                                        ? t("orders.adjustment.undo", { defaultValue: "Undo" })
                                        : t("orders.remove", { defaultValue: "Remove" })}
                                    </button>
                                    <button
                                      className={`cursor-pointer rounded-[8px] border px-3 py-1.5 text-[11px] font-bold transition ${
                                        isRequested
                                          ? "border-[#cf6e38] bg-[#cf6e38] text-white"
                                          : "border-[#efc5b1] bg-[#fff5ee] text-[#cf6e38] hover:border-[#cf6e38] hover:bg-[#cf6e38] hover:text-white"
                                      }`}
                                      onClick={() => openReplacementChoices(item, menuItem, isRequested, menuItemKey)}
                                      type="button"
                                    >
                                      {requestedChange?.replacement
                                        ? t("orders.adjustment.changeReplacement", { defaultValue: "Change replacement" })
                                        : isActiveReplacement
                                          ? t("orders.adjustment.chooseBelow", { defaultValue: "Choose below" })
                                          : isRequested
                                            ? t("orders.adjustment.selectReplacement", { defaultValue: "Select replacement" })
                                            : t("orders.adjustment.requestChange", { defaultValue: "Request change" })}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </article>
                  );
                }) : (
                  <div className="rounded-[8px] border border-dashed border-[#d8cec4] bg-white px-4 py-4 text-[13px] font-semibold text-[#1f1711]">
                    {t("orders.adjustment.noOrderItemsToRemove", { defaultValue: "There are no order items available to remove." })}
                  </div>
                )}
              </div>
            </div>

            <div ref={replacementSectionRef} className="scroll-mt-24 flex flex-col gap-1.5">
              <span className="text-[16px] font-extrabold text-[#1c1510]">{t("orders.adjustment.suggestionTitle", { defaultValue: "3. Suggestion (Optional)" })}</span>
              <span className="text-[13px] font-bold text-[#1f1711]">
                {t("orders.adjustment.suggestionHelp", { defaultValue: "Search a replacement from your menus for the customer to review." })}
              </span>

              {activeReplacementKey && requestedMenuItemChanges[activeReplacementKey] ? (
                <div className="rounded-[10px] border border-[#f1c0a8] bg-[#fff7f1] px-3 py-2 text-[12px] font-semibold text-[#9a4e28]">
                  {t("orders.adjustment.replacing", { defaultValue: "Replacing" })}: <strong>{requestedMenuItemChanges[activeReplacementKey].menuName} - {requestedMenuItemChanges[activeReplacementKey].itemName}</strong>. {t("orders.adjustment.chooseDishBelow", { defaultValue: "Choose a dish below." })}
                </div>
              ) : pendingReplacementItem ? (
                <div className="rounded-[10px] border border-[#f1c0a8] bg-[#fff7f1] px-3 py-2 text-[12px] font-semibold text-[#9a4e28]">
                  {t("orders.adjustment.replacementSelectedLabel", { defaultValue: "Replacement selected" })}: <strong>{pendingReplacementItem.menuName} - {pendingReplacementItem.itemName}</strong>. {t("orders.adjustment.nowSelectOrderedDish", { defaultValue: "Now select the ordered dish above using" })} <strong>{t("orders.adjustment.requestChange", { defaultValue: "Request change" })}</strong>.
                </div>
              ) : (
                <div className="rounded-[10px] border border-[#d9e5f3] bg-[#f5f9ff] px-3 py-2 text-[12px] font-semibold text-[#426487]">
                  {t("orders.adjustment.firstSelectDish", { defaultValue: "First select an ordered included dish above using" })} <strong>{t("orders.adjustment.requestChange", { defaultValue: "Request change" })}</strong>, {t("orders.adjustment.thenChooseReplacement", { defaultValue: "then choose its replacement here." })}
                </div>
              )}

              <div className="rounded-[12px] border border-[#efe6de] bg-[#fffaf6] p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-extrabold text-[#1c1510]">{t("orders.adjustment.fromYourMenu", { defaultValue: "From your menu" })}</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#1f1711]">{t("orders.adjustment.searchPublishedMenus", { defaultValue: "Search any item from your published menus." })}</p>
                  </div>
                  <span className="rounded-full bg-[#fff0e6] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#c75c2b]">{t("orders.adjustment.menuItem", { defaultValue: "Menu item" })}</span>
                </div>
                <div className="relative mt-3 flex items-center">
                  <Search size={14} className="absolute left-3 text-[#1f1711]" />
                  <input
                    type="text"
                    placeholder={t("orders.adjustment.searchMenuItems", { defaultValue: "Search your menu items..." })}
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[#d8cec4] bg-white pl-9 pr-3 text-[13px] font-semibold text-[#1c1510] placeholder-[#a49a90] transition focus:border-[#cf6e38] focus:outline-none"
                  />
                </div>
                <button type="button" onClick={() => { setSearchTerm(""); setShowAllSuggestions(current => !current); }} className="mt-3 rounded-lg border border-[#e5c9b7] bg-white px-3 py-2 text-[12px] font-bold text-[#b75b2d] hover:bg-[#fff2ea]">{showAllSuggestions && !searchTerm ? (/^(no|nb|nn)/i.test(i18n.language) ? "Skjul alle" : "Hide all") : (/^(no|nb|nn)/i.test(i18n.language) ? "Se alle retter" : "See all dishes")}</button>
                {menuSuggestionsError && <p role="status" className="mt-2 text-[12px] text-[#a45b35]">{/^(no|nb|nn)/i.test(i18n.language) ? "Noen retter kunne ikke lastes inn. Oppdater siden og prøv igjen." : "Some dishes could not be loaded. Refresh the page and try again."}</p>}
              </div>

              <div className="mt-1 min-w-0">
                <div
                  id="suggestion-slider"
                  className="grid grid-cols-1 gap-3 min-[600px]:grid-cols-[repeat(auto-fit,minmax(min(100%,210px),1fr))]"
                >
                  {(expandAllSuggestions ? availableSuggestions : availableSuggestions.slice(0, 4)).map((item) => (
                    <div
                      key={item.id}
                      className="flex min-w-0 flex-col rounded-[14px] border border-[#eadfd6] bg-white p-3 shadow-sm transition duration-200 hover:border-[#dca887] hover:shadow-md"
                    >
                      {item.image ? (
                        <img
                          alt={item.name}
                          src={item.image}
                          className="h-32 w-full rounded-[10px] object-cover"
                        />
                      ) : (
                        <div className="flex h-32 w-full flex-col items-center justify-center rounded-[10px] bg-[#f7f2ec] text-[#b28c73]">
                          <UtensilsCrossed size={22} />
                          <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.08em]">{t("orders.adjustment.menuDish", { defaultValue: "Menu dish" })}</span>
                        </div>
                      )}
                      <div className="mt-3 min-w-0 flex-1">
                        <strong className="line-clamp-2 break-words text-[14px] font-bold leading-5 text-[#1c1510]">{item.name}</strong>
                        <p className="mt-1 line-clamp-3 break-words text-[12px] leading-5 text-[#786b61]">
                          {item.description || t("orders.detail.noDescription", { defaultValue: "No description available" })}
                        </p>
                      </div>
                      {item.isMenuItemSuggestion ? (
                        <span className="mt-3 text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#5d8b68]">
                          {t("orders.adjustment.includedInMenuPrice", { defaultValue: "Included in menu price" })}
                        </span>
                      ) : (
                        <span className="mt-3 text-[14px] font-extrabold text-[#cf6e38]">
                          {formatCurrency(item.price)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => addSuggestion(item)}
                        className="mt-3 flex min-h-10 w-full cursor-pointer items-center justify-center rounded-lg border border-[#f1d4c3] bg-[#fff4ed] px-2 py-2 text-center text-[13px] font-bold text-[#bd592a] transition hover:border-[#d96e39] hover:bg-[#d96e39] hover:text-white active:scale-95"
                      >
                        {item.isMenuItemSuggestion ? activeReplacementKey ? t("orders.adjustment.useAsReplacement", { defaultValue: "Use as replacement" }) : t("orders.adjustment.selectReplacement", { defaultValue: "Select replacement" }) : t("orders.adjustment.addItem", { defaultValue: "+ Add item" })}
                      </button>
                    </div>
                  ))}
                </div>

                {availableSuggestions.length > 4 ? (
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setExpandAllSuggestions((current) => !current)}
                      className="cursor-pointer rounded-[10px] border border-[#efc5b1] bg-[#fff5ee] px-5 py-2 text-[12px] font-bold text-[#cf6e38] transition hover:border-[#cf6e38] hover:bg-[#cf6e38] hover:text-white"
                    >
                      {expandAllSuggestions
                        ? (/^(no|nb|nn)/i.test(i18n.language) ? "Vis færre" : "Show less")
                        : (/^(no|nb|nn)/i.test(i18n.language) ? `Se alle (${availableSuggestions.length})` : `See all (${availableSuggestions.length})`)}
                    </button>
                  </div>
                ) : null}

                {isSuggestionLoading || (showAllSuggestions && menuSuggestionsLoading) ? (
                  <div className="mt-2 text-[12px] font-semibold text-[#1f1711]">{t("orders.adjustment.loadingSuggestions", { defaultValue: "Loading suggestions..." })}</div>
                ) : null}

                {!isSuggestionLoading && !menuSuggestionsLoading && (searchTerm.trim() || showAllSuggestions) && availableSuggestions.length === 0 ? (
                  <div className="mt-2 text-[12px] font-semibold text-[#1f1711]">{t("orders.adjustment.noMatchingItems", { defaultValue: "No matching items found." })}</div>
                ) : null}

                {formErrors.replacement ? (
                  <p className="mt-2 text-[12px] font-bold text-[#b42318]">{formErrors.replacement}</p>
                ) : null}

              </div>

            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[16px] font-extrabold text-[#1c1510]">{t("orders.adjustment.adjustedItems", { defaultValue: "Adjusted Items" })}</span>
              {modifiedItems.length === 0 && suggestedList.length === 0 && !hasCompletedDishReplacements ? (
                <div className="rounded-[12px] border border-dashed border-[#d8cec4] bg-[#faf9f6] p-4 text-center text-[13px] font-medium italic text-[#1f1711]">
                  {t("orders.adjustment.noAdjustedItems", { defaultValue: "No items modified or added yet. Select order items above or search suggestions to make adjustments." })}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {modifiedItems.map((item) => (
                    <div
                      key={`removed-${item.id}`}
                      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-[12px] border border-red-200 bg-[#fff5f5] p-3 transition hover:border-red-300 max-[520px]:grid-cols-[auto_minmax(0,1fr)]"
                    >
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-[6px] border border-red-200 bg-red-100 text-[12px] font-extrabold uppercase tracking-wider text-red-500"> {i18n.t("vendorMessages.removedShort")} </div>
                      <div className="flex min-w-0 flex-1 flex-col leading-[1.3]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="break-words text-[14px] font-extrabold text-[#1c1510] line-through">{item.name}</span>
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-red-700"> {i18n.t("vendorMessages.removed")} </span>
                        </div>
                        <span className="text-[13px] font-extrabold text-red-600">
                          -{formatCurrency(item.totalPrice * (item.adjustmentQuantity / Math.max(1, item.quantity)))} ({item.adjustmentQuantity} item{item.adjustmentQuantity === 1 ? "" : "s"})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleItem(item.id)}
                        className="h-8 shrink-0 cursor-pointer rounded-[6px] border border-red-300 bg-white px-3 text-[13px] font-extrabold text-red-700 transition hover:border-red-400 hover:bg-red-50 active:scale-95 max-[520px]:col-start-2 max-[520px]:w-fit"
                      > {i18n.t("vendorMessages.restore")} </button>
                    </div>
                  ))}

                  {Object.values(requestedMenuItemChanges)
                    .filter((item) => item.replacement)
                    .map((item) => (
                      <div
                        key={`${item.orderItemId}-${item.removedMenuItemId}`}
                        className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-[12px] border border-[#ead8ca] bg-[#fffaf6] p-3"
                      >
                        <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-[6px] border border-[#dfc2ac] bg-[#fff0e6] text-[11px] font-extrabold uppercase tracking-wider text-[#c75c2b]"> {i18n.t("vendorMessages.swap")} </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#9a8572]"> {i18n.t("vendorMessages.replacement")} </p>
                          <p className="mt-1 text-[13px] font-bold text-[#6f6258] line-through">{item.menuName} - {item.itemName}</p>
                          <p className="mt-1 text-[14px] font-extrabold text-[#1c1510]">{item.replacement.menuName} - {item.replacement.itemName}</p>
                          <p className="mt-1 text-[11px] font-semibold text-[#5d8b68]">{t("orders.adjustment.includedExistingMenuPrice", { defaultValue: "Included in the existing menu price" })}</p>
                        </div>
                      </div>
                    ))}

                  {suggestedList.map((item) => (
                    <div
                      key={`added-${item.id}`}
                      className={`flex min-w-0 flex-col gap-3 rounded-[12px] border px-3 py-3 transition sm:flex-row sm:items-start sm:justify-between ${item.isCustomAlternative || item.isMenuItemSuggestion ? "border-[#ead8ca] bg-[#fffaf6] hover:border-[#dfc2ac]" : "border-green-200 bg-[#f6fff7] hover:border-green-300"}`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        {item.image ? (
                          <img
                            alt={item.name}
                            src={item.image}
                            className="h-14 w-16 shrink-0 rounded-[8px] border border-green-200 object-cover"
                          />
                        ) : (
                          <div className="h-14 w-16 shrink-0 rounded-[8px] border border-green-200 bg-[#eef9ef]" />
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="break-words text-[14px] font-extrabold leading-5 text-[#1c1510]">{item.name}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${item.isCustomAlternative || item.isMenuItemSuggestion ? "bg-[#fff0e6] text-[#c75c2b]" : "bg-green-100 text-green-700"}`}>
                              {item.isCustomAlternative ? t("orders.adjustment.customAlternative", { defaultValue: "Custom alternative" }) : item.isMenuItemSuggestion ? t("orders.adjustment.fromAnotherMenu", { defaultValue: "From another menu" }) : t("orders.adjustment.added", { defaultValue: "Added" })}
                            </span>
                          </div>
                          {item.isMenuItemSuggestion ? <span className="mt-1 block text-[12px] font-semibold leading-5 text-[#817268]">{t("orders.detail.from", { defaultValue: "From" })} {item.sourceMenuName}{item.description ? ` - ${item.description}` : ""}</span> : item.description ? <span className="mt-1 block text-[12px] font-semibold leading-5 text-[#817268]">{item.description}</span> : null}
                          <span className={`mt-1 block text-[13px] font-extrabold ${item.isCustomAlternative || item.isMenuItemSuggestion ? "text-[#a06a48]" : "text-green-600"}`}>
                            {item.isMenuItemSuggestion ? t("orders.adjustment.includedExistingMenuPrice", { defaultValue: "Included in existing menu price" }) : item.isCustomAlternative ? t("orders.adjustment.priceToConfirm", { defaultValue: "Price to be confirmed with customer" }) : `+${formatCurrency(Number(item.price || 0) * Number(item.quantity || 1))}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 self-start pl-0 sm:pl-3">
                        {!item.isCustomAlternative && !item.isMenuItemSuggestion ? (
                          <div className="flex h-8 items-center rounded-[8px] border border-green-300 bg-white shadow-[0_1px_2px_rgba(35,100,55,0.06)]">
                            <button className="flex h-8 w-8 items-center justify-center rounded-l-[8px] text-green-700 transition hover:bg-green-50 disabled:opacity-40" disabled={Number(item.quantity || 1) <= 1} onClick={() => updateSuggestionQuantity(item.id, -1)} type="button"><Minus size={13} /></button>
                            <span className="min-w-7 text-center text-[12px] font-extrabold text-green-700">{item.quantity || 1}</span>
                            <button className="flex h-8 w-8 items-center justify-center rounded-r-[8px] text-green-700 transition hover:bg-green-50" onClick={() => updateSuggestionQuantity(item.id, 1)} type="button"><Plus size={13} /></button>
                          </div>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => removeSuggestion(item.id)}
                          className={`h-8 shrink-0 cursor-pointer rounded-[8px] border bg-white px-3 text-[13px] font-extrabold transition active:scale-95 ${item.isCustomAlternative || item.isMenuItemSuggestion ? "border-[#dfc2ac] text-[#a05e38] hover:bg-[#fff5ef]" : "border-green-300 text-green-700 hover:border-green-400 hover:bg-green-50"}`}
                        >{i18n.t("vendorMessages.remove")}</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[16px] font-extrabold text-[#1c1510]">{t("orders.adjustment.additionalDetails", { defaultValue: "Additional Details" })}</span>
              <textarea
                placeholder={t("orders.adjustment.additionalDetailsPlaceholder", { defaultValue: "Please explain the changes you would like to make..." })}
                value={additionalDetails}
                onChange={(event) => setAdditionalDetails(event.target.value)}
                className="min-h-[90px] w-full resize-y rounded-[8px] border border-[#d8cec4] p-3 text-[13px] font-semibold text-[#1c1510] placeholder-[#a49a90] transition focus:border-[#cf6e38] focus:outline-none"
              />
            </div>

            <div className="rounded-[10px] border border-[#efe6de] bg-[#fcf8f4] px-4 py-3 text-[13px] font-semibold leading-[1.6] text-[#6f655d]"> {i18n.t("vendorMessages.locked")} </div>
          </div>

          <div className="flex min-w-0 flex-col">
            <div className="flex min-w-0 flex-col gap-4 rounded-[12px] border border-[#f5ede4] bg-[#fff6ed] p-4 shadow-sm xl:sticky xl:top-[10px]">
              <strong className="text-[16px] font-extrabold text-[#1c1510]">{t("orders.adjustment.orderSummary", { defaultValue: "Order Summary" })}</strong>

              <div className="flex flex-col gap-3 border-t border-[#f2ece6] pt-3 text-[13px]">
                <div className="flex items-start justify-between">
                  <span className="font-bold text-[#1f1711]">{t("orders.orderId", { defaultValue: "Order ID" })}</span>
                  <span className="text-right font-extrabold text-[#1c1510]">{orderDetail.id}</span>
                </div>

                <div className="flex items-start justify-between">
                  <span className="font-bold text-[#1f1711]">{t("orders.customer", { defaultValue: "Customer" })}</span>
                  <span className="text-right font-extrabold text-[#1c1510]">
                    {orderDetail.customer?.name || t("orders.customerUnavailable", { defaultValue: "Customer unavailable" })}
                  </span>
                </div>

                <div className="flex items-start justify-between">
                  <span className="font-bold text-[#1f1711]">{t("orders.adjustment.orderDate", { defaultValue: "Order Date" })}</span>
                  <span className="text-right font-extrabold text-[#1c1510]">
                    {orderDetail.date} - {orderDetail.time || "-"}
                  </span>
                </div>

                <div className="flex items-start justify-between">
                  <span className="font-bold text-[#1f1711]">{t("orders.adjustment.persons", { defaultValue: "Persons" })}</span>
                  <span className="text-right font-extrabold text-[#1c1510]">{orderDetail.guests}</span>
                </div>

                <div className="flex items-start justify-between">
                  <span className="font-bold text-[#1f1711]">{t("orders.deliveryAddress", { defaultValue: "Delivery Address" })}</span>
                  <span className="ml-3 min-w-0 max-w-[60%] break-words text-right font-extrabold leading-[1.3] text-[#1c1510]">
                    {orderDetail.logistics?.fullAddress || orderDetail.logistics?.deliveryAddress || "-"}
                  </span>
                </div>

                {orderDetail.financialSummary?.map((item) => {
                  const label = normalizeString(item.label).toLowerCase();
                  if (label === "total" || label.includes("adjustment")) {
                    return null;
                  }

                  return (
                    <div key={item.label} className="flex items-start justify-between">
                      <span className="font-bold text-[#1f1711]">{item.label}</span>
                      <span className="text-right font-extrabold text-[#1c1510]">{item.value}</span>
                    </div>
                  );
                })}

                {modifiedItems.length > 0 ? (
                  <div className="flex items-start justify-between font-bold text-red-600">
                    <span>{t("orders.adjustment.removedItemsOffset", { defaultValue: "Removed Items Offset" })}</span>
                    <span className="text-right">-{formatCurrency(removedCost)}</span>
                  </div>
                ) : null}

                {suggestedList.some((item) => !item.isCustomAlternative && !item.isMenuItemSuggestion) ? (
                  <div className="flex items-start justify-between font-bold text-green-600">
                    <span>{t("orders.adjustment.addedItemsOffset", { defaultValue: "Added Items Offset" })}</span>
                    <span className="text-right">+{formatCurrency(addedCost)}</span>
                  </div>
                ) : null}

                <div className="flex items-start justify-between border-t border-[#f2ece6] pt-3">
                  <span className="font-bold text-[#1f1711]">{t("orders.adjustment.oldTotalAmount", { defaultValue: "Old Total Amount" })}</span>
                  <span className="text-right font-extrabold text-[#1c1510]">
                    {formatCurrency(oldTotal)}
                  </span>
                </div>

                <div className="flex items-start justify-between border-t border-[#f2ece6] pt-3">
                  <span className="font-bold text-[#1f1711]">
                    {hasPricingChanges ? t("orders.adjustment.updatedTotalAmount", { defaultValue: "Updated Total Amount" }) : t("orders.adjustment.priceImpact", { defaultValue: "Price Impact" })}
                  </span>
                  <span className="text-right text-[16px] font-black text-[#d96e39]">
                    {hasPricingChanges ? formatCurrency(effectiveNewTotal) : t("orders.adjustment.noPriceChange", { defaultValue: "No price change" })}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3.5 border-t border-[#efe6de] pt-4">
          <Link
            to={`/orders/${orderId}`}
            className="inline-flex h-10 items-center justify-center rounded-[8px] border border-[#d8cec4] bg-white px-6 text-[13px] font-extrabold text-[#2b231e] no-underline transition hover:bg-[#faf7f4] active:scale-95"
          >
            {t("orders.cancel", { defaultValue: "Cancel" })}
          </Link>
          <button
            className="h-10 cursor-pointer rounded-[8px] bg-[#d96e39] px-6 text-[13px] font-extrabold text-white shadow-[0_2px_6px_rgba(217,110,57,0.18)] transition hover:bg-[#cf6e38] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting || !hasFormChanges}
            onClick={handleAdjustOrderSubmit}
            type="button"
          >
            {isSubmitting ? t("orders.adjustment.submitting", { defaultValue: "Submitting..." }) : t("orders.adjustment.adjustOrder", { defaultValue: "Adjust Order" })}
          </button>
        </div>
      </div>
    </section>
  );
}
