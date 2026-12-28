import PaymentLifecyclePanel from '../components/PaymentLifecyclePanel.jsx';
import OrderSlaAndCancellationCard from '../components/OrderSlaAndCancellationCard.jsx';
import ModificationSettlementNotice from '../components/ModificationSettlementNotice.jsx';
import ModificationPriceReview from '../components/order-details/ModificationPriceReview';
import { latestModification, isPendingModification, modificationDecisionAllowed, modificationStatusLabel } from '../utils/modificationReview.js';
import OrderOfferBadge from '../../offers/OrderOfferBadge';
import { formatMoney } from "../../../utils/formatMoney.js";
import i18n from "../../../i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, Printer } from "lucide-react";
import Swal from "sweetalert2";
import VendorPageLoadingState from "../../../components/shared/VendorPageLoadingState";
import ConfirmedLifecyclePanel from "../components/order-details/ConfirmedLifecyclePanel";
import CustomerInfoPanel from "../components/order-details/CustomerInfoPanel";
import FinancialSummaryPanel from "../components/order-details/FinancialSummaryPanel";
import LifecyclePanel from "../components/order-details/LifecyclePanel";
import LogisticsPanel from "../components/order-details/LogisticsPanel";
import OrderItemsPanel from "../components/order-details/OrderItemsPanel";
import { printVendorOrder } from "../utils/printOrder";
import { getVendorAddOns } from "../../menu/api/menuApi";
import {
  approveOrderModificationRequest,
  getVendorOrderDetailWithResolvedId,
  getVendorOrderModificationRequests,
  rejectOrderModificationRequest,
  updateVendorOrderStatus,
} from "../api/orderApi";
import {
  getStatusMutationValue,
  mapVendorOrderDetail,
  normalizeBackendStatus,
} from "../api/orderMappers";
import { clearPendingAdjustment } from "../utils/pendingAdjustments";
import {
  confirmOrderStatusAction,
  showOrderStatusUpdated,
  showVendorErrorAlert,
  showVendorSuccessToast,
} from "../../../utils/vendorAlerts";

function formatRequestValue(value, t) {
  const normalized = `${value ?? ""}`.trim();
  return normalized || t("orders.detail.noChange", { defaultValue: "No change" });
}

function buildRequestFieldComparisons(request, orderItems = []) {
  if (!request) {
    return [];
  }

  const isNo = /^(no|nb|nn)/i.test(i18n.resolvedLanguage || i18n.language || "");
  const currentSnapshot = request.currentSnapshot || {};
  const requestedChanges = request.requestedChanges || {};
  const rawItems = Array.isArray(requestedChanges.items) ? requestedChanges.items : [];
  const removedItems = Array.isArray(request.removedItems) ? request.removedItems : [];
  const existingItems = Array.isArray(orderItems) ? orderItems : [];

  const itemComparisons = [];
  const removedIdSet = new Set(
    removedItems.map((r) => String(r?.orderItemId || r?.productId || "")).filter(Boolean),
  );

  rawItems.forEach((entry, idx) => {
    if (!entry || typeof entry !== "object") return;
    const entryId = String(entry.orderItemId || entry.order_item_id || entry.id || "");
    const entryProdId = String(entry.productId || entry.product_id || "");
    const matched = existingItems.find(
      (it) =>
        (entryId && String(it.id) === entryId) ||
        (entryProdId && String(it.productId || it.product?.id) === entryProdId),
    );
    const label = entry.productName || entry.name || matched?.productName || matched?.name || `Menu ${idx + 1}`;
    const curGuests = Number(matched?.personCount || currentSnapshot.personCount || 0);
    const reqGuests = Number(entry.personCount ?? entry.person_count ?? curGuests);
    const isRemoved = entry.removed === true || Number(entry.quantity) === 0 || (entryId && removedIdSet.has(entryId));
    if (isRemoved) {
      itemComparisons.push({
        id: `item-removed-${entryId || idx}`,
        label,
        current: curGuests > 0 ? `${curGuests} ${isNo ? "gjester" : "guests"}` : (isNo ? "Inkludert" : "Included"),
        requested: isNo ? "Fjernet" : "Removed",
      });
    } else if (curGuests > 0 && reqGuests > 0 && curGuests !== reqGuests) {
      itemComparisons.push({
        id: `item-guests-${entryId || idx}`,
        label,
        current: `${curGuests} ${isNo ? "gjester" : "guests"}`,
        requested: `${reqGuests} ${isNo ? "gjester" : "guests"}`,
      });
    }
  });

  removedItems.forEach((rem, idx) => {
    const remId = String(rem?.orderItemId || "");
    const alreadyAdded = itemComparisons.some((c) => c.id === `item-removed-${remId}`);
    if (alreadyAdded) return;
    const matched = existingItems.find((it) => remId && String(it.id) === remId);
    const curGuests = Number(matched?.personCount || 0);
    itemComparisons.push({
      id: `item-removed-extra-${remId || idx}`,
      label: rem?.name || matched?.productName || `Menu ${idx + 1}`,
      current: curGuests > 0 ? `${curGuests} ${isNo ? "gjester" : "guests"}` : (isNo ? "Inkludert" : "Included"),
      requested: isNo ? "Fjernet" : "Removed",
    });
  });

  const fields = [
    {
      id: "eventDate",
      label: i18n.t("orders.adjustment.date"),
      current: currentSnapshot.eventDate,
      requested: requestedChanges.eventDate,
    },
    {
      id: "eventTime",
      label: i18n.t("orders.adjustment.time"),
      current: currentSnapshot.eventTime,
      requested: requestedChanges.eventTime,
    },
    ...(itemComparisons.length === 0
      ? [
          {
            id: "personCount",
            label: i18n.t("orders.guests"),
            current: currentSnapshot.personCount,
            requested: requestedChanges.personCount,
          },
        ]
      : []),
    {
      id: "deliveryAddress",
      label: i18n.t("orders.deliveryAddress"),
      current: currentSnapshot.deliveryAddress,
      requested: requestedChanges.deliveryAddress,
    },
    {
      id: "deliverySuite",
      label: i18n.t("orders.adjustment.apartmentFloor"),
      current: currentSnapshot.deliverySuite,
      requested: requestedChanges.deliverySuite,
    },
    {
      id: "deliveryCity",
      label: i18n.t("orders.detail.city"),
      current: currentSnapshot.deliveryCity,
      requested: requestedChanges.deliveryCity,
    },
    {
      id: "deliveryPostalCode",
      label: i18n.t("orders.detail.postalCode"),
      current: currentSnapshot.deliveryPostalCode,
      requested: requestedChanges.deliveryPostalCode,
    },
    {
      id: "orderNotes",
      label: i18n.t("orders.detail.customerNote"),
      current: currentSnapshot.orderNotes,
      requested: requestedChanges.orderNotes,
    },
  ];

  const diffFields = fields.filter(
    (field) => `${field.current ?? ""}`.trim() !== `${field.requested ?? ""}`.trim(),
  );
  return [...itemComparisons, ...diffFields];
}

