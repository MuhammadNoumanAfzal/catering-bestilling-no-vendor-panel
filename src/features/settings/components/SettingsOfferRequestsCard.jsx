import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, LoaderCircle } from "lucide-react";
import { executeProtectedGraphqlRequest } from "../../../app/api/protectedGraphqlClient";
import SettingsSectionCard from "./SettingsSectionCard";
import SettingsToggleRow from "./SettingsToggleRow";

const GET_VENDOR_OFFER_SETTINGS_QUERY = `
  query GetVendorOfferSettings {
    me {
      vendor {
        id
        acceptsOfferRequests
        minimumOfferAmount
      }
    }
  }
`;

const UPDATE_VENDOR_OFFER_SETTINGS_MUTATION = `
  mutation UpdateVendorOfferSettings($acceptsOfferRequests: Boolean!, $minimumOfferAmount: String) {
    updateVendorOfferSettings(
      acceptsOfferRequests: $acceptsOfferRequests
      minimumOfferAmount: $minimumOfferAmount
    ) {
      success
      message
      vendor {
        id
        acceptsOfferRequests
        minimumOfferAmount
      }
    }
  }
`;

function validateMinimumAmount(rawValue, isEnabled, isNo) {
  const trimmed = String(rawValue ?? "").trim();
  if (!isEnabled) return "";
  if (!trimmed) {
    return isNo
      ? "Skriv inn et minstebeløp i hele kroner (NOK) når tilbudsforespørsler er slått på."
      : "Enter a minimum amount in whole NOK when offer requests are enabled.";
  }
  if (!/^\d+$/.test(trimmed)) {
    return isNo
      ? "Skriv kun hele tall uten desimaler, bokstaver eller minustegn (f.eks. 50000)."
      : "Enter whole numbers only — no decimals, letters, or negative signs (e.g. 50000).";
  }
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num <= 0) {
    return isNo
      ? "Minstebeløpet må være større enn 0 kr."
      : "Minimum amount must be greater than 0 NOK.";
  }
  return "";
}

export default function SettingsOfferRequestsCard() {
  const { i18n } = useTranslation();
  const isNo = /^(no|nb|nn)/i.test(i18n.resolvedLanguage || i18n.language || "nb");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [acceptsOfferRequests, setAcceptsOfferRequests] = useState(false);
  const [minimumOfferAmount, setMinimumOfferAmount] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    let active = true;
    executeProtectedGraphqlRequest(GET_VENDOR_OFFER_SETTINGS_QUERY, {})
      .then((data) => {
        if (!active) return;
        const vendor = data?.me?.vendor;
        if (vendor) {
          setAcceptsOfferRequests(Boolean(vendor.acceptsOfferRequests));
          const rawAmount = vendor.minimumOfferAmount;
          if (rawAmount != null && rawAmount !== "") {
            const parsed = Math.trunc(Number(rawAmount));
            setMinimumOfferAmount(Number.isFinite(parsed) && parsed > 0 ? String(parsed) : String(rawAmount));
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(event) {
    event.preventDefault();
    setSuccessMessage("");
    const validationError = validateMinimumAmount(minimumOfferAmount, acceptsOfferRequests, isNo);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError("");
    setSaving(true);
    try {
      const trimmedAmount = String(minimumOfferAmount ?? "").trim();
      const data = await executeProtectedGraphqlRequest(
        UPDATE_VENDOR_OFFER_SETTINGS_MUTATION,
        {
          acceptsOfferRequests,
          minimumOfferAmount: trimmedAmount ? trimmedAmount : null,
        },
      );
      const result = data?.updateVendorOfferSettings;
      if (!result?.success) {
        setError(
          result?.message ||
            (isNo ? "Kunne ikke lagre tilbudsinnstillinger." : "Could not save offer settings."),
        );
        return;
      }
      if (result.vendor) {
        setAcceptsOfferRequests(Boolean(result.vendor.acceptsOfferRequests));
        if (result.vendor.minimumOfferAmount != null && result.vendor.minimumOfferAmount !== "") {
          const parsed = Math.trunc(Number(result.vendor.minimumOfferAmount));
          setMinimumOfferAmount(
            Number.isFinite(parsed) && parsed > 0
              ? String(parsed)
              : String(result.vendor.minimumOfferAmount),
          );
        }
      }
      setSuccessMessage(
        isNo ? "Tilbudsinnstillinger lagret." : "Offer request settings saved.",
      );
    } catch (err) {
      setError(
        err?.message ||
          (isNo ? "Kunne ikke lagre tilbudsinnstillinger." : "Could not save offer settings."),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsSectionCard
      title={isNo ? "Tilbudsforespørsler" : "Request an offer"}
      description={
        isNo
          ? "La kunder be om tilbud over et valgt minstebeløp."
          : "Allow customers to request custom offers above your minimum amount."
      }
    >
      <form onSubmit={handleSave} className="space-y-3.5">
        <SettingsToggleRow
          checked={acceptsOfferRequests}
          disabled={loading || saving}
          helper={
            isNo
              ? "Skjuler «Be om tilbud» for nye kunder når slått av."
              : "Hides Request an Offer for new customers when off."
          }
          label={isNo ? "Ta imot tilbudsforespørsler" : "Accept offer requests"}
          onToggle={() => {
            setAcceptsOfferRequests((prev) => !prev);
            setError("");
            setSuccessMessage("");
          }}
        />

        <div>
          <label className="block text-[12.5px] font-semibold text-[#14100d]">
            {isNo ? "Minstebeløp for tilbud (hele NOK)" : "Minimum order amount (whole NOK)"}
          </label>
          <div className="mt-1.5 flex items-center overflow-hidden rounded-[10px] border border-[#dfd4cb] bg-white focus-within:border-[#cf6e38]">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              disabled={loading || saving}
              value={minimumOfferAmount}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/\D/g, "");
                setMinimumOfferAmount(digitsOnly);
                setError("");
                setSuccessMessage("");
              }}
              placeholder="50000"
              className="w-full px-3 py-2 text-[13.5px] font-medium tabular-nums text-[#14100d] outline-none disabled:bg-[#faf7f4]"
            />
            <span className="border-l border-[#efe6de] bg-[#faf7f4] px-3 py-2 text-[12px] font-semibold text-[#3a3029]">
              kr
            </span>
          </div>
          <p className="mt-1 text-[11.5px] leading-4 text-[#6d625a]">
            {isNo
              ? "Kun hele kroner, f.eks. 50000. Beløpet beholdes hvis du slår av og på igjen."
              : "Whole NOK only, e.g. 50000. Saved amount is preserved when toggled off and on."}
          </p>
        </div>

        {error ? (
          <p role="alert" className="rounded-[10px] border border-[#f2cccc] bg-[#fff2f2] px-3 py-2 text-[12.5px] font-medium text-[#b83636]">
            {error}
          </p>
        ) : null}

        {successMessage ? (
          <p role="status" className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#c7e6d1] bg-[#eefaf2] px-3 py-1.5 text-[12.5px] font-semibold text-[#1c7a42]">
            <Check size={14} />
            {successMessage}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={loading || saving}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#cf6e38] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#b95d2b] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? <LoaderCircle size={14} className="animate-spin" /> : null}
          {isNo ? "Lagre tilbudsinnstillinger" : "Save offer settings"}
        </button>
      </form>
    </SettingsSectionCard>
  );
}
