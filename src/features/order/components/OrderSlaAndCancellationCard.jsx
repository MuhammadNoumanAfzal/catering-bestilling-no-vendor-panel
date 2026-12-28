import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, CalendarCheck2, Clock3, ShieldAlert } from "lucide-react";

function formatCountdown(targetIso, nowMs, isNo) {
  if (!targetIso) return null;
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return null;
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) {
    return isNo ? "Frist utløpt (automatisk kansellering)" : "Deadline expired (auto-cancelling)";
  }
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${hours}${isNo ? "t" : "h"} ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
}

export default function OrderSlaAndCancellationCard({ orderDetail, pendingCustomerRequest, onDeadlineExpired }) {
  const { i18n } = useTranslation();
  const isNo = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "nb");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const expiredFiredRef = useRef(false);

  const hasTimer = Boolean(orderDetail?.vendorAnswerDeadline || pendingCustomerRequest?.expiresOn);
  useEffect(() => {
    if (!hasTimer) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasTimer]);

  useEffect(() => {
    expiredFiredRef.current = false;
  }, [orderDetail?.vendorAnswerDeadline, orderDetail?.id]);

  useEffect(() => {
    if (!orderDetail?.vendorAnswerDeadline || expiredFiredRef.current || !onDeadlineExpired) return;
    const targetMs = Date.parse(orderDetail.vendorAnswerDeadline);
    if (Number.isFinite(targetMs) && nowMs >= targetMs) {
      expiredFiredRef.current = true;
      onDeadlineExpired();
    }
  }, [nowMs, orderDetail?.vendorAnswerDeadline, onDeadlineExpired]);

  const answerCountdown = formatCountdown(orderDetail?.vendorAnswerDeadline, nowMs, isNo);
  const modCountdown = formatCountdown(pendingCustomerRequest?.expiresOn, nowMs, isNo);
  const cancelSummary = orderDetail?.cancellationSummary || null;
  const isCanceled = String(orderDetail?.status || "").toLowerCase().includes("cancel");

  return (
    <div className="space-y-3">
      {answerCountdown ? (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950">
          <Clock3 size={18} className="mt-0.5 shrink-0 text-amber-700" />
          <div className="text-[13px] leading-5">
            <p className="m-0 font-bold">
              {isNo ? "Svar innen:" : "Respond within:"}{" "}
              <span className="tabular-nums text-[#b4432a]">{answerCountdown}</span>
            </p>
            <p className="mt-1 mb-0 text-xs text-amber-900">
              {isNo
                ? "Godta eller avvis bestillingen før fristen utløper, ellers kanselleres den automatisk."
                : "Accept or reject this order before the timer ends, otherwise it cancels automatically."}
            </p>
          </div>
        </div>
      ) : null}

      {modCountdown ? (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-[#e6c4a8] bg-[#fff7f0] p-3.5 text-[#5c351c]">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#c65320]" />
          <div className="text-[13px] leading-5">
            <p className="m-0 font-bold">
              {isNo ? "Svarfrist for endringsforespørsel (4 t):" : "Change request response timer (4h):"}{" "}
              <span className="tabular-nums text-[#c65320]">{modCountdown}</span>
            </p>
            <p className="mt-1 mb-0 text-xs text-[#7c5338]">
              {isNo
                ? "Hvis forespørselen avslås eller utløper, beholdes den opprinnelige bestillingen uendret."
                : "If rejected or expired, the original order stays unchanged."}
            </p>
          </div>
        </div>
      ) : null}

      {orderDetail?.expectedPayoutDate && !isCanceled ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#e6ddd4] bg-[#fffaf6] px-3.5 py-2.5 text-[13px] text-[#3f332b]">
          <CalendarCheck2 size={16} className="shrink-0 text-[#1c7a42]" />
          <span>
            <strong>{isNo ? "Forventet utbetalingsdato:" : "Expected payout date:"}</strong>{" "}
            <span className="tabular-nums">{orderDetail.expectedPayoutDate}</span>{" "}
            <span className="text-xs text-[#7a6b60]">
              ({isNo ? "utbetales daglig, 7 dager etter levering" : "paid daily, 7 days after delivery"})
            </span>
          </span>
        </div>
      ) : null}

      <div className="rounded-xl border border-[#e6ddd4] bg-white p-3.5 text-[13px] text-[#3a2f28]">
        <div className="flex items-center gap-2 font-bold text-[#18120f]">
          <ShieldAlert size={16} className="text-[#c65320]" />
          <span>{isNo ? "Avbestillingsregler" : "Cancellation rules"}</span>
        </div>
        <ul className="mt-2.5 mb-0 list-none space-y-1.5 p-0 text-xs text-[#4f443c]">
          <li className="flex items-center justify-between gap-2 rounded-lg bg-[#faf7f4] px-2.5 py-1.5">
            <span>{isNo ? "Mer enn 72 timer før levering" : "More than 72h before delivery"}</span>
            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
              {isNo ? "100 % tilbake" : "100% refund"}
            </span>
          </li>
          <li className="flex items-center justify-between gap-2 rounded-lg bg-[#faf7f4] px-2.5 py-1.5">
            <span>{isNo ? "72–24 timer før levering" : "24–72h before delivery"}</span>
            <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
              {isNo ? "50 % tilbake" : "50% refund"}
            </span>
          </li>
          <li className="flex items-center justify-between gap-2 rounded-lg bg-[#faf7f4] px-2.5 py-1.5">
            <span>{isNo ? "Under 24 timer før levering" : "Less than 24h before delivery"}</span>
            <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-800">
              {isNo ? "0 % tilbake" : "0% refund"}
            </span>
          </li>
        </ul>
        <p className="mt-2 mb-0 text-[11px] leading-4 text-[#82756a]">
          {isNo
            ? "Ved avbestilling fra leverandør får kunden alltid 100 % tilbake (0 kr til leverandør)."
            : "If the vendor cancels, the customer always gets 100% back (0 kr to vendor)."}
        </p>

        {isCanceled ? (
          <div className="mt-2.5 space-y-1 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-950">
            <p className="m-0">
              <strong>{isNo ? "Kansellert av:" : "Cancelled by:"}</strong>{" "}
              {(() => {
                const actor = String(cancelSummary?.cancelled_by || "VENDOR").toUpperCase();
                if (actor === "SYSTEM" || actor === "AUTO_CANCEL") return isNo ? "System (automatisk)" : "System (automatic)";
                if (actor === "CUSTOMER") return isNo ? "Kunde" : "Customer";
                if (actor === "ADMIN") return "Admin";
                return isNo ? "Leverandør" : "Vendor";
              })()}
              {orderDetail?.cancelledAt ? ` · ${new Date(orderDetail.cancelledAt).toLocaleString(isNo ? "nb-NO" : "en-GB")}` : ""}
            </p>
            {orderDetail?.cancellationReason ? (
              <p className="m-0">
                <strong>{isNo ? "Begrunnelse:" : "Reason:"}</strong>{" "}
                {!isNo && String(orderDetail.cancellationReason).trim() === "Leverandøren svarte ikke innen svarfristen. Bestillingen ble kansellert automatisk."
                  ? "The vendor did not respond before the deadline. The order was automatically canceled."
                  : orderDetail.cancellationReason}
              </p>
            ) : null}
            {cancelSummary ? (
              <p className="m-0">
                <strong>{isNo ? "Leverandørutbetaling ved avbestilling:" : "Vendor payout on cancellation:"}</strong>{" "}
                {cancelSummary.vendor_payout_amount} kr ({isNo ? "Kunderefusjon" : "Customer refund"}: {cancelSummary.customer_refund_percent}%)
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
