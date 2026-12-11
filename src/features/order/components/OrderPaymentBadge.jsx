import { useTranslation } from "react-i18next";
import { customerPaymentStatus, isCustomerPaymentCleared, isCustomerPaymentReserved } from "../utils/paymentStatus.js";
export default function OrderPaymentBadge({ order }) {
  const { t } = useTranslation();
  const status = customerPaymentStatus(order);
  const reserved = isCustomerPaymentReserved(order);
  const paid = isCustomerPaymentCleared(order) || status === 'CAPTURED';
  if (reserved || paid) return <span className="inline-flex min-h-6 items-center rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-bold text-green-800">{reserved ? t("orders.paymentReserved", { defaultValue: "Payment reserved" }) : t("orders.paymentCleared", { defaultValue: "Paid" })}</span>;
  const scheduled = ['SCHEDULED','TOKENIZED','AWAITING_SCHEDULED_AUTHORIZATION'].includes(status);
  const label = scheduled ? t('orders.paymentScheduled', {defaultValue:'Payment scheduled'}) : status === 'INVOICE_APPROVED' ? t('orders.invoiceApproved', {defaultValue:'Invoice approved'}) : status === 'FAILED' ? t('orders.paymentFailed', {defaultValue:'Payment failed'}) : t('orders.paymentNotConfirmed', {defaultValue:'Payment not confirmed'});
  return <span className="inline-flex min-h-6 items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">{label}</span>;
}
