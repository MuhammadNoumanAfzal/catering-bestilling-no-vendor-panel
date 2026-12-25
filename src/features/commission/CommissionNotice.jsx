import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Swal from "sweetalert2";
import { executeProtectedGraphqlRequest } from "../../app/api/protectedGraphqlClient";

const NOTICE = `query VendorActiveCommissionNotice { vendorActiveCommissionNotice { id campaignId oldRate newRate effectiveDate reason status bannerMessageNb bannerMessageEn rejectionConsequenceNb rejectionConsequenceEn autoAcceptNoticeNb autoAcceptNoticeEn canRespond accountClosesOn specialPeriodEndsAt respondedAt } }`;
const RESPOND = `mutation RespondToCommissionChange($input: RespondToCommissionChangeInput!) { respondToCommissionChange(input: $input) { success message errors { field code message } notice { id status accountClosesOn respondedAt bannerMessageNb bannerMessageEn } } }`;

function formatDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || "");
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

export default function CommissionNotice({ userId }) {
  const { i18n } = useTranslation();
  const no = !String(i18n.resolvedLanguage || i18n.language).startsWith("en");
  const text = (en, nb) => no ? nb : en;
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const pending = useRef(false);
  async function load() {
    const id = ++generation.current;
    try {
      const data = await executeProtectedGraphqlRequest(NOTICE, {});
      if (id === generation.current) { setNotice(["ACCEPTED", "AUTO_ACCEPTED", "CANCELLED", "CANCELED"].includes(data.vendorActiveCommissionNotice?.status) ? null : data.vendorActiveCommissionNotice); setError(""); }
    } catch {
      if (id === generation.current) setError(text("Unable to load commission notice.", "Kunne ikke laste provisjonsvarselet."));
    }
  }
  useEffect(() => {
    if (userId) void load();
    const refresh = () => { if (userId && document.visibilityState === "visible" && !pending.current) void load(); };
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => { generation.current += 1; window.removeEventListener("focus", refresh); window.clearInterval(timer); };
  }, [userId, no]);
  async function respond(chosenDecision) {
    if (pending.current || !notice?.id || !chosenDecision) return;
    if (chosenDecision === "REJECT") {
      const confirmResult = await Swal.fire({
        icon: "warning",
        title: text("Reject commission change?", "Avslå provisjonsendringen?"),
        text: text("Rejecting may close your account. Confirm your decision.", "Avslag kan føre til at kontoen stenges. Bekreft valget ditt."),
        showCancelButton: true,
        confirmButtonText: text("Yes, reject", "Ja, avslå"),
        cancelButtonText: text("Cancel", "Avbryt"),
        confirmButtonColor: "#bf4335",
        cancelButtonColor: "#8c7f75",
      });
      if (!confirmResult.isConfirmed) return;
    }
    pending.current = true; setBusy(true); setError("");
    try {
      const data = await executeProtectedGraphqlRequest(RESPOND, { input: { noticeId: notice.id, decision: chosenDecision } });
      const result = data?.respondToCommissionChange;
      if (!result?.success) throw new Error(result?.errors?.map((item) => item.message).filter(Boolean).join(" ") || result?.message || text("Unable to save response.", "Kunne ikke lagre svaret."));
      generation.current += 1;
      if (chosenDecision === "ACCEPT") {
        setNotice(null);
        void Swal.fire({
          toast: true,
          position: "top-end",
          icon: "success",
          title: text("Commission change accepted", "Provisjonsendring godtatt"),
          text: result.message || text("Your response has been saved.", "Svaret ditt er lagret."),
          showConfirmButton: false,
          showCloseButton: true,
          timer: 4000,
          timerProgressBar: true,
        });
      } else {
        setNotice((current) => current ? { ...current, ...result.notice, canRespond: false } : current);
        void load();
        void Swal.fire({
          toast: true,
          position: "top-end",
          icon: "info",
          title: text("Commission change rejected", "Provisjonsendring avslått"),
          text: result.message || text("Your response has been recorded.", "Svaret ditt er registrert."),
          showConfirmButton: false,
          showCloseButton: true,
          timer: 4000,
          timerProgressBar: true,
        });
      }
    } catch (err) {
      setError(err.message);
      void Swal.fire({
        toast: true,
        position: "top-end",
        icon: "error",
        title: text("Could not save response", "Kunne ikke lagre svaret"),
        text: err.message,
        showConfirmButton: false,
        showCloseButton: true,
        timer: 4500,
        timerProgressBar: true,
      });
    }
    finally { pending.current = false; setBusy(false); }
  }
  if (!notice && !error) return null;
  return <section aria-label={text("Commission notice", "Provisjonsvarsel")} className="mb-4 rounded-xl border border-[#edc9a7] bg-[#fff7ed] p-4 text-sm text-[#553923]">
    {notice && <><p className="font-semibold">{text("Commission change", "Endring av provisjon")}</p>{notice.status === "PENDING" && <p className="mt-2 font-semibold">{notice.oldRate}% {"\u2192"} {notice.newRate}% {"\u00b7"} {text("Effective date", "Ikrafttredelsesdato")}: {formatDate(notice.effectiveDate)}</p>}<p className="mt-2 whitespace-pre-line">{no ? notice.bannerMessageNb : notice.bannerMessageEn}</p>
      {notice.status === "PENDING" && notice.canRespond && <>
        {notice.reason && <p className="mt-2"><strong>{text("Reason", "Begrunnelse")}:</strong> {notice.reason}</p>}
        {(no ? notice.rejectionConsequenceNb : notice.rejectionConsequenceEn) && <p className="mt-2">{no ? notice.rejectionConsequenceNb : notice.rejectionConsequenceEn}</p>}
        {(no ? notice.autoAcceptNoticeNb : notice.autoAcceptNoticeEn) && <p className="mt-2">{no ? notice.autoAcceptNoticeNb : notice.autoAcceptNoticeEn}</p>}
      </>}
      {notice.status === "REJECTED" && notice.accountClosesOn && <p className="mt-2">{text("Account closure date:", "Dato for kontostenging:")} {notice.accountClosesOn}. {text("Pending orders will continue.", "Pågående bestillinger fortsetter.")}</p>}
      {notice.status === "EXEMPT_SPECIAL_PERIOD" && notice.specialPeriodEndsAt && <p className="mt-2">{text("Special period ends:", "Spesialperioden slutter:")} {notice.specialPeriodEndsAt.slice(0, 10)}</p>}
      {notice.canRespond && notice.status === "PENDING" && <div className="mt-3 flex gap-2"><button type="button" disabled={busy} onClick={() => respond("ACCEPT")} className="cursor-pointer rounded-lg bg-[#c96532] px-4 py-2 font-semibold text-white transition hover:bg-[#b55524] disabled:cursor-not-allowed disabled:opacity-50">{busy ? text("Saving…", "Lagrer…") : text("Accept", "Godta")}</button><button type="button" disabled={busy} onClick={() => respond("REJECT")} className="cursor-pointer rounded-lg border border-[#c96532] px-4 py-2 font-semibold text-[#c96532] transition hover:bg-[#fff0e4] disabled:cursor-not-allowed disabled:opacity-50">{text("Reject", "Avslå")}</button></div>}
    </>}
    {error && <div role="alert" className="mt-2 text-red-800">{error} <button type="button" onClick={load} className="cursor-pointer underline">{text("Refresh", "Oppdater")}</button></div>}
  </section>;
}
