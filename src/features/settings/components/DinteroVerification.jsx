import { useState } from "react";
import { useTranslation } from "react-i18next";
import { safeDinteroUrl, updateDintero } from "../api/dinteroOnboarding";
import SettingsSectionCard from "./SettingsSectionCard";

const tones = { NOT_STARTED: "bg-slate-100 text-slate-700", WAITING_FOR_FORM: "bg-amber-100 text-amber-900", BEING_CHECKED: "bg-blue-100 text-blue-900", APPROVED: "bg-green-100 text-green-800", REJECTED: "bg-red-100 text-red-800" };
const labels = { NOT_STARTED: ["Not started", "Ikke startet"], WAITING_FOR_FORM: ["Waiting for form", "Venter på skjema"], BEING_CHECKED: ["Being checked", "Under gjennomgang"], APPROVED: ["Approved", "Godkjent"], REJECTED: ["Rejected", "Avslått"] };
const hints = { NOT_STARTED: ["Add your nine-digit organisation number and bank account to start verification.", "Legg inn et ni-sifret organisasjonsnummer og bankkontonummer for å starte verifiseringen."], WAITING_FOR_FORM: ["Open the form, confirm ownership and signing authority, and sign with BankID. No separate Dintero account is needed.", "Åpne skjemaet, bekreft eiere og signaturrett, og signer med BankID. Du trenger ikke en egen Dintero-konto."], BEING_CHECKED: ["Dintero is reviewing your verification. Status updates automatically.", "Dintero behandler verifiseringen. Status oppdateres automatisk."], APPROVED: ["Dintero payout verification is approved.", "Dintero-utbetalingsverifisering er godkjent."], REJECTED: ["Review the error, update your details, and submit again.", "Se feilmeldingen, oppdater opplysningene og send inn på nytt."] };

export default function DinteroVerification({ profile }) {
  const { i18n } = useTranslation();
  const nb = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "");
  const text = (en, no) => nb ? no : en;
  const [updated, setUpdated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const current = updated?.source === profile ? updated.value : profile;
  const status = current?.dinteroOnboardingStatus;
  const url = safeDinteroUrl(current?.dinteroOnboardingUrl);
  async function perform(action) {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await updateDintero(action, action === "refresh" ? {} : { resendEmail: true, force: status === "REJECTED" });
      setUpdated({ source: profile, value: result.payoutProfile }); setMessage(result.message || text("Status updated.", "Status oppdatert."));
    } catch (err) { setError(err.message || text("Could not update verification.", "Kunne ikke oppdatere verifiseringen.")); }
    finally { setBusy(false); }
  }
  return <SettingsSectionCard title={text("Dintero payout verification", "Dintero utbetalingsverifisering")}>
    {!status ? <p className="text-sm text-[#786b60]">{text("Verification status is unavailable. Refresh this page to try again.", "Verifiseringsstatus er utilgjengelig. Last inn siden på nytt.")}</p> : <>
      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${tones[status] || tones.NOT_STARTED}`}>{(nb ? current?.dinteroOnboardingStatusLabel : current?.dinteroOnboardingStatusLabelEn) || labels[status]?.[nb ? 1 : 0] || status}</span>
      <p className="mt-3 text-sm leading-6 text-[#66584e]">{status === "APPROVED" && !current.dinteroIsApproved ? text("The provider reports approval, but payout readiness is not yet confirmed.", "Leverandøren viser godkjenning, men utbetalingen er ikke bekreftet klar ennå.") : hints[status]?.[nb ? 1 : 0]}</p>
      {status === "WAITING_FOR_FORM" && url && <p role="status" className="mt-3 rounded-lg bg-green-50 p-3 text-sm text-green-900">{text("Bank details saved. Complete the Dintero form to enable automatic payouts.", "Kontonummer lagret! Fullfør Dintero-skjemaet for å aktivere automatiske utbetalinger.")}</p>}
      {status === "APPROVED" && !current.dinteroIsApproved && <p role="status" className="mt-2 text-sm text-amber-800">{text("Approval is not yet confirmed for payouts.", "Godkjenning for utbetalinger er ikke bekreftet ennå.")}</p>}
      {current.dinteroOnboardingError && <div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{current.dinteroOnboardingError} <a className="font-semibold underline" href="/settings">{text("Check business details", "Kontroller bedriftsopplysninger")}</a></div>}
      {message && <p role="status" className="mt-3 text-sm text-green-800">{message}</p>}{error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
      {current.dinteroIsApproved && <p className="mt-3 break-all text-sm text-[#66584e]">{current.dinteroApprovedAt && <span>{text("Approved", "Godkjent")}: {new Date(current.dinteroApprovedAt).toLocaleString(nb ? "nb-NO" : "en-GB", { timeZone: "Europe/Oslo" })} · </span>}{current.dinteroAccountId}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {url && !current.dinteroIsApproved && <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#ce6735] px-4 py-2 text-sm font-semibold text-white">{text("Complete Dintero form", "Fullfør Dintero-skjema")}</a>}
        {!["APPROVED"].includes(status) && ["NOT_STARTED", "REJECTED"].includes(status) && <button type="button" disabled={busy} onClick={() => perform("start")} className="rounded-lg border border-[#dba98d] px-4 py-2 text-sm font-semibold text-[#a84c24] disabled:opacity-50">{text("Start Dintero verification", "Start Dintero-verifisering")}</button>}
        {status === "WAITING_FOR_FORM" && <button type="button" disabled={busy} onClick={() => perform("start")} className="rounded-lg border border-[#dba98d] px-4 py-2 text-sm font-semibold text-[#a84c24] disabled:opacity-50">{text("Resend form email", "Send lenke på e-post på nytt")}</button>}
        {["WAITING_FOR_FORM", "BEING_CHECKED"].includes(status) && <button type="button" disabled={busy} onClick={() => perform("refresh")} className="rounded-lg border border-[#dba98d] px-4 py-2 text-sm font-semibold text-[#a84c24] disabled:opacity-50">{text("Refresh status", "Oppdater status")}</button>}
      </div>
    </>}
  </SettingsSectionCard>;
}
