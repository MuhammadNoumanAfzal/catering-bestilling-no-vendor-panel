import { requireVendorPaymentEligibility } from '../utils/vendorPaymentGate.js';
import { validateModificationDecision } from '../utils/modificationReview.js';
import { persistVendorOrderStatus } from "../utils/orderLifecycle.js";
import { executeProtectedGraphqlRequest } from "../../../app/api/protectedGraphqlClient";
import {
  APPROVE_ORDER_MODIFICATION_REQUEST_MUTATION,
  CREATE_VENDOR_ORDER_ADJUSTMENT_MUTATION,
  GET_VENDOR_ORDER_MODIFICATION_REQUESTS_QUERY,
  GET_VENDOR_ORDER_DETAIL_ENRICHED_QUERY,
  GET_VENDOR_ORDER_DETAIL_QUERY,
  GET_VENDOR_ORDER_DETAIL_WITH_CUSTOMER_TYPE_QUERY,
  GET_VENDOR_ORDERS_QUERY,
  GET_VENDOR_UPCOMING_ORDERS_QUERY,
  SEARCH_VENDOR_ADJUSTMENT_ITEMS_QUERY,
  SEARCH_VENDOR_ADJUSTMENT_ITEMS_BASIC_QUERY,
  REJECT_ORDER_MODIFICATION_REQUEST_MUTATION,
  UPDATE_VENDOR_ORDER_STATUS_MUTATION,
  GET_VENDOR_CUSTOMER_ORDER_HISTORY_QUERY,
} from "./orderQueries";
import { resolveMediaUrl } from "../../menu/api/menuMappers";

const PAGE_SIZE = 100;

function isGraphqlFieldContractError(error) {
  return /cannot query field/i.test(String(error?.message || ""));
}

function flattenOrderAddressSnapshot(addressValue) {
  if (typeof addressValue === "string") {
    return {
      deliveryAddress: addressValue.trim(),
      deliverySuite: "",
      deliveryCity: "",
      deliveryPostalCode: "",
    };
  }

  if (!addressValue || typeof addressValue !== "object") {
    return {
      deliveryAddress: "",
      deliverySuite: "",
      deliveryCity: "",
      deliveryPostalCode: "",
    };
  }

  return {
    deliveryAddress: `${addressValue.addressLine1 ?? addressValue.address ?? ""}`.trim(),
    deliverySuite: `${addressValue.addressLine2 ?? addressValue.unitFloor ?? ""}`.trim(),
    deliveryCity: `${addressValue.city ?? ""}`.trim(),
    deliveryPostalCode: `${addressValue.postalCode ?? addressValue.postCode ?? ""}`.trim(),
  };
}

function mapVendorModificationRequest(request) {
  if (!request || typeof request !== "object") {
    return null;
  }

  let parsedRequestedChanges = request.requestedChanges;
  if (typeof parsedRequestedChanges === "string") {
    try {
      parsedRequestedChanges = JSON.parse(parsedRequestedChanges);
    } catch {
      parsedRequestedChanges = {};
    }
  }
  if (!parsedRequestedChanges || typeof parsedRequestedChanges !== "object") {
    parsedRequestedChanges = {};
  }

  const requestedAddress = flattenOrderAddressSnapshot(
    request.proposedSnapshot?.deliveryAddress ?? parsedRequestedChanges?.deliveryAddress,
  );
  const currentAddress = flattenOrderAddressSnapshot(request.currentSnapshot?.deliveryAddress);

  return {
    ...request,
    customerNote: request.customerNote || request.vendorNote || "",
    rawRequestedChanges: parsedRequestedChanges,
    requestedChanges: {
      ...parsedRequestedChanges,
      ...(request.proposedSnapshot || {}),
      items: parsedRequestedChanges.items || null,
      ...requestedAddress,
    },
    currentSnapshot: {
      ...(request.currentSnapshot || {}),
      ...currentAddress,
    },
    proposedSnapshot: {
      ...(request.proposedSnapshot || {}),
      ...requestedAddress,
    },
  };
}

function unwrapMutationResult(result, key, fallbackMessage) {
  const payload = result?.[key];

  if (!payload?.success) {
    throw new Error(payload?.message || fallbackMessage);
  }

  return payload;
}