function getStatusFromActionLabel(label) {
  return normalizeBackendStatus(label);
}

function canAdjustOrder(status) {
  const normalizedStatus = normalizeBackendStatus(status);
  return normalizedStatus !== "Delivered" && normalizedStatus !== "Canceled";
}

function hasOpenVendorAdjustment(adjustment) {
  const normalizedStatus = `${adjustment?.status ?? ""}`.trim().toUpperCase();
  if (!normalizedStatus) {
    return false;
  }

  return !["APPROVED", "REJECTED", "DECLINED", "CANCELED", "CANCELLED", "DELIVERED"].includes(
    normalizedStatus,
  );
}

function splitVendorAdjustmentNote(value) {
  const lines = `${value || ""}`.split("\n").filter(Boolean);
  const requestedDishChanges = [];
  const includedDishReplacements = [];
  const remainingLines = [];

  lines.forEach((line) => {
    const prefix = "Requested included-dish changes: ";
    if (line.startsWith(prefix)) {
      requestedDishChanges.push(...line.slice(prefix.length).split(", ").filter(Boolean));
      return;
    }

    const replacementPrefix = "Included dish replacements: ";
    if (line.startsWith(replacementPrefix)) {
      line
        .slice(replacementPrefix.length)
        .split(";")
        .map((item) => item.trim())
        .filter(Boolean)
        .forEach((item) => {
          const [previousDish, replacementDish] = item.split(" to ").map((part) => part.trim());
          includedDishReplacements.push({
            previousDish: previousDish || item,
            replacementDish: replacementDish || "Replacement dish",
          });
        });
      return;
    }
    remainingLines.push(line);
  });

  return { requestedDishChanges, includedDishReplacements, vendorNote: remainingLines.join("\n") };
}

function getAddonCatalogNodes(result) {
  const edges = result?.vendorAddOns?.edges;
  return Array.isArray(edges) ? edges.map((edge) => edge?.node).filter(Boolean) : [];
}

function enrichOrderAddOns(orderDetail, addOnCatalogResult) {
  if (!orderDetail?.addOns?.length) {
    return orderDetail;
  }

  const catalogByName = new Map(
    getAddonCatalogNodes(addOnCatalogResult).map((item) => [
      `${item?.name ?? ""}`.trim().toLowerCase(),
      item,
    ]),
  );

  return {
    ...orderDetail,
    addOns: orderDetail.addOns.map((addOn) => {
      const catalogItem = catalogByName.get(`${addOn.name ?? ""}`.trim().toLowerCase());
      const quantity = Number(addOn.quantity) || 1;
      const catalogUnitPrice = Number(catalogItem?.priceWithTax) || 0;

      return {
        ...addOn,
        description: addOn.description || catalogItem?.description || "",
        image: addOn.image || catalogItem?.coverImage?.fileUrl || "",
        totalPrice: Number(addOn.totalPrice) > 0
          ? addOn.totalPrice
          : catalogUnitPrice * quantity,
        unitPrice: Number(addOn.unitPrice) > 0 ? addOn.unitPrice : catalogUnitPrice,
      };
    }),
  };
}

