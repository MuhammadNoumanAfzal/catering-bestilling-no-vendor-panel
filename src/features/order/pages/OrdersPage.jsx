/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import OrderMetricCard from "../components/OrderMetricCard";
import OrderPagination from "../components/OrderPagination";
import OrdersTable from "../components/OrdersTable";
import OrderTabs from "../components/OrderTabs";
import OrderDetailModal from "../components/OrderDetailModal";
import { getVendorDashboard } from "../../dashboard/api/dashboardApi";
import {
  getVendorOrdersPage,
  getVendorUpcomingOrdersPage,
  updateVendorOrderStatus,
} from "../api/orderApi";
import {
  createOrderMetrics,
  createOrderTabs,
  getStatusMutationValue,
  mapVendorOrderSummary,
  mapVendorOrdersResult,
  normalizeBackendStatus,
} from "../api/orderMappers";
import { clearPendingAdjustment } from "../utils/pendingAdjustments";
import { sortOrderRows } from "../utils/orderSorting.js";
import VendorPageLoadingState from "../../../components/shared/VendorPageLoadingState";
import {
  confirmOrderStatusAction,
  showOrderStatusUpdated,
  showVendorErrorAlert,
} from "../../../utils/vendorAlerts";

const PAGE_SIZE = 10;
const DEFAULT_UPCOMING_HOURS = 4;
const orderListCache = new Map();

function normalizeLabel(value) {
  return String(value || "").toLowerCase().replace(/\s+/g, "");
}

function parseOrderDateString(dateStr) {
  if (!dateStr || /unavailable/i.test(dateStr)) return new Date(Number.NaN);

  const parsed = new Date(dateStr);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed;
  }

  const parts = dateStr.trim().split(/\s+/);
  if (parts.length === 3) {
    const day = Number.parseInt(parts[0], 10);
    const monthName = parts[1].toLowerCase();
    const year = Number.parseInt(parts[2], 10);
    const months = [
      "january",
      "february",
      "march",
      "april",
      "may",
      "june",
      "july",
      "august",
      "september",
      "october",
      "november",
      "december",
    ];
    const monthIndex = months.indexOf(monthName);

    if (monthIndex >= 0 && Number.isFinite(day) && Number.isFinite(year)) {
      return new Date(year, monthIndex, day);
    }
  }

  return new Date(Number.NaN);
}

function parseOrderDateTime(row) {
  const rawDate =
    row?.eventDateRaw ||
    row?.raw?.eventDate ||
    row?.raw?.deliveryDate ||
    row?.raw?.placedAt ||
    row?.raw?.createdOn ||
    "";
  const rawTime = row?.time || row?.raw?.eventTime || "";

  if (rawDate) {
    const normalizedTime = /^\d{2}:\d{2}(:\d{2})?$/.test(String(rawTime).trim())
      ? String(rawTime).trim()
      : "00:00:00";
    const isoCandidate = `${rawDate}T${normalizedTime.length === 5 ? `${normalizedTime}:00` : normalizedTime}`;
    const parsedIso = new Date(isoCandidate);

    if (!Number.isNaN(parsedIso.getTime())) {
      return parsedIso;
    }
  }

  const fallbackDate = parseOrderDateString(row?.date);
  if (Number.isNaN(fallbackDate.getTime())) {
    return fallbackDate;
  }

  const timeMatch = String(rawTime || "").match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (timeMatch) {
    fallbackDate.setHours(
      Number.parseInt(timeMatch[1], 10),
      Number.parseInt(timeMatch[2], 10),
      Number.parseInt(timeMatch[3] || "0", 10),
      0,
    );
  }

  return fallbackDate;
}

function getStatusFromActionLabel(label) {
  return normalizeBackendStatus(label);
}

function toIsoDateString(date) {
  return date.toISOString().split("T")[0];
}

