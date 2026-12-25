import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, LoaderCircle, Tag } from "lucide-react";
import { executeProtectedGraphqlRequest } from "../../../app/api/protectedGraphqlClient";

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
    executeProtectedGraphqlRequest({ query: GET_VENDOR_OFFER_SETTINGS_QUERY })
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
      const data = await executeProtectedGraphqlRequest({
        query: UPDATE_VENDOR_OFFER_SETTINGS_MUTATION,
        variables: {
          acceptsOfferRequests,
          minimumOfferAmount: trimmedAmount ? trimmedAmount : null,
        },
      });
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
    <section className="mt-5 overflow-hidden rounded-[20px] border border-[#e6dad0] bg-white shadow-[0_8px_22px_rgba(55,31,13,0.04)]">
      <div className="flex items-center gap-3 border-b border-[#efe6de] bg-[#fffaf6] px-5 py-4">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#f2d6c4] bg-[#fff3eb] text-[#cf6e38]">
          <Tag size={17} />
        </span>
        <div>
          <h2 className="text-[17px] font-bold text-[#14100d]">
            {isNo ? "Tilbudsforespørsler" : "Request an Offer"}
          </h2>
          <p className="text-[12.5px] text-[#3a3029]">
            {isNo
              ? "La kunder be om tilbud på større bestillinger over et valgt minstebeløp."
              : "Allow customers to request a custom offer on larger orders above your minimum amount."}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-[#efe6de] bg-[#faf7f4] px-4 py-3.5">
          <div>
            <p className="text-[14px] font-bold text-[#14100d]">
              {isNo ? "Ta imot tilbudsforespørsler" : "Accept offer requests"}
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#3a3029]">
              {isNo
                ? "Når slått av skjules «Be om tilbud» for nye kunder, men eksisterende forespørsler kan fortsatt besvares."
                : "When turned off, new customers cannot request offers, while existing requests can still be answered."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={acceptsOfferRequests}
            disabled={loading || saving}
            onClick={() => {
              setAcceptsOfferRequests((prev) => !prev);
              setError("");
              setSuccessMessage("");
            }}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition ${
              acceptsOfferRequests ? "bg-[#cf6e38]" : "bg-[#d5cbc2]"
            } disabled:cursor-not-allowed disabled:opacity-60`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                acceptsOfferRequests ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <div>
          <label className="block text-[13px] font-bold text-[#14100d]">
            {isNo ? "Minstebeløp for tilbud (hele NOK)" : "Minimum order amount for offers (whole NOK)"}
          </label>
          <div className="mt-1.5 flex max-w-[320px] items-center overflow-hidden rounded-[12px] border border-[#dfd4cb] bg-white focus-within:border-[#cf6e38]">
            <input
              type="text"
              inputMode="numeric"
              disabled={loading || saving}
              value={minimumOfferAmount}
              onChange={(e) => {
                setMinimumOfferAmount(e.target.value);
                setError("");
                setSuccessMessage("");
              }}
              placeholder="50000"
              className="w-full px-3.5 py-2.5 text-[14px] font-semibold text-[#14100d] outline-none disabled:bg-[#faf7f4]"
            />
            <span className="border-l border-[#efe6de] bg-[#faf7f4] px-3 py-2.5 text-[13px] font-bold text-[#3a3029]">
              kr
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[#5c5047]">
            {isNo
              ? "Kun hele kroner, f.eks. 50000. Beløpet beholdes selv om du slår funksjonen av og på igjen."
              : "Whole NOK only, e.g. 50000. Your saved amount is preserved if you toggle off and back on."}
          </p>
        </div>

        {error ? (
          <p role="alert" className="rounded-[10px] border border-[#f2cccc] bg-[#fff2f2] px-3.5 py-2.5 text-[13px] font-medium text-[#b83636]">
            {error}
          </p>
        ) : null}

        {successMessage ? (
          <p role="status" className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#c7e6d1] bg-[#eefaf2] px-3.5 py-2 text-[13px] font-semibold text-[#1c7a42]">
            <Check size={15} />
            {successMessage}
          </p>
        ) : null}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || saving}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[12px] bg-[#cf6e38] px-5 py-2.5 text-[13.5px] font-bold text-white shadow-[0_6px_16px_rgba(207,110,56,0.22)] transition hover:bg-[#b95d2b] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? <LoaderCircle size={15} className="animate-spin" /> : null}
            {isNo ? "Lagre tilbudsinnstillinger" : "Save offer settings"}
          </button>
        </div>
      </form>
    </section>
  );
}