export default function OrderDetailPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { orderId } = useParams();
  const decodedOrderId = useMemo(() => decodeURIComponent(orderId || ""), [orderId]);
  const actionLock=useRef(false);
  const decisionAttempts=useRef(new Map());
  function decisionKey(action,requestId,revision,content){const fingerprint=JSON.stringify({action,requestId,revision,content});if(!decisionAttempts.current.has(fingerprint))decisionAttempts.current.set(fingerprint,crypto.randomUUID());return decisionAttempts.current.get(fingerprint);}
  const refreshSequence=useRef(0);
  const activeOrderId=useRef(decodedOrderId);
  useEffect(()=>{activeOrderId.current=decodedOrderId;refreshSequence.current++;},[decodedOrderId]);
  const [orderDetail, setOrderDetail] = useState(null);
  const [modificationRequests, setModificationRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savedDecisionId,setSavedDecisionId]=useState(null);
  const [isResolvingRequest, setIsResolvingRequest] = useState(false);
  const [resolvedOrderId, setResolvedOrderId] = useState("");

  async function loadResolvedOrderData() {
    const detailResolution = await getVendorOrderDetailWithResolvedId(decodedOrderId);
    const canonicalOrderId = detailResolution.orderId || decodedOrderId;
    const [requestResults, addOnCatalogResult] = await Promise.all([
      getVendorOrderModificationRequests(canonicalOrderId),
      getVendorAddOns().catch(() => null),
    ]);

    return {
      canonicalOrderId,
      detail: enrichOrderAddOns(
        mapVendorOrderDetail(detailResolution.result, canonicalOrderId),
        addOnCatalogResult,
      ),
      modificationRequests: Array.isArray(requestResults) ? requestResults : [],
    };
  }

  async function refreshOrderDetail(options = {}) {
    const { silent = false } = options;
    const sequence=++refreshSequence.current;
    const requestedOrderId=decodedOrderId;

    if (!silent) {
      setIsLoading(true);
    }

    try {
      const resolvedData = await loadResolvedOrderData();
      if(sequence!==refreshSequence.current || requestedOrderId!==activeOrderId.current)return;
      setResolvedOrderId(resolvedData.canonicalOrderId);
      setOrderDetail(resolvedData.detail);
      setModificationRequests(resolvedData.modificationRequests);
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }

  useEffect(() => {
    let isCancelled = false;

    async function loadOrderDetail() {
      setIsLoading(true);

      try {
        const resolvedData = await loadResolvedOrderData();
        if (isCancelled) {
          return;
        }

        setResolvedOrderId(resolvedData.canonicalOrderId);
        setOrderDetail(resolvedData.detail);
        setModificationRequests(resolvedData.modificationRequests);
      } catch (error) {
        if (!isCancelled) {
          await showVendorErrorAlert(
            error instanceof Error ? error.message : t("orders.detail.unableLoadDetails", { defaultValue: "Unable to load the order details." }),
          );
          setOrderDetail(null);
          setModificationRequests([]);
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
    if (!decodedOrderId) {
      return undefined;
    }

    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible" || isResolvingRequest || actionLock.current) {
        return;
      }

      refreshOrderDetail({ silent: true }).catch(() => {});
    }, 15000);

    return () => {
      window.clearInterval(interval);
    };
  }, [decodedOrderId, isResolvingRequest]);

  async function updateOrderStatus(nextStatus, message, note = "") {
    const payload = await updateVendorOrderStatus({
      id: orderDetail?.rawId || resolvedOrderId || decodedOrderId,
      status: getStatusMutationValue(nextStatus),
      note: note || "",
    });

    const updatedBackendStatus =
      payload?.instance?.status || payload?.order?.status || nextStatus;
    const normalizedUpdatedStatus = normalizeBackendStatus(updatedBackendStatus);

    if (normalizedUpdatedStatus === "Delivered" || normalizedUpdatedStatus === "Canceled") {
      clearPendingAdjustment(orderDetail?.rawId || resolvedOrderId || decodedOrderId);
    }

    setOrderDetail((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        status: normalizedUpdatedStatus,
        statusTone: current.statusTone,
        actions: current.availableActions?.length
          ? current.actions
          : [],
      };
    });

    await refreshOrderDetail({ silent: true });
    // The detail query can briefly return the pre-update value after a status mutation.
    setOrderDetail((current) => current ? { ...current, status: normalizedUpdatedStatus } : current);
    await showOrderStatusUpdated(message);
  }

  if (isLoading) {
    return <VendorPageLoadingState variant="detail" />;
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

  const isAcceptedView = orderDetail.status !== "New";
  const hasActiveModification = modificationRequests.some(request => ['PENDING','PENDING_VENDOR_APPROVAL','PENDING_CUSTOMER_APPROVAL','AWAITING_PAYMENT'].includes(request.status));
  const canOpenAdjustment = orderDetail.raw?.canAdjust === true && canAdjustOrder(orderDetail.status) && !hasActiveModification;
  const eligibleActions = orderDetail.actions.filter((action) => canOpenAdjustment || !(action?.requestAdjustment || /request changes/i.test(action?.label || "")));
  const lifecycleActions = isAcceptedView ? [] : eligibleActions;
  const confirmedLifecycleActions = isAcceptedView
    ? eligibleActions.filter((action) => action.label !== "View Details")
    : [];
  const pendingCustomerRequest =
    modificationRequests.find(
      (request) => isPendingModification(request),
    ) || null;
  const recentCustomerRequest=latestModification(modificationRequests);
  const completedCustomerRequest=recentCustomerRequest?.status==='APPROVED' && recentCustomerRequest?.paymentAdjustmentState==='SETTLED' && Boolean(recentCustomerRequest?.appliedAt);
  const invoiceRevision=orderDetail.raw?.invoiceRevision;
  const canApproveRequest=modificationDecisionAllowed(pendingCustomerRequest,invoiceRevision,'approve');
  const canRejectRequest=modificationDecisionAllowed(pendingCustomerRequest,invoiceRevision,'reject');
  const requestComparisons = buildRequestFieldComparisons(pendingCustomerRequest, orderDetail.raw?.items);
  const latestAdjustment = Array.isArray(orderDetail.adjustments) ? orderDetail.adjustments[0] : null;
  const adjustmentNote = splitVendorAdjustmentNote(latestAdjustment?.vendorNote);
  const hasPendingVendorAdjustment = hasOpenVendorAdjustment(latestAdjustment);
  const shouldShowVendorAdjustmentBanner =
    Boolean(latestAdjustment) && !pendingCustomerRequest;
  const adjustmentChangesPrice = Boolean(
    latestAdjustment &&
      (
        (Array.isArray(latestAdjustment.removedItemNames) && latestAdjustment.removedItemNames.length > 0) ||
        (Array.isArray(latestAdjustment.addedItemNames) && latestAdjustment.addedItemNames.length > 0) ||
        (latestAdjustment.proposedGuestCount &&
          Number(latestAdjustment.proposedGuestCount) !== Number(orderDetail?.guests || 0))
      ),
  );

  async function handleOpenAdjustmentPage() {
    if (orderDetail.raw?.canAdjust !== true) {
      await showVendorErrorAlert(orderDetail.raw?.adjustmentIneligibilityReason || t("orders.adjustment.noAdjustableItems", { defaultValue: "Order adjustment is only available for menus that contain sub-items." }), t("orders.detail.adjustmentUnavailable", { defaultValue: "Adjustment unavailable" }));
      return;
    }
    if (hasActiveModification) {
      await showVendorErrorAlert(
        t("orders.detail.customerRequestPendingBlock", { defaultValue: "A customer modification request is already pending for this order. Please approve or reject it before requesting vendor-side changes." }),
        t("orders.detail.adjustmentUnavailable", { defaultValue: "Adjustment unavailable" }),
      );
      return;
    }

    if (hasPendingVendorAdjustment) {
      await showVendorErrorAlert(
        t("orders.detail.vendorAdjustmentPendingBlock", { defaultValue: "A vendor adjustment is already pending for this order. Please wait for the customer to respond before creating another one." }),
        t("orders.detail.adjustmentAlreadyPending", { defaultValue: "Adjustment already pending" }),
      );
      return;
    }

    navigate(`/orders/${encodeURIComponent(orderDetail?.rawId || resolvedOrderId || decodedOrderId)}/adjust`);
  }

  async function handleApproveModificationRequest() {
    if (!pendingCustomerRequest?.id || actionLock.current || savedDecisionId===pendingCustomerRequest.id) {
      return;
    }

    if(!canApproveRequest)return;
    actionLock.current=true;
    const confirmation = await confirmOrderStatusAction(
      t("orders.detail.approveModificationRequest", { defaultValue: "Approve modification request" }),
      orderDetail.displayId || orderDetail.id,
    );
    if (!confirmation.isConfirmed) {
      actionLock.current=false;
      return;
    }

    refreshSequence.current++;
    setIsResolvingRequest(true);

    try {
      const payload = await approveOrderModificationRequest({
        requestId: pendingCustomerRequest.id,
        expectedInvoiceRevision:invoiceRevision,
        idempotencyKey:decisionKey('approve',pendingCustomerRequest.id,invoiceRevision,''),
        note: t("orders.detail.vendorApprovedNote", { defaultValue: "Vendor approved the customer modification request." }),
      });
      setSavedDecisionId(pendingCustomerRequest.id);
      let refreshed=true;
      await refreshOrderDetail().catch(()=>{refreshed=false;});
      await showVendorSuccessToast(
        !refreshed?t("orders.detail.savedRefreshNeeded",{defaultValue:"Decision saved. Refresh the order to load the latest details."}):payload.message || t("orders.detail.customerRequestApproved", { defaultValue: "Customer modification request approved." }),
      );
    } catch (error) {
      await showVendorErrorAlert(
        error instanceof Error
          ? error.message
          : t("orders.detail.unableApproveModification", { defaultValue: "Unable to approve the modification request." }),
      );
    } finally {
      actionLock.current=false;
      setIsResolvingRequest(false);
    }
  }

  async function handleRejectModificationRequest() {
    if (!canRejectRequest || !pendingCustomerRequest?.id || actionLock.current || savedDecisionId===pendingCustomerRequest.id) {
      return;
    }

    actionLock.current=true;
    const response = await Swal.fire({
      title: t("orders.detail.rejectModificationTitle", { defaultValue: "Reject modification request?" }),
      text: t("orders.detail.rejectModificationText", { defaultValue: "Tell the customer why you cannot accept these changes." }),
      input: "textarea",
      inputPlaceholder: t("orders.detail.rejectionReasonPlaceholder", { defaultValue: "Enter rejection reason" }),
      inputAttributes: {
        "aria-label": t("orders.detail.rejectionReason", { defaultValue: "Rejection reason" }),
      },
      showCancelButton: true,
      confirmButtonText: t("orders.detail.rejectRequest", { defaultValue: "Reject request" }),
      cancelButtonText: t("orders.cancel", { defaultValue: "Cancel" }),
      confirmButtonColor: "#cf6e38",
      cancelButtonColor: "#d7cec6",
      background: "#fffaf6",
      color: "#201b17",
      inputValidator: (value) => {
        if (!`${value ?? ""}`.trim()) {
          return t("orders.detail.rejectionReasonRequired", { defaultValue: "A rejection reason is required." });
        }

        return undefined;
      },
    });

    if (!response.isConfirmed) {
      actionLock.current=false;
      return;
    }

    refreshSequence.current++;
    setIsResolvingRequest(true);

    try {
      const payload = await rejectOrderModificationRequest({
        requestId: pendingCustomerRequest.id,
        expectedInvoiceRevision:invoiceRevision,
        idempotencyKey:decisionKey('reject',pendingCustomerRequest.id,invoiceRevision,String(response.value??'').trim()),
        reason: `${response.value ?? ""}`.trim(),
      });
      setSavedDecisionId(pendingCustomerRequest.id);
      let refreshed=true;
      await refreshOrderDetail().catch(()=>{refreshed=false;});
      await showVendorSuccessToast(
        !refreshed?t("orders.detail.savedRefreshNeeded",{defaultValue:"Decision saved. Refresh the order to load the latest details."}):payload.message || t("orders.detail.customerRequestRejected", { defaultValue: "Customer modification request rejected." }),
      );
    } catch (error) {
      await showVendorErrorAlert(
        error instanceof Error
          ? error.message
          : t("orders.detail.unableRejectModification", { defaultValue: "Unable to reject the modification request." }),
      );
    } finally {
      actionLock.current=false;
      setIsResolvingRequest(false);
    }
  }

  async function handleLifecycleActionClick(action) {
    try {
      if (/accept/i.test(action.label)) {
        const result = await confirmOrderStatusAction(t("orders.accept", { defaultValue: "Accept order" }), orderDetail.displayId || orderDetail.id);
        if (!result.isConfirmed) {
          return;
        }

        await updateOrderStatus("Accepted", t("orders.orderAccepted", { id: orderDetail.displayId || orderDetail.id, defaultValue: `Order ${orderDetail.displayId || orderDetail.id} accepted.` }));
        return;
      }

      if (/reject/i.test(action.label)) {
        const isNo = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "nb");
        const result = await Swal.fire({
          icon: "warning",
          title: isNo ? "Avvis bestilling?" : "Reject order?",
          text: isNo
            ? "Kunden får full refusjon og ser begrunnelsen din. Skriv inn en begrunnelse:"
            : "The customer will receive a full refund and see your reason. Please enter a reason:",
          input: "textarea",
          inputPlaceholder: isNo ? "Skriv begrunnelse..." : "Enter reason...",
          inputValidator: (v) =>
            String(v || "").trim().length >= 3
              ? undefined
              : isNo
                ? "Begrunnelse er påkrevd (minst 3 tegn)."
                : "A reason is required (at least 3 characters).",
          showCancelButton: true,
          confirmButtonText: isNo ? "Avvis bestilling" : "Reject order",
          cancelButtonText: isNo ? "Avbryt" : "Cancel",
          confirmButtonColor: "#c94b2d",
        });
        if (!result.isConfirmed) {
          return;
        }

        await updateOrderStatus(
          "Canceled",
          t("orders.orderRejected", { id: orderDetail.displayId || orderDetail.id, defaultValue: `Order ${orderDetail.displayId || orderDetail.id} rejected.` }),
          String(result.value || "").trim(),
        );
        navigate("/orders");
      }
    } catch (error) {
      await showVendorErrorAlert(
        error instanceof Error ? error.message : t("orders.unableUpdate", { defaultValue: t("orders.unableUpdate", { defaultValue: "Unable to update the order right now." }) }),
      );
    }
  }

  async function handleConfirmedActionClick(action) {
    try {
      if (action?.requestAdjustment || /request changes/i.test(action?.label || "")) {
        await handleOpenAdjustmentPage();
        return;
      }

      const nextStatus = getStatusFromActionLabel(action.label);
      let reasonNote = "";
      if (nextStatus === "Canceled" || /reject|cancel|avvis|kanseller/i.test(action?.label || "")) {
        const isNo = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "nb");
        const isReject = /reject|avvis/i.test(action?.label || "");
        const result = await Swal.fire({
          icon: "warning",
          title: isReject
            ? (isNo ? "Avvis bestilling?" : "Reject order?")
            : (isNo ? "Kanseller bestilling?" : "Cancel order?"),
          text: isNo
            ? "Advarsel: Kunden får 100 % refusjon og leverandørutbetaling blir 0 kr. Begrunnelse er påkrevd:"
            : "Warning: The customer gets a 100% refund and vendor payout is 0 kr. A reason is required:",
          input: "textarea",
          inputPlaceholder: isNo ? "Skriv begrunnelse..." : "Enter reason...",
          inputValidator: (v) =>
            String(v || "").trim().length >= 3
              ? undefined
              : isNo
                ? "Begrunnelse er påkrevd (minst 3 tegn)."
                : "A reason is required (at least 3 characters).",
          showCancelButton: true,
          confirmButtonText: isReject
            ? (isNo ? "Avvis bestilling" : "Reject order")
            : (isNo ? "Bekreft kansellering" : "Confirm cancellation"),
          cancelButtonText: isNo ? "Avbryt" : "Cancel",
          confirmButtonColor: "#c94b2d",
        });
        if (!result.isConfirmed) {
          return;
        }
        reasonNote = String(result.value || "").trim();
      } else {
        const result = await confirmOrderStatusAction(action.label, orderDetail.displayId || orderDetail.id);
        if (!result.isConfirmed) {
          return;
        }
      }

      await updateOrderStatus(
        nextStatus,
        t("orders.statusUpdatedToAction", { id: orderDetail.displayId || orderDetail.id, action: action.label.toLowerCase(), defaultValue: `${orderDetail.displayId || orderDetail.id} updated to ${action.label.toLowerCase()}.` }),
        reasonNote,
      );
    } catch (error) {
      await showVendorErrorAlert(
        error instanceof Error ? error.message : t("orders.unableUpdate", { defaultValue: "Unable to update the order right now." }),
      );
    }
  }

  async function handleManualStatusSelect(nextStatus) {
    try {
      let reasonNote = "";
      if (String(nextStatus || "").toLowerCase().includes("cancel")) {
        const isNo = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "nb");
        const result = await Swal.fire({
          icon: "warning",
          title: isNo ? "Kanseller bestilling?" : "Cancel order?",
          text: isNo
            ? "Advarsel: Hvis leverandøren kansellerer, får kunden 100 % refusjon og leverandørutbetaling blir 0 kr. Begrunnelse er påkrevd:"
            : "Warning: If the vendor cancels, the customer gets a 100% refund and vendor payout is 0 kr. A reason is required:",
          input: "textarea",
          inputPlaceholder: isNo ? "Skriv begrunnelse..." : "Enter cancellation reason...",
          inputValidator: (v) =>
            String(v || "").trim().length >= 3
              ? undefined
              : isNo
                ? "Begrunnelse er påkrevd (minst 3 tegn)."
                : "A reason is required (at least 3 characters).",
          showCancelButton: true,
          confirmButtonText: isNo ? "Bekreft kansellering" : "Confirm cancellation",
          cancelButtonText: isNo ? "Avbryt" : "Cancel",
          confirmButtonColor: "#c94b2d",
        });
        if (!result.isConfirmed) {
          return;
        }
        reasonNote = String(result.value || "").trim();
      }
      await updateOrderStatus(
        nextStatus,
        t("orders.statusUpdatedToAction", { id: orderDetail.displayId || orderDetail.id, action: nextStatus.toLowerCase(), defaultValue: `${orderDetail.displayId || orderDetail.id} updated to ${nextStatus.toLowerCase()}.` }),
        reasonNote,
      );
    } catch (error) {
      await showVendorErrorAlert(
        error instanceof Error ? error.message : i18n.t("vendorMessages.updateOrderFailed"),
      );
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <header className="flex flex-col gap-1">
        <Link className="inline-flex items-center gap-1 text-[13px] font-bold text-[#cf6e38] no-underline transition hover:underline" to="/orders">
          <ChevronLeft size={16} />
          {t("orders.backToOrders", { defaultValue: "Back to Orders" })}
        </Link>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="m-0 text-[34px] font-bold leading-tight tracking-[-0.04em] text-[#19130f]">
            {t("orders.detail.orderPrefix", { defaultValue: "Order" })}{" "}<span>{orderDetail.displayId || orderDetail.id}</span>
          </h1>
          <span className="inline-flex rounded-full border border-[#ead2c2] bg-[#fff3ec] px-3 py-1 text-xs font-bold text-[#a84d25]">{t(`orders.${({ New: 'new', Accepted: 'accepted', Preparing: 'preparing', Ready: 'ready', 'Out for delivery': 'outForDelivery', Delivered: 'delivered', Canceled: 'canceled', Modified: 'modified' })[orderDetail.status] || 'detail.unknown'}`, { defaultValue: orderDetail.status })}</span>
          <OrderOfferBadge orderId={orderDetail.rawId || decodedOrderId}/><p className="m-0 text-[12px] font-semibold text-[#8a7a6d]">
            {orderDetail.date} | {orderDetail.time}
          </p>
          <button
            className="inline-flex items-center gap-2 rounded-[8px] border border-[#d8c9be] bg-white px-3 py-2 text-[12px] font-extrabold text-[#2b231e] transition hover:border-[#cf6e38] hover:text-[#cf6e38]"
            onClick={() => printVendorOrder(orderDetail)}
            type="button"
          >
            <Printer size={15} /> {t("orders.detail.printOrder", { defaultValue: "Print Order" })}
          </button>
        </div>
      </header>

      {shouldShowVendorAdjustmentBanner ? (
        <div className="rounded-[14px] border border-[#f8d9c4] bg-[linear-gradient(180deg,#fff8f3_0%,#fffdfb_100%)] p-4 shadow-[0_6px_18px_rgba(42,27,18,0.06)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#cf6e38]">
                {t("orders.detail.adjustmentPending", { defaultValue: "Adjustment Pending" })}
              </p>
              <h2 className="m-0 text-[18px] font-extrabold text-[#1c1510]">
                {t("orders.detail.adjustmentSubmittedTitle", { defaultValue: "Customer-facing change request has been submitted for this order." })}
              </h2>
              <p className="m-0 text-[13px] font-semibold text-[#7a6d63]">
                {t("orders.detail.adjustmentSubmittedDescription", { defaultValue: "The original order stays visible until the adjustment is accepted and applied." })}
              </p>
            </div>
            <div className="rounded-full bg-[#fff1e8] px-3 py-1 text-[12px] font-extrabold text-[#cf6e38]">
              {modificationStatusLabel(latestAdjustment.status || "PENDING", (en, no) => /^(no|nb|nn)/i.test(i18n.resolvedLanguage || i18n.language) ? no : en)}
            </div>
          </div>

          {adjustmentNote.includedDishReplacements.length ? (
            <div className="mt-3 rounded-[12px] border border-[#f1c7af] bg-[linear-gradient(135deg,#fff8f3_0%,#fffdfb_100%)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.1em] text-[#c25b2c]">{t("orders.detail.includedDishReplacements", { defaultValue: "Included dish replacements" })}</p>
                  <p className="mt-1 text-[13px] leading-5 text-[#745d50]">{t("orders.detail.includedDishReplacementsHelp", { defaultValue: "These dishes will be changed within the existing menu price." })}</p>
                </div>
                <span className="rounded-full bg-[#fff0e7] px-2.5 py-1 text-[11px] font-extrabold text-[#c25b2c]">{t("orders.detail.replacementsCount", { count: adjustmentNote.includedDishReplacements.length, defaultValue: `${adjustmentNote.includedDishReplacements.length} replacements` })}</span>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {adjustmentNote.includedDishReplacements.map((item, index) => (
                  <article key={`${item.previousDish}-${index}`} className="rounded-[10px] border border-[#f0dacb] bg-white p-3">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#a18979]">{t("orders.detail.wasIncluded", { defaultValue: "Was included" })}</p>
                    <p className="mt-1 text-[13px] font-bold leading-5 text-[#7d5542] line-through">{item.previousDish}</p>
                    <div className="my-2 h-px bg-[#f1e4da]" />
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#5d8b68]">{t("orders.detail.replaceWith", { defaultValue: "Replace with" })}</p>
                    <p className="mt-1 text-[13px] font-extrabold leading-5 text-[#243a2b]">{item.replacementDish}</p>
                  </article>
                ))}
              </div>
            </div>
          ) : adjustmentNote.requestedDishChanges.length ? (
            <div className="mt-3 rounded-[12px] border border-[#f1c7af] bg-[linear-gradient(135deg,#fff8f3_0%,#fffdfb_100%)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.1em] text-[#c25b2c]">{t("orders.detail.requestedDishChanges", { defaultValue: "Requested dish changes" })}</p>
                  <p className="mt-1 text-[13px] leading-5 text-[#745d50]">{t("orders.detail.requestedDishChangesHelp", { defaultValue: "The vendor has requested changes to these included dishes. No full menu item is being removed." })}</p>
                </div>
                <span className="rounded-full bg-[#fff0e7] px-2.5 py-1 text-[11px] font-extrabold text-[#c25b2c]">{t("orders.detail.selectedCount", { count: adjustmentNote.requestedDishChanges.length, defaultValue: `${adjustmentNote.requestedDishChanges.length} selected` })}</span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {adjustmentNote.requestedDishChanges.map((item) => (
                  <div key={item} className="rounded-[8px] border border-[#f0dacb] bg-white px-3 py-2 text-[13px] font-semibold text-[#3f3028]">
                    {item}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {adjustmentChangesPrice &&
          (typeof latestAdjustment.oldTotal === "number" || typeof latestAdjustment.newTotal === "number") ? (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div className="rounded-[10px] border border-[#efe6de] bg-white p-3 text-[13px] font-semibold text-[#2b231e]">
                <span className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#8a7a6d]">
                  {t("orders.detail.currentTotal", { defaultValue: "Current Total" })}
                </span>
                {formatMoney(latestAdjustment.oldTotal || 0)}
              </div>
              <div className="rounded-[10px] border border-[#efe6de] bg-white p-3 text-[13px] font-semibold text-[#cf6e38]">
                <span className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#8a7a6d]">
                  {t("orders.detail.proposedTotal", { defaultValue: "Proposed Total" })}
                </span>
                {formatMoney(latestAdjustment.newTotal || 0)}
              </div>
            </div>
          ) : null}

          {adjustmentNote.vendorNote ? (
            <div className="mt-3 rounded-[10px] border border-[#efe6de] bg-white p-3">
              <span className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#8a7a6d]">
                {t("orders.detail.vendorNote", { defaultValue: "Vendor Note" })}
              </span>
              <p className="mt-2 whitespace-pre-line text-[13px] font-semibold leading-[1.6] text-[#2b231e]">
                {adjustmentNote.vendorNote}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {pendingCustomerRequest ? (
        <div className="rounded-[14px] border border-[#f8d9c4] bg-[linear-gradient(180deg,#fff8f3_0%,#fffdfb_100%)] p-4 shadow-[0_6px_18px_rgba(42,27,18,0.06)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#cf6e38]">
                {t("orders.detail.customerModificationRequest", { defaultValue: "Customer Modification Request" })}
              </p>
              <h2 className="m-0 text-[18px] font-extrabold text-[#1c1510]">
                {t("orders.detail.customerRequestedChanges", { defaultValue: "The customer requested changes to this order." })}
              </h2>
              <p className="m-0 text-[13px] font-semibold text-[#7a6d63]">
                {t("orders.detail.reviewRequestedChanges", { defaultValue: "Review the requested changes below, then approve or reject them." })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pendingCustomerRequest.expiresOn ? (() => {
                const ms = new Date(pendingCustomerRequest.expiresOn).getTime() - Date.now();
                const isNo = /^(no|nb|nn)/i.test(i18n.resolvedLanguage || i18n.language || "");
                if (Number.isNaN(ms)) return null;
                const mins = Math.max(0, Math.floor(ms / 60000));
                const hrs = Math.floor(mins / 60);
                const remMins = mins % 60;
                const label = ms <= 0
                  ? (isNo ? "Frist utløpt" : "Deadline expired")
                  : (isNo ? `Svar innen: ${hrs}t ${remMins}m` : `Respond within: ${hrs}h ${remMins}m`);
                return (
                  <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[12px] font-bold text-amber-900">
                    ⏱ {label}
                  </span>
                );
              })() : null}
              <div className="rounded-full bg-[#fff1e8] px-3 py-1 text-[12px] font-extrabold text-[#cf6e38]">
                {modificationStatusLabel(pendingCustomerRequest.status || "PENDING", (en, no) => /^(no|nb|nn)/i.test(i18n.resolvedLanguage || i18n.language) ? no : en)}
              </div>
            </div>
          </div>

          {requestComparisons.length > 0 ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {requestComparisons.map((field) => (
                <div
                  key={field.id}
                  className="rounded-[10px] border border-[#efe6de] bg-white p-3"
                >
                  <p className="m-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-[#8a7a6d]">
                    {field.label}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <p className="text-[12px] text-[#8a7a6d]">{t("orders.detail.current", { defaultValue: "Current" })}</p>
                      <p className="mt-1 break-words text-[14px] font-semibold text-[#2b231e]">{formatRequestValue(field.current, t)}</p>
                    </div>
                    <div className="min-w-0 border-l border-[#efe6de] pl-3">
                      <p className="text-[12px] text-[#cf6e38]">{t("orders.detail.requested", { defaultValue: "Requested" })}</p>
                      <p className="mt-1 break-words text-[14px] font-semibold text-[#2b231e]">{formatRequestValue(field.requested, t)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-[10px] border border-[#efe6de] bg-white p-3 text-[13px] font-semibold text-[#2b231e]">
              {t("orders.detail.noCustomerChanges", { defaultValue: "This customer request does not include any changes to review yet." })}
            </div>
          )}

          {`${pendingCustomerRequest?.customerNote ?? ""}`.trim() ? (
            <div className="mt-3 rounded-[10px] border border-[#efe6de] bg-white p-3">
              <span className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#8a7a6d]">
                {t("orders.detail.customerNote", { defaultValue: "Customer Note" })}
              </span>
              <p className="mt-2 whitespace-pre-line text-[13px] font-semibold leading-[1.6] text-[#2b231e]">
                {pendingCustomerRequest.customerNote}
              </p>
            </div>
          ) : null}

          <ModificationPriceReview request={pendingCustomerRequest}/>
          {savedDecisionId===pendingCustomerRequest.id && <p role="status" className="mt-3 text-[14px]!">{t("orders.detail.savedRefreshNeeded",{defaultValue:"Decision saved. Refresh the order to load the latest details."})}</p>}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={isResolvingRequest||!canApproveRequest||savedDecisionId===pendingCustomerRequest.id}
              onClick={handleApproveModificationRequest}
              className={`rounded-[10px] px-4 py-2.5 text-[13px] font-extrabold text-white transition ${
                isResolvingRequest
                  ? "cursor-not-allowed bg-[#d7c5b9]"
                  : "cursor-pointer bg-[#cf6e38] hover:bg-[#bb602d]"
              }`}
            >
              {isResolvingRequest ? t("orders.updating", { defaultValue: "Updating..." }) : t("orders.detail.approveRequest", { defaultValue: "Approve Request" })}
            </button>
            <button
              type="button"
              disabled={isResolvingRequest||!canRejectRequest||savedDecisionId===pendingCustomerRequest.id}
              onClick={handleRejectModificationRequest}
              className={`rounded-[10px] border px-4 py-2.5 text-[13px] font-extrabold transition ${
                isResolvingRequest
                  ? "cursor-not-allowed border-[#eadfd5] bg-[#f7f2ed] text-[#9b8f84]"
                  : "cursor-pointer border-[#e7c9bb] bg-white text-[#c4551d] hover:bg-[#fff6f2]"
              }`}
            >
              {t("orders.detail.rejectRequest", { defaultValue: "Reject Request" })}
            </button>
          </div>
        </div>
      ) : null}

      {!pendingCustomerRequest && recentCustomerRequest && !completedCustomerRequest && <section className="rounded-xl border border-[#e7ded5] bg-white p-4"><h2 className="text-[18px]! font-semibold">{/^(no|nb|nn)/i.test(i18n.resolvedLanguage||i18n.language)?'Siste endringsforespørsel':'Latest customer change request'}</h2><p role="status" className="mt-2 inline-flex rounded-md bg-slate-700 px-3 py-1 text-[14px]! font-semibold text-white">{modificationStatusLabel(recentCustomerRequest.status,(en,no)=>/^(no|nb|nn)/i.test(i18n.resolvedLanguage||i18n.language)?no:en)}</p><ModificationPriceReview request={recentCustomerRequest}/>{recentCustomerRequest.rejectionReason && <p className="mt-3 whitespace-pre-line text-[14px]!">{recentCustomerRequest.rejectionReason}</p>}</section>}
      {completedCustomerRequest && Number(recentCustomerRequest.outstandingGap)>0 && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">{/^(no|nb|nn)/i.test(i18n.resolvedLanguage||i18n.language)?'Endringen er gjennomført, men betalingsopplysningene må kontrolleres. Kontakt kundestøtte.':'The change was applied, but the payment details need to be checked. Contact support.'}</p>}
      <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(260px,0.95fr)] gap-3 max-[1180px]:grid-cols-1">
        <div className="flex flex-col gap-3">
          <CustomerInfoPanel customer={orderDetail.customer} orderId={orderDetail.rawId} />
          <LogisticsPanel logistics={orderDetail.logistics} />
          <OrderItemsPanel
            addOns={orderDetail.addOns}
            note={orderDetail.note}
            order={orderDetail}
            orderId={decodedOrderId}
            orderItem={orderDetail.orderItem}
          />
        </div>

        <aside className="flex flex-col gap-3">
          {isAcceptedView ? (
            <ConfirmedLifecyclePanel
              actions={confirmedLifecycleActions}
              currentStatus={orderDetail.status}
              onActionClick={handleConfirmedActionClick}
              onOrderAdjustmentClick={
                canOpenAdjustment
                  ? handleOpenAdjustmentPage
                  : undefined
              }
              onStatusSelect={handleManualStatusSelect}
            />
          ) : (
            <LifecyclePanel
              orderId={orderDetail.rawId || decodedOrderId}
              actions={lifecycleActions}
              onActionClick={handleLifecycleActionClick}
              onOrderAdjustmentClick={
                canOpenAdjustment
                  ? handleOpenAdjustmentPage
                  : undefined
              }
            />
          )}
          <FinancialSummaryPanel summary={orderDetail.financialSummary} order={orderDetail} />
          <ModificationSettlementNotice orderId={orderDetail.raw?.id || orderId}/>
          <OrderSlaAndCancellationCard
            orderDetail={orderDetail}
            pendingCustomerRequest={pendingCustomerRequest}
            onDeadlineExpired={() => refreshOrderDetail({ silent: true }).catch(() => {})}
          />
          {orderDetail.raw?.clientOrder?.id && <PaymentLifecyclePanel readOnly orderId={orderDetail.raw.clientOrder.id}/>}
        </aside>
      </div>
    </section>
  );
}