function buildBackendDateFilters(selectedFilter, fromDate, toDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (selectedFilter === "Custom Date" && fromDate && toDate) {
    return {
      dateFrom: fromDate,
      dateTo: toDate,
    };
  }

  const rollingDayRanges = {
    "Last 7 Days": 6,
    "Last 14 Days": 13,
    "Last Month": 30,
    "Last 3 Months": 90,
    "Last 6 Months": 180,
  };

  if (Object.prototype.hasOwnProperty.call(rollingDayRanges, selectedFilter)) {
    const start = new Date(today);
    start.setDate(today.getDate() - rollingDayRanges[selectedFilter]);
    return {
      dateFrom: toIsoDateString(start),
      dateTo: toIsoDateString(today),
    };
  }

  if (selectedFilter === "This Year") {
    return {
      dateFrom: `${today.getFullYear()}-01-01`,
      dateTo: toIsoDateString(today),
    };
  }

  return {};
}

function getBackendStatusFilter(activeTab) {
  // Backend order status choices do not match the UI labels reliably.
  // We load the full vendor order set and apply tab/chip status filters client-side.
  return undefined;
}

function isUpcomingTab(tabLabel) {
  return normalizeLabel(tabLabel) === "upcoming";
}

function mergeUpcomingSummary(baseSummary, upcomingCount) {
  return {
    ...baseSummary,
    upcoming: Number.isFinite(Number(upcomingCount))
      ? Number(upcomingCount)
      : baseSummary.upcoming || 0,
  };
}

