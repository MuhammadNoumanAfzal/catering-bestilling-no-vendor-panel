import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function IdentityVerificationReturnPage() {
  const [params] = useSearchParams();
  const { t } = useTranslation();
  const failed = params.get('identity_verified') === 'failed';
  return <main className="mx-auto max-w-2xl px-4 py-10">
    <section className="rounded-2xl border border-[#eadfd4] bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold text-[#29221c]">{t('identityReturn.title', {defaultValue:'Identity verification'})}</h1>
      <p className="mt-3 text-sm leading-6 text-[#6f6258]">{failed ? t('identityReturn.failed', {defaultValue:'Verification could not be completed. Check your agreement or contact support.'}) : t('identityReturn.pending', {defaultValue:'You have returned from identity verification. Check your agreement for the latest verification status.'})}</p>
      <Link to="/agreement" className="mt-5 inline-flex rounded-lg bg-[#c96432] px-4 py-2 text-sm font-semibold text-white">{t('identityReturn.viewAgreement', {defaultValue:'View agreement'})}</Link>
    </section>
  </main>;
}