export async function getVendorOrdersPage(variables = {}) {
  let query = GET_VENDOR_ORDERS_QUERY;
  try {
    const data = await executeProtectedGraphqlRequest('query VendorPaymentGateCapability { paymentCapabilities { apiVersion supportsVendorOrderPaymentGate } }');
    if (data?.paymentCapabilities?.supportsVendorOrderPaymentGate === true) query = query.replace('customerPaymentStatus', 'customerPaymentStatus vendorVisibility canVendorAccept vendorAcceptIneligibilityReason invoiceNumberStatus');
  } catch { /* Keep the order list readable on older servers. */ }
  return executeProtectedGraphqlRequest(query, {
    first: PAGE_SIZE,
    ...variables,
  });
}

export function getVendorUpcomingOrdersPage(variables = {}) {
  return executeProtectedGraphqlRequest(GET_VENDOR_UPCOMING_ORDERS_QUERY, {
    first: PAGE_SIZE,
    ...variables,
  });
}

export async function getAllVendorOrders(variables = {}) {
  const allEdges = [];
  let after = null;
  let summary = null;
  let totalCount = 0;

  while (true) {
    const result = await getVendorOrdersPage({
      ...variables,
      after,
    });
    const connection = result?.vendorOrders || result?.orders;
    const edges = Array.isArray(connection?.edges) ? connection.edges : [];

    if (summary == null) {
      summary = result?.vendorOrderSummary ?? null;
    }

    totalCount = Number(connection?.totalCount) || totalCount;
    allEdges.push(...edges);

    if (!connection?.pageInfo?.hasNextPage || !connection?.pageInfo?.endCursor) {
      break;
    }

    after = connection.pageInfo.endCursor;
  }

  return {
    vendorOrderSummary: summary,
    orders: {
      edges: allEdges,
      totalCount,
    },
  };
}

export async function getAllVendorUpcomingOrders(variables = {}) {
  const allEdges = [];
  let after = null;
  let totalCount = 0;

  while (true) {
    const result = await getVendorUpcomingOrdersPage({
      ...variables,
      after,
    });
    const connection = result?.vendorUpcomingOrders;
    const edges = Array.isArray(connection?.edges) ? connection.edges : [];

    totalCount = Number(connection?.totalCount) || totalCount;
    allEdges.push(...edges);

    if (!connection?.pageInfo?.hasNextPage || !connection?.pageInfo?.endCursor) {
      break;
    }

    after = connection.pageInfo.endCursor;
  }

  return {
    vendorUpcomingOrders: {
      edges: allEdges,
      totalCount,
    },
  };
}

export async function getVendorOrderDetail(id) {
  const variables = { orderId: id };

  try {
    return await executeProtectedGraphqlRequest(GET_VENDOR_ORDER_DETAIL_ENRICHED_QUERY, variables);
  } catch (error) {
    if (!isGraphqlFieldContractError(error)) {
      throw error;
    }
  }

  try {
    return await executeProtectedGraphqlRequest(
      GET_VENDOR_ORDER_DETAIL_WITH_CUSTOMER_TYPE_QUERY,
      variables,
    );
  } catch (error) {
    if (!isGraphqlFieldContractError(error)) {
      throw error;
    }
  }

  try {
    return await executeProtectedGraphqlRequest(GET_VENDOR_ORDER_DETAIL_QUERY, variables);
  } catch (error) {
    // Older schemas may not yet expose adjustment eligibility fields. Keep the
    // order readable, but do not infer permission to adjust without them.
    if (!isGraphqlFieldContractError(error) || !/canAdjust|adjustmentIneligibilityReason|hasMenuItems/i.test(String(error?.message || ""))) throw error;
    const compatibilityQuery = GET_VENDOR_ORDER_DETAIL_QUERY.replace(/^\s*(?:canAdjust|adjustmentIneligibilityReason|hasMenuItems)\s*$/gm, "");
    return executeProtectedGraphqlRequest(compatibilityQuery, variables);
  }
}

function getVendorOrderNode(result) {
  return result?.vendorOrder || result?.order || null;
}

export async function getVendorOrderDetailWithResolvedId(reference) {
  const requestedId = String(reference || "").trim();
  const directResult = await getVendorOrderDetail(requestedId);
  const directOrder = getVendorOrderNode(directResult);

  if (directOrder?.id) {
    return { result: directResult, orderId: String(directOrder.id) };
  }

  if (!requestedId) {
    return { result: directResult, orderId: requestedId };
  }

  const listResult = await getAllVendorOrders({ search: requestedId });
  const candidates = Array.isArray(listResult?.orders?.edges)
    ? listResult.orders.edges.map((edge) => edge?.node).filter(Boolean)
    : [];
  const normalizedReference = requestedId.toLowerCase();
  const matchedOrder = candidates.find((order) =>
    [order?.id, order?.invoiceNumber, order?.orderNumber]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase() === normalizedReference),
  );

  if (!matchedOrder?.id) {
    return { result: directResult, orderId: requestedId };
  }

  const resolvedResult = await getVendorOrderDetail(String(matchedOrder.id));
  return { result: resolvedResult, orderId: String(matchedOrder.id) };
}