export default function OrdersPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedOrderForModal, setSelectedOrderForModal] = useState(null);
  const [selectedFilter, setSelectedFilter] = useState("All Time");
  const [fromDate, setFromDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 7);
    return date.toISOString().split("T")[0];
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [orderRows, setOrderRows] = useState([]);
  const [summaryCounts, setSummaryCounts] = useState(() =>
    mapVendorOrderSummary(null, []),
  );
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const hasLoadedOrdersRef = useRef(false);
  const upcomingHours = useMemo(() => {
    const parsedValue = Number.parseInt(searchParams.get("hours") || "", 10);
    return Number.isFinite(parsedValue) && parsedValue > 0
      ? parsedValue
      : DEFAULT_UPCOMING_HOURS;
  }, [searchParams]);
  const isLiveUpcomingView = isUpcomingTab(activeTab);

  const backendQueryVariables = useMemo(() => {
    const search = searchParams.get("search")?.trim() || "";
    const status = getBackendStatusFilter(activeTab);
    const dateFilters = isLiveUpcomingView
      ? {}
      : buildBackendDateFilters(selectedFilter, fromDate, toDate);

    return {
      ...(!isLiveUpcomingView && search ? { search } : {}),
      ...(status ? { status } : {}),
      ...(isLiveUpcomingView ? { hours: upcomingHours } : {}),
      ...dateFilters,
    };
  }, [activeTab, fromDate, isLiveUpcomingView, searchParams, selectedFilter, toDate, upcomingHours]);
  const orderCacheKey = useMemo(
    () => JSON.stringify({ isLiveUpcomingView, variables: backendQueryVariables }),
    [backendQueryVariables, isLiveUpcomingView],
  );

  useEffect(() => {
    let isCancelled = false;
    const cachedList = orderListCache.get(orderCacheKey);

    if (cachedList) {
      setOrderRows(cachedList.rows);
      setSummaryCounts(cachedList.summary);
      hasLoadedOrdersRef.current = true;
      setIsInitialLoading(false);
    } else if (!hasLoadedOrdersRef.current) {
      setIsInitialLoading(true);
    }

    async function loadOrders() {
      try {
        const result = await (isLiveUpcomingView
          ? getVendorUpcomingOrdersPage(backendQueryVariables)
          : getVendorOrdersPage(backendQueryVariables));
        if (isCancelled) {
          return;
        }

        const mappedList = mapVendorOrdersResult(result);
        const mappedSummary = mergeUpcomingSummary(
          mapVendorOrderSummary(mappedList.summary, mappedList.rows),
          isLiveUpcomingView ? mappedList.totalCount || mappedList.rows.length : undefined,
        );

        setOrderRows(mappedList.rows);
        setSummaryCounts(mappedSummary);
        orderListCache.set(orderCacheKey, {
          rows: mappedList.rows,
          summary: mappedSummary,
        });
      } catch (error) {
        if (!isCancelled) {
          await showVendorErrorAlert(
            error instanceof Error ? error.message : t("orders.unableLoad", { defaultValue: "Unable to load vendor orders." }),
          );
          setOrderRows([]);
          setSummaryCounts(mapVendorOrderSummary(null, []));
        }
      } finally {
        if (!isCancelled) {
          hasLoadedOrdersRef.current = true;
          setIsInitialLoading(false);
        }
      }
    }

    async function refreshUpcomingCount() {
      if (isLiveUpcomingView) {
        return;
      }

      try {
        const dashboardResult = await getVendorDashboard({ hoursWindow: upcomingHours });
        if (isCancelled) {
          return;
        }

        const upcomingCount = dashboardResult?.vendorDashboardSummary?.upcomingOrders;
        if (Number.isFinite(Number(upcomingCount))) {
          setSummaryCounts((currentSummary) => {
            const nextSummary = mergeUpcomingSummary(currentSummary, upcomingCount);
            const cached = orderListCache.get(orderCacheKey);
            if (cached) {
              orderListCache.set(orderCacheKey, { ...cached, summary: nextSummary });
            }
            return nextSummary;
          });
        }
      } catch {
        // The list remains usable when the optional dashboard metric is unavailable.
      }
    }

    loadOrders();
    refreshUpcomingCount();

    return () => {
      isCancelled = true;
    };
  }, [backendQueryVariables, isLiveUpcomingView, orderCacheKey, t, upcomingHours]);

  const dateFilteredRows = orderRows;

  const rangeAwareSummary = useMemo(() => {
    const modifiedCount = dateFilteredRows.filter((row) => row.status === "Modified").length;

    return {
      ...summaryCounts,
      modified: Math.max(summaryCounts.modified || 0, modifiedCount),
    };
  }, [dateFilteredRows, summaryCounts]);

  const filteredRows = useMemo(() => {
    const baseRows =
      activeTab === "All" || isLiveUpcomingView
        ? dateFilteredRows
        : dateFilteredRows.filter((row) => {
            if (activeTab === "Pending") {
              return ["Preparing", "Ready", "Out for delivery"].includes(row.status);
            }

            return normalizeLabel(row.status) === normalizeLabel(activeTab);
          });

    const searchQuery = searchParams.get("search")?.toLowerCase().trim() || "";
    const searchedRows = searchQuery
      ? baseRows.filter(
          (row) =>
            (row.displayId || row.id).toLowerCase().includes(searchQuery) ||
            row.customer.toLowerCase().includes(searchQuery) ||
            row.event.toLowerCase().includes(searchQuery),
        )
      : baseRows;

    return sortOrderRows(searchedRows, isLiveUpcomingView ? "Upcoming" : activeTab);
  }, [activeTab, dateFilteredRows, isLiveUpcomingView, searchParams]);

  const dynamicMetrics = useMemo(() => {
    return createOrderMetrics(rangeAwareSummary).map((metric) =>
      metric.label === "Total Orders"
        ? {
            ...metric,
            helper: isLiveUpcomingView
              ? t("orders.liveNext", { hours: upcomingHours, defaultValue: `Live next ${upcomingHours} hours` })
              : selectedFilter === "All Time"
                ? t("orders.allOrders", { defaultValue: "All orders" })
                : t("orders.currentRange", { defaultValue: "Orders in current range" }),
          }
        : metric,
    );
  }, [isLiveUpcomingView, rangeAwareSummary, selectedFilter, t, upcomingHours]);

  const orderTabs = useMemo(() => {
    return createOrderTabs(rangeAwareSummary);
  }, [rangeAwareSummary]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));

  const paginatedRows = useMemo(() => {
    const startIndex = (currentPage - 1) * PAGE_SIZE;
    return filteredRows.slice(startIndex, startIndex + PAGE_SIZE);
  }, [currentPage, filteredRows]);

  useEffect(() => {
    const nextTab = searchParams.get("tab");

    setActiveTab(nextTab || "All");

    if (nextTab) {
      setCurrentPage(1);
    }
  }, [searchParams]);

  function handleDateFilterSelect(option, startDate = "", endDate = "") {
    const nextOption = option || "All Time";

    setSelectedFilter(nextOption);
    setFromDate(startDate || "");
    setToDate(endDate || "");
    setCurrentPage(1);
  }
  function handleTabChange(tabLabel) {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("filter");

    if (tabLabel === "All") {
      nextParams.delete("tab");
      nextParams.delete("hours");
    } else {
      nextParams.set("tab", tabLabel);
      if (isUpcomingTab(tabLabel)) {
        nextParams.set("hours", String(upcomingHours));
      } else {
        nextParams.delete("hours");
      }
    }

    setSearchParams(nextParams);
  }

  function handlePageChange(nextPage) {
    if (nextPage < 1 || nextPage > totalPages) {
      return;
    }

    setCurrentPage(nextPage);
  }

  async function commitStatusChange(row, nextStatus, message) {
    const payload = await updateVendorOrderStatus({
      id: row.rawId,
      status: getStatusMutationValue(nextStatus),
      note: "",
    });
    const savedStatus = normalizeBackendStatus(
      payload?.instance?.status || payload?.order?.status || nextStatus,
    );

    if (savedStatus !== "Modified") {
      clearPendingAdjustment(row.rawId);
    }

    setOrderRows((currentRows) =>
      currentRows.map((currentRow) =>
        currentRow.rawId === row.rawId
          ? {
              ...currentRow,
              status: savedStatus,
              statusTone: row.statusTone,
              actions: row.actions,
            }
          : currentRow,
      ),
    );

    const refreshedResult = await (isLiveUpcomingView
      ? getVendorUpcomingOrdersPage(backendQueryVariables)
      : getVendorOrdersPage(backendQueryVariables));
    const mappedList = mapVendorOrdersResult(refreshedResult);
    const mappedSummary = mergeUpcomingSummary(
      mapVendorOrderSummary(mappedList.summary, mappedList.rows),
      isLiveUpcomingView ? mappedList.totalCount || mappedList.rows.length : undefined,
    );

    // The orders query may be briefly stale after a mutation. Keep the
    // mutation-confirmed status for this row while the rest of the list refreshes.
    setOrderRows(
      mappedList.rows.map((refreshedRow) =>
        refreshedRow.rawId === row.rawId
          ? { ...refreshedRow, status: savedStatus }
          : refreshedRow,
      ),
    );
    setSummaryCounts(mappedSummary);
    orderListCache.set(orderCacheKey, {
      rows: mappedList.rows,
      summary: mappedSummary,
    });

    await showOrderStatusUpdated(message);
  }

  async function handleActionClick(row, action) {
    try {
      const actionLabel = action?.label || "";
      const nextStatus = getStatusFromActionLabel(actionLabel);

      if (action.fromDropdown) {
        await commitStatusChange(
          row,
          nextStatus,
          t("orders.statusUpdated", { status: nextStatus, id: row.displayId || row.id, defaultValue: `Status updated to ${nextStatus} for ${row.displayId || row.id}.` }),
        );
        return;
      }

      if (action.navigateToDetail) {
        if (actionLabel === "Accept") {
          const result = await confirmOrderStatusAction(t("orders.accept", { defaultValue: "Accept order" }), row.displayId || row.id);
          if (!result.isConfirmed) {
            return;
          }

          await commitStatusChange(row, "Accepted", t("orders.orderAccepted", { id: row.displayId || row.id, defaultValue: `Order ${row.displayId || row.id} accepted.` }));
          navigate(`/orders/${encodeURIComponent(row.rawId)}`);
          return;
        }

        setSelectedOrderForModal(row);
        return;
      }

      if (actionLabel === "Accept") {
        const result = await confirmOrderStatusAction(t("orders.accept", { defaultValue: "Accept order" }), row.displayId || row.id);
        if (!result.isConfirmed) {
          return;
        }

        await commitStatusChange(row, "Accepted", t("orders.orderAccepted", { id: row.displayId || row.id, defaultValue: `Order ${row.displayId || row.id} accepted.` }));
        navigate(`/orders/${encodeURIComponent(row.rawId)}`);
        return;
      }

      if (actionLabel === "Reject") {
        const result = await confirmOrderStatusAction(t("orders.reject", { defaultValue: "Reject order" }), row.displayId || row.id);
        if (!result.isConfirmed) {
          return;
        }

        await commitStatusChange(row, "Canceled", t("orders.orderRejected", { id: row.displayId || row.id, defaultValue: `Order ${row.displayId || row.id} rejected.` }));
        return;
      }

      if (actionLabel === "Mark delivered") {
        const result = await confirmOrderStatusAction(t("orders.markDelivered", { defaultValue: "Mark delivered" }), row.displayId || row.id);
        if (!result.isConfirmed) {
          return;
        }

        await commitStatusChange(
          row,
          "Delivered",
          t("orders.orderDelivered", { id: row.displayId || row.id, defaultValue: `Order ${row.displayId || row.id} marked as delivered.` }),
        );
        return;
      }

      if (nextStatus && nextStatus !== normalizeBackendStatus(row.status)) {
        const result = await confirmOrderStatusAction(actionLabel, row.displayId || row.id);
        if (!result.isConfirmed) {
          return;
        }

        await commitStatusChange(
          row,
          nextStatus,
          `${row.displayId || row.id} updated to ${actionLabel.toLowerCase()}.`,
        );
      }
    } catch (error) {
      await showVendorErrorAlert(
        error instanceof Error ? error.message : t("orders.unableUpdate", { defaultValue: "Unable to update the order right now." }),
      );
    }
  }

  if (isInitialLoading) {
    return <VendorPageLoadingState />;
  }

  return (
    <section className="flex flex-col gap-[14px]">
      <header className="flex flex-col gap-0.5">
        <h1 className="type-h2 m-0 text-[#1a1410]">{t("orders.title", { defaultValue: "Orders" })}</h1>
        <p className="type-para m-0 ">
          {t("orders.subtitle", { defaultValue: "Manage all your catering orders and track production status." })}
        </p>
      </header>

      <div className="grid grid-cols-4 gap-2 max-[960px]:grid-cols-2">
        {dynamicMetrics.filter((metric) => !["Preparing", "Ready", "Out for Delivery"].includes(metric.label)).map((metric) => (
          <OrderMetricCard key={metric.label} {...metric} />
        ))}
      </div>

      <OrderTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
        tabs={orderTabs}
        filterDisabled={isLiveUpcomingView}
        filterDisabledLabel={t("orders.liveNext", { hours: upcomingHours, defaultValue: `Live next ${upcomingHours} hours` })}
        selectedFilter={selectedFilter}
        onFilterSelect={handleDateFilterSelect}
        fromDate={fromDate}
        onFromDateChange={setFromDate}
        toDate={toDate}
        onToDateChange={setToDate}
      />

      <div className="bg-transparent px-0 pb-0 pt-0">
        <OrdersTable
          onActionClick={handleActionClick}
          rows={paginatedRows}
          onRowClick={(row) => navigate(`/orders/${encodeURIComponent(row.rawId)}`)}
        />
      </div>

      <OrderPagination
        currentPage={currentPage}
        onPageChange={handlePageChange}
        pageSize={PAGE_SIZE}
        totalItems={filteredRows.length}
        totalPages={totalPages}
      />

      {selectedOrderForModal ? (
        <OrderDetailModal
          order={selectedOrderForModal}
          orderId={selectedOrderForModal.rawId}
          onClose={() => setSelectedOrderForModal(null)}
        />
      ) : null}
    </section>
  );
}
