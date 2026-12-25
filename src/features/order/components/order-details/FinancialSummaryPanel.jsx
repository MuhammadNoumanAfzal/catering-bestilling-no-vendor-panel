import OrderPaymentBadge from "../OrderPaymentBadge.jsx";
import { useTranslation } from "react-i18next";
import DetailPanel from "./DetailPanel";
import { formatMoney, parseMoney } from "../../../../utils/formatMoney.js";

function translateSummaryLabel(label, t, isNo) {
  const normalized = String(label || "").toLowerCase();
  if (normalized.startsWith("subtotal")) {
    return isNo ? "Delsum (eks. MVA)" : "Subtotal (excl. VAT)";
  }
  if (normalized === "vat (included)" || normalized === "sales tax") {
    return isNo ? "MVA (15%)" : "VAT (15%)";
  }
  if (normalized === "total") {
    return isNo ? "Totalt (inkl. MVA)" : "Total (incl. VAT)";
  }
  const key = {
    "delivery fee": "deliveryFee",
    "add-ons": "addOns",
    tip: "tip",
    "service fee": "serviceFee",
    discount: "discount",
    "customer responsibility": "customerResponsibility",
    "company responsibility": "companyResponsibility",
  }[normalized];
  return key ? t(`orders.detail.${key}`, { defaultValue: label }) : label;
}

export default function FinancialSummaryPanel({ summary, order }) {
  const { t, i18n } = useTranslation();
  const isNo = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "");

  const vatRow = (summary || []).find((item) => {
    const n = String(item?.label || "").toLowerCase();
    return n === "vat (included)" || n === "sales tax";
  });
  const vatAmount = vatRow ? parseMoney(vatRow.value) : 0;

  const displaySummary = (summary || []).map((item) => {
    const normalized = String(item?.label || "").toLowerCase();
    if (normalized.startsWith("subtotal") && vatAmount > 0) {
      const gross = parseMoney(item.value);
      if (gross >= vatAmount) {
        return {
          ...item,
          value: formatMoney(Math.max(0, gross - vatAmount)),
        };
      }
    }
    return item;
  });

  return (
    <DetailPanel title={t("orders.detail.financialSummary", { defaultValue: "Financial Summary" })}>
      {order?.customerPaymentStatus ? (
        <div className="mb-3 flex items-center justify-between gap-3 text-sm">
          <span>{t("orders.customerPayment", { defaultValue: "Customer payment" })}</span>
          <OrderPaymentBadge order={order} />
        </div>
      ) : null}
      <div className="flex flex-col gap-[10px]">
        {displaySummary.map((item, index) => (
          <div
            key={item.label}
            className={`flex items-start justify-between gap-3 text-[15px] text-[#1f1711] ${
              index === displaySummary.length - 1
                ? "mt-0.5 border-t border-[#ebe2d9] pt-[10px] text-[16px] font-bold text-[#17120e]"
                : ""
            }`}
          >
            <span>{translateSummaryLabel(item.label, t, isNo)}</span>
            <p className="font-semibold tabular-nums">{item.value}</p>
          </div>
        ))}
      </div>
    </DetailPanel>
  );
}
