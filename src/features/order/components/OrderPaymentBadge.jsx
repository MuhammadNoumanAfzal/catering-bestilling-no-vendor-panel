import { useTranslation } from "react-i18next";
import {
  customerPaymentStatus,
  isCustomerPaymentCleared,
  isCustomerPaymentReserved,
} from "../utils/paymentStatus.js";

export default function OrderPaymentBadge({ order }) {
  const { i18n } = useTranslation();
  const isNo = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "");
  const tx = (en, nb) => (isNo ? nb : en);

  const status = customerPaymentStatus(order);
  const orderStatus = String(order?.status || "").trim().toUpperCase();
  const effectiveStatus =
    (orderStatus === "CANCELLED" || orderStatus === "CANCELED") &&
    !["PAID", "CAPTURED", "REFUNDED"].includes(status)
      ? "CANCELLED"
      : status;

  if (isCustomerPaymentCleared(order) || effectiveStatus === "CAPTURED") {
    return (
      <span className="inline-flex min-h-6 items-center rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-bold text-green-800">
        {tx("Paid", "Betalt")}
      </span>
    );
  }

  if (isCustomerPaymentReserved(order)) {
    return (
      <span className="inline-flex min-h-6 items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
        {tx("Payment reserved", "Betaling reservert")}
      </span>
    );
  }

  if (effectiveStatus === "PAYMENT_REPORTED" || effectiveStatus === "REPORTED") {
    return (
      <span className="inline-flex min-h-6 items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
        {tx("Payment reported", "Betaling rapportert")}
      </span>
    );
  }

  if (effectiveStatus === "REFUNDED") {
    return (
      <span className="inline-flex min-h-6 items-center rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[11px] font-bold text-purple-800">
        {tx("Refunded", "Refundert")}
      </span>
    );
  }

  if (
    effectiveStatus === "CANCELLED" ||
    effectiveStatus === "CANCELED" ||
    effectiveStatus === "OVERDUE" ||
    effectiveStatus === "REJECTED" ||
    effectiveStatus === "FAILED"
  ) {
    const labelMap = {
      CANCELLED: tx("Cancelled", "Kansellert"),
      CANCELED: tx("Cancelled", "Kansellert"),
      OVERDUE: tx("Overdue", "Forfalt"),
      REJECTED: tx("Rejected", "Avslått"),
      FAILED: tx("Failed", "Mislyktes"),
    };
    return (
      <span className="inline-flex min-h-6 items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
        {labelMap[effectiveStatus]}
      </span>
    );
  }

  const label =
    ["SCHEDULED", "TOKENIZED", "AWAITING_SCHEDULED_AUTHORIZATION"].includes(
      effectiveStatus
    )
      ? tx("Payment scheduled", "Betaling planlagt")
      : effectiveStatus === "INVOICE_APPROVED"
        ? tx("Invoice approved", "Faktura godkjent")
        : tx("Pending", "Venter på betaling");

  return (
    <span className="inline-flex min-h-6 items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
      {label}
    </span>
  );
}
