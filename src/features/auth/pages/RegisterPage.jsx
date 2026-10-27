import { Navigate, useNavigate } from "react-router-dom";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FiArrowRight, FiEdit3 } from "react-icons/fi";

import AuthCard from "../components/AuthCard";
import AuthLayout from "../layouts/AuthLayout";
import { useAuth } from "../hooks/useAuth";
import { getVendorPostLoginPath } from "../api/authApi";
import {
  sendSignupOtpRequest,
  verifySignupOtpRequest,
} from "../api/authApi";
import {
  showVendorErrorAlert,
  showVendorSuccessToast,
} from "../../../utils/vendorAlerts";

const SIGNUP_OTP_LENGTH = 6;
const NORWAY_COUNTRY_CODE = "+47";

const SIGNUP_STEP = {
  FORM: "form",
  VERIFY: "verify",
};

const initialFormState = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  companyName: "",
  postCode: "",
  password: "",
  confirmPassword: "",
};

function getReadableErrorMessage(error) {
  if (typeof error === "string" && error.trim()) {
    return error;
  }

  if (error && typeof error === "object" && "message" in error && error.message) {
    return error.message;
  }

  return "Registration failed.";
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isStrongPassword(password) {
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function extractNorwegianLocalPhone(phone) {
  const compactPhone = `${phone ?? ""}`.replace(/[\s()-]/g, "").trim();

  if (compactPhone.startsWith("0047")) {
    return compactPhone.slice(4).replace(/\D/g, "").slice(0, 8);
  }

  if (compactPhone.startsWith(NORWAY_COUNTRY_CODE)) {
    return compactPhone.slice(NORWAY_COUNTRY_CODE.length).replace(/\D/g, "").slice(0, 8);
  }

  return compactPhone.replace(/\D/g, "").slice(0, 8);
}

function normalizeNorwegianPhoneNumber(phone) {
  return `${NORWAY_COUNTRY_CODE}${extractNorwegianLocalPhone(phone)}`;
}

function isValidNorwegianPhone(phone) {
  return /^[2-9]\d{7}$/.test(extractNorwegianLocalPhone(phone));
}

function getPasswordStrength(password) {
  const checks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const score = checks.filter(Boolean).length;

  if (!password) {
    return {
      barClassName: "bg-[#eadfd6]",
      filledBars: 0,
      isVisible: false,
      label: "Weak",
      toneClassName: "text-[11px] font-bold uppercase tracking-[0.08em] text-[#8a7769]",
    };
  }

  if (score <= 2) {
    return {
      barClassName: "bg-[#d76a4a]",
      filledBars: 1,
      isVisible: true,
      label: "Weak",
      toneClassName: "text-[11px] font-bold uppercase tracking-[0.08em] text-[#d76a4a]",
    };
  }

  if (score <= 4) {
    return {
      barClassName: "bg-[#d6a23d]",
      filledBars: 2,
      isVisible: true,
      label: "Medium",
      toneClassName: "text-[11px] font-bold uppercase tracking-[0.08em] text-[#b8841f]",
    };
  }

  return {
    barClassName: "bg-[#4d9b5f]",
    filledBars: 3,
    isVisible: true,
    label: "Strong",
    toneClassName: "text-[11px] font-bold uppercase tracking-[0.08em] text-[#3f7f4e]",
  };
}

export default function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [signupStep, setSignupStep] = useState(SIGNUP_STEP.FORM);
  const [formState, setFormState] = useState(initialFormState);
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const passwordStrength = useMemo(
    () => getPasswordStrength(formState.password),
    [formState.password],
  );

  if (isAuthenticated) {
    return <Navigate to={getVendorPostLoginPath(user)} replace />;
  }

  function handleFieldChange(field) {
    return (event) => {
      const nextValue = field === "phone" ? extractNorwegianLocalPhone(event.target.value) : event.target.value;
      setFormState((current) => ({
        ...current,
        [field]: nextValue,
      }));
      setFormErrors((current) => ({
        ...current,
        [field]: "",
      }));

      if (field === "email" && signupStep === SIGNUP_STEP.VERIFY) {
        setSignupStep(SIGNUP_STEP.FORM);
        setOtpCode("");
        setOtpError("");
      }

      if (field === "phone" && signupStep === SIGNUP_STEP.VERIFY) {
        setSignupStep(SIGNUP_STEP.FORM);
        setOtpCode("");
        setOtpError("");
      }
    };
  }

  async function handleSendOtp() {
    setFormErrors({});

    if (
      !formState.firstName.trim() ||
      !formState.lastName.trim() ||
      !formState.email.trim() ||
      !formState.phone.trim() ||
      !formState.companyName.trim() ||
      !formState.postCode.trim() ||
      !formState.password.trim() ||
      !formState.confirmPassword.trim()
    ) {
      await showVendorErrorAlert(t("auth.validation.allRequired"), t("auth.validation.incomplete"));
      return;
    }

    if (!isValidEmail(formState.email)) {
      await showVendorErrorAlert(t("auth.validation.invalidEmail"), t("auth.validation.invalidEmailTitle"));
      return;
    }

    if (!/^\d+$/.test(formState.postCode.trim())) {
      await showVendorErrorAlert(t("auth.validation.invalidPostCode"), t("auth.validation.invalidPostCodeTitle"));
      return;
    }

    if (!isValidNorwegianPhone(formState.phone)) {
      await showVendorErrorAlert(
        t("auth.validation.invalidPhone"),
        t("auth.validation.invalidPhoneTitle"),
      );
      return;
    }

    const normalizedPhone = normalizeNorwegianPhoneNumber(formState.phone);

    if (!isStrongPassword(formState.password)) {
      await showVendorErrorAlert(
        t("auth.validation.weakPassword"),
        t("auth.validation.weakPasswordTitle"),
      );
      return;
    }

    if (formState.password !== formState.confirmPassword) {
      await showVendorErrorAlert(t("auth.validation.passwordsMismatch"), t("auth.validation.mismatchTitle"));
      return;
    }

    setIsSendingOtp(true);

    try {
      const result = await sendSignupOtpRequest({
        ...formState,
        phone: normalizedPhone,
      });
      setOtpCode("");
      setOtpError("");
      setSignupStep(SIGNUP_STEP.VERIFY);
      await showVendorSuccessToast(result.message || t("auth.register.codeSent"));
    } catch (error) {
      const phoneError = error?.fieldErrors?.phone?.[0] || "";
      const emailError = error?.fieldErrors?.email?.[0] || "";

      if (phoneError || emailError) {
        setFormErrors({
          ...(phoneError ? { phone: phoneError } : {}),
          ...(emailError ? { email: emailError } : {}),
        });
      }

      await showVendorErrorAlert(getReadableErrorMessage(error), t("auth.validation.unableToSend"));
    } finally {
      setIsSendingOtp(false);
    }
  }

  async function handleVerifyOtp() {
    if (!new RegExp(`^\\d{${SIGNUP_OTP_LENGTH}}$`).test(otpCode)) {
      setOtpError(t("auth.validation.codeLength", { count: SIGNUP_OTP_LENGTH }));
      return;
    }

    setOtpError("");
    setIsVerifyingOtp(true);

    try {
      const result = await verifySignupOtpRequest({
        ...formState,
        phone: normalizeNorwegianPhoneNumber(formState.phone),
        email: formState.email,
        otp: otpCode,
      });
      await showVendorSuccessToast(result?.message || t("auth.register.created"));
      setFormState(initialFormState);
      setOtpCode("");
      setSignupStep(SIGNUP_STEP.FORM);
      navigate("/auth/login", { replace: true });
    } catch (error) {
      const fieldOtpError = error?.fieldErrors?.otp?.[0] || "";

      if (fieldOtpError) {
        setOtpError(fieldOtpError);
      } else {
        await showVendorErrorAlert(
          getReadableErrorMessage(error),
          t("auth.validation.unableToVerify"),
        );
      }
    } finally {
      setIsVerifyingOtp(false);
    }
  }

  return (
    <AuthLayout>
      <AuthCard
        actionDisabled={isSendingOtp || isVerifyingOtp}
        actionLabel={
          signupStep === SIGNUP_STEP.VERIFY
            ? isVerifyingOtp
              ? t("auth.register.verifying")
              : t("auth.register.verifySubmit")
            : isSendingOtp
              ? t("auth.register.sending")
              : t("auth.register.submit")
        }
        auxiliaryLinkLabel={t("auth.register.alreadyAccount")}
        auxiliaryLinkTo="/auth/login"
        fieldsColumnsClassName="grid grid-cols-1 gap-3 sm:grid-cols-2"
        fields={
          signupStep === SIGNUP_STEP.FORM
            ? [
                {
            label: t("auth.register.firstName"),
                  name: "firstName",
                  onChange: handleFieldChange("firstName"),
                  placeholder: "Sarah",
                  value: formState.firstName,
                },
                {
            label: t("auth.register.lastName"),
                  name: "lastName",
                  onChange: handleFieldChange("lastName"),
                  placeholder: "Jensen",
                  value: formState.lastName,
                },
                {
                  label: t("auth.emailAddress"),
                  autoComplete: "email",
                  name: "email",
                  onChange: handleFieldChange("email"),
                  placeholder: "corporate.eats@example.com",
                  type: "email",
                  value: formState.email,
                  errorText: formErrors.email,
                  helperText: t("auth.register.emailHelp"),
                },
                {
                  errorText: formErrors.phone,
                  helperText: t("auth.validation.phoneHelp"),
                  inputMode: "numeric",
                  label: t("auth.register.phone"),
                  maxLength: 8,
                  name: "phone",
                  onChange: handleFieldChange("phone"),
                  pattern: "[0-9]{8}",
                  placeholder: "98765432",
                  prefixText: NORWAY_COUNTRY_CODE,
                  type: "tel",
                  autoComplete: "tel",
                  value: formState.phone,
                },
                {
                  label: t("auth.register.company"),
                  name: "companyName",
                  onChange: handleFieldChange("companyName"),
                  placeholder: "Nordic Gourmet Catering",
                  value: formState.companyName,
                },
                {
                  label: t("auth.register.postCode"),
                  name: "postCode",
                  onChange: handleFieldChange("postCode"),
                  placeholder: "9021",
                  value: formState.postCode,
                },
                {
                  label: t("auth.password"),
                  autoComplete: "new-password",
                  name: "password",
                  onChange: handleFieldChange("password"),
                  placeholder: t("auth.register.createPassword"),
                  strengthIndicator: passwordStrength,
                  type: "password",
                  value: formState.password,
                },
                {
                  label: t("auth.confirmPassword"),
                  autoComplete: "new-password",
                  name: "confirmPassword",
                  onChange: handleFieldChange("confirmPassword"),
                  placeholder: t("auth.register.confirmPlaceholder"),
                  type: "password",
                  value: formState.confirmPassword,
                },
              ]
            : [
                {
                  label: t("auth.register.codeLabel"),
                  inputMode: "numeric",
                  maxLength: SIGNUP_OTP_LENGTH,
                  name: "otp",
                  onChange: (event) => {
                    setOtpError("");
                    setOtpCode(
                      event.target.value.replace(/\D/g, "").slice(0, SIGNUP_OTP_LENGTH),
                    );
                  },
                  placeholder: "Enter 6-digit code",
                  type: "text",
                  value: otpCode,
                  helperText: t("auth.register.codeHelp", { email: formState.email }),
                  errorText: otpError,
                  containerClassName: "sm:col-span-2",
                },
              ]
        }
        extraContent={
          signupStep === SIGNUP_STEP.VERIFY ? (
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  setSignupStep(SIGNUP_STEP.FORM);
                  setOtpCode("");
                  setOtpError("");
                }}
                disabled={isSendingOtp || isVerifyingOtp}
                className="type-para inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#d9cdc3] bg-white font-bold text-[#7b6f66] transition duration-150 hover:border-[#cf6e38] hover:text-[#cf6e38] disabled:cursor-not-allowed disabled:opacity-55"
              >
                <FiEdit3 className="text-[14px]" />
                {t("auth.register.edit")}
              </button>
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={isSendingOtp || isVerifyingOtp}
                className="type-para inline-flex min-h-[42px] w-full items-center justify-center rounded-lg border border-[#cf6e38] bg-white font-bold text-[#cf6e38] transition duration-150 hover:bg-[#fff4ee] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {isSendingOtp ? t("auth.register.sending") : t("auth.register.resend")}
              </button>
            </div>
          ) : null
        }
        footerLinkLabel={t("auth.register.signIn")}
        footerLinkTo="/auth/login"
        footerText={t("auth.register.alreadyAccount")}
        formClassName="px-6 pb-6 pt-7"
        maxWidthClassName="sm:max-w-[760px]"
        onAction={signupStep === SIGNUP_STEP.VERIFY ? handleVerifyOtp : handleSendOtp}
        subtitle={
          signupStep === SIGNUP_STEP.VERIFY
            ? t("auth.register.verifySubtitle", { email: formState.email })
            : t("auth.register.subtitle")
        }
        title={
          signupStep === SIGNUP_STEP.VERIFY
            ? t("auth.register.verifyTitle")
            : t("auth.register.title")
        }
      />
    </AuthLayout>
  );
}
