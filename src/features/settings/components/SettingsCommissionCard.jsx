import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LockKeyhole, Percent } from "lucide-react";
import SettingsSectionCard from "./SettingsSectionCard";
import { getVendorCommission } from "../api/commissionApi";

export default function SettingsCommissionCard() {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState({ loading: true, error: false, effectiveRate: null, globalRate: null, hasVendorOverride: false });
  useEffect(() => {
    let active = true;
    getVendorCommission().then((rates) => {
      if (active) setState({ loading: false, error: false, ...rates });
    }).catch(() => {
      if (active) setState({ loading: false, error: true, effectiveRate: null, globalRate: null });
    });
    return () => { active = false; };
  }, []);
  const formatRate = (rate) => rate === null
    ? t("settings.commission.unavailable")
    : `${new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(rate)}%`;
  const displayedRate = state.effectiveRate ?? state.globalRate;
  return (
    <SettingsSectionCard title={t("settings.commission.title")} description={t("settings.commission.description")}>
      <div className="flex items-center gap-2 text-[11px] font-semibold text-[#92725a]"><LockKeyhole size={13}/>{t("settings.commission.managedByAdmin")}</div>
      <dl className="mt-4 grid min-w-0 gap-3" aria-live="polite">
        <div className="min-w-0 rounded-xl border border-[#eddfd3] bg-[#fffaf6] p-4">
          <dt className="flex items-center gap-2 text-xs text-[#806d60]"><Percent size={14}/>{state.hasVendorOverride ? t("settings.commission.applied") : t("settings.commission.global")}</dt>
          <dd className="mt-2 break-words text-[20px] font-bold text-[#533b2c]">{state.loading ? t("settings.commission.loading") : formatRate(displayedRate)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs leading-6 text-[#8a796c]">{t("settings.commission.help")}</p>
      {state.error && <p role="alert" className="mt-2 text-xs text-[#ad4c32]">{t("settings.commission.error")}</p>}
    </SettingsSectionCard>
  );
}