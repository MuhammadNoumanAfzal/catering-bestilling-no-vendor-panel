import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { loadDinteroProfile, safeDinteroUrl } from "../../settings/api/dinteroOnboarding";

export default function DinteroProgress() {
  const { i18n } = useTranslation();
  const nb = /^(nb|no|nn)/i.test(i18n.resolvedLanguage || i18n.language || "");
  const [profile, setProfile] = useState(null);
  useEffect(() => { let active = true; loadDinteroProfile().then(data => { if (active) setProfile(data); }).catch(() => {}); return () => { active = false; }; }, []);
  if (!profile) return null;
  const url = safeDinteroUrl(profile.dinteroOnboardingUrl);
  const label = profile.dinteroOnboardingStatus === "APPROVED" && !profile.dinteroIsApproved ? (nb ? "Venter på endelig bekreftelse" : "Awaiting final confirmation") : ((nb ? profile.dinteroOnboardingStatusLabel : profile.dinteroOnboardingStatusLabelEn) || (nb ? "Status utilgjengelig" : "Status unavailable"));
  return <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eadbcf] bg-[#fffaf6] p-4"><div><h2 className="text-sm font-bold">{nb ? "Dintero utbetalingsverifisering" : "Dintero payout verification"}</h2><p className="mt-1 text-xs text-[#75665b]">{label}</p></div>{!profile.dinteroIsApproved && (url ? <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#ce6735] px-4 py-2 text-sm font-semibold text-white">{nb ? "Fullfør Dintero-skjema" : "Complete Dintero form"}</a> : <Link to="/settings" className="rounded-lg border border-[#dba98d] px-4 py-2 text-sm font-semibold text-[#a84c24]">{nb ? "Utbetalingsinnstillinger" : "Payout settings"}</Link>)}</section>;
}