export async function getVendorOrderModificationRequests(orderId) {
  const result = await executeProtectedGraphqlRequest(
    GET_VENDOR_ORDER_MODIFICATION_REQUESTS_QUERY,
    { orderId },
  );

  return Array.isArray(result?.vendorOrderModificationRequests)
    ? result.vendorOrderModificationRequests.map(mapVendorModificationRequest).filter(Boolean)
    : [];
}

export async function updateVendorOrderStatus(input) {
  if (["CONFIRMED", "ACCEPTED", "ACCEPT"].includes(String(input.status).toUpperCase())) {
    await requireVendorPaymentEligibility(executeProtectedGraphqlRequest, input.id);
  }
  return persistVendorOrderStatus(async ({ id, status, note }) => {
    const result = await executeProtectedGraphqlRequest(UPDATE_VENDOR_ORDER_STATUS_MUTATION, { id, status, note });
    return unwrapMutationResult(result, "updateVendorOrderStatus", "Unable to update the order status.");
  }, input);
}

export async function createVendorOrderAdjustment(input) {
  const result = await executeProtectedGraphqlRequest(
    CREATE_VENDOR_ORDER_ADJUSTMENT_MUTATION,
    { input },
  );

  return (
    result?.createVendorOrderAdjustment || {
      success: false,
      message: "Unable to create the order adjustment.",
      errors: [],
      adjustment: null,
    }
  );
}

export async function approveOrderModificationRequest({ requestId, note = "", expectedInvoiceRevision, idempotencyKey }) {
  validateModificationDecision({requestId,expectedInvoiceRevision,idempotencyKey});
  const result = await executeProtectedGraphqlRequest(
    APPROVE_ORDER_MODIFICATION_REQUEST_MUTATION,
    { requestId, note: note || null, expectedInvoiceRevision, idempotencyKey },
  );

  return unwrapMutationResult(
    result,
    "approveOrderModificationRequest",
    "Unable to approve the modification request.",
  );
}

export async function rejectOrderModificationRequest({ requestId, reason, expectedInvoiceRevision, idempotencyKey }) {
  validateModificationDecision({requestId,expectedInvoiceRevision,idempotencyKey});
  const result = await executeProtectedGraphqlRequest(
    REJECT_ORDER_MODIFICATION_REQUEST_MUTATION,
    { requestId, reason, expectedInvoiceRevision, idempotencyKey },
  );

  return unwrapMutationResult(
    result,
    "rejectOrderModificationRequest",
    "Unable to reject the modification request.",
  );
}

function mapVendorAdjustmentItem(item) {
  return {
    id: item.id,
    backendId: item.id,
    name: item.name || item.title || "Item",
    serves: "",
    price: Number(item.priceWithTax ?? item.price) || 0,
    image: resolveMediaUrl(
      item.coverImage || item.image || item.imageUrl || item.photo || "",
    ),
    description: item.description || "",
  };
}

export async function searchVendorAdjustmentItems({ search, first = 10 }) {
  const variables = { search, first };
  let result;

  try {
    result = await executeProtectedGraphqlRequest(
      SEARCH_VENDOR_ADJUSTMENT_ITEMS_QUERY,
      variables,
    );
  } catch (error) {
    if (!isGraphqlFieldContractError(error)) {
      throw error;
    }

    result = await executeProtectedGraphqlRequest(
      SEARCH_VENDOR_ADJUSTMENT_ITEMS_BASIC_QUERY,
      variables,
    );
  }

  const edges = Array.isArray(result?.vendorAdjustmentItems?.edges)
    ? result.vendorAdjustmentItems.edges
    : [];

  return edges
    .map((edge) => edge?.node)
    .filter(Boolean)
    .map(mapVendorAdjustmentItem);
}

export function getVendorCustomerOrderHistory({ orderId, customerId }) {
  return executeProtectedGraphqlRequest(GET_VENDOR_CUSTOMER_ORDER_HISTORY_QUERY, {
    orderId,
    customerId,
  });
}
