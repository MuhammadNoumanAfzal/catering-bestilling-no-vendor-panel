import { useTranslation } from "react-i18next";
import FinanceOrdersFilters from "../components/FinanceOrdersFilters";
import FinanceOverviewSection from "../components/FinanceOverviewSection";
import FinancePageHeader from "../components/FinancePageHeader";
import FinancePayoutsTable from "../components/FinancePayoutsTable";
import FinanceSummaryGrid from "../components/FinanceSummaryGrid";
import useFinancePageState from "../hooks/useFinancePageState";
import VendorPageLoadingState from "../../../components/shared/VendorPageLoadingState";

export default function FinancePage() {
  const { i18n } = useTranslation();
  const isNo = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "nb");
  const {
    activeStatus,
    chartPoints,
    currentPage,
    customFrom,
    customTo,
    handleDateFilterChange,
    handlePageChange,
    handleRequestTransactionDetail,
    handleStatusChange,
    hasLoadedFinance,
    headerFilter,
    isLoading,

    pageSize,
    paginatedOrders,
    payoutStatuses,
    summaryCards,
    totalItems,
    totalPages,
    selectedDateOption,
  } = useFinancePageState();

  if (isLoading && !hasLoadedFinance) {
    return <VendorPageLoadingState />;
  }

  return (
    <section className="flex min-h-[calc(100vh-124px)] flex-col">
      <FinancePageHeader
        customFrom={customFrom}
        customTo={customTo}
        dateFilter={headerFilter}
        onDateFilterChange={handleDateFilterChange}
      />

      <div className="mb-4 rounded-xl border border-[#e6ddd4] bg-[#fffaf6] px-4 py-3 text-[13px] leading-5 text-[#4a3e35]">
        <strong className="font-semibold text-[#18120f]">
          {isNo ? "Utbetalingsplan: Daglig, 7 dager etter levering" : "Payout schedule: Paid daily, 7 days after delivery"}
        </strong>
        <p className="mt-1 text-[#6b5d52]">
          {isNo
            ? "Utbetalinger sendes daglig via Dintero 7 dager etter leveringsdato. Du mottar også e-post for hver utbetaling med bestilling, beløp, provisjon og netto utbetaling."
            : "Payouts are processed daily via Dintero 7 days after delivery. You also receive an email for every payout with order, amount, commission, and net payout."}
        </p>
      </div>

      <FinanceSummaryGrid cards={summaryCards} />

      <FinanceOverviewSection
        earningsPoints={chartPoints}
        payoutStatuses={payoutStatuses}
      />

      <div className="mt-4">
        <FinanceOrdersFilters
          activeStatus={activeStatus}
          customFrom={customFrom}
          customTo={customTo}
          onDateFilterChange={handleDateFilterChange}
          onStatusChange={handleStatusChange}
          selectedDateOption={selectedDateOption}
        />
      </div>

      <div className="mt-3">
        <FinancePayoutsTable
          currentPage={currentPage}
          isLoading={isLoading}
          onPageChange={handlePageChange}
          onRequestDetail={handleRequestTransactionDetail}
          pageSize={pageSize}
          rows={paginatedOrders}
          totalItems={totalItems}
          totalPages={totalPages}
        />
      </div>
    </section>
  );
}
