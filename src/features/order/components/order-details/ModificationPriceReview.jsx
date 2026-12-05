import {dateTime} from '../../../offers/offerFormat.js';
import { useTranslation } from 'react-i18next';
import { formatMoney } from '../../../../utils/formatMoney.js';
import { modificationReviewAmounts } from '../../utils/modificationReview.js';
export default function ModificationPriceReview({request}) {
 const {i18n}=useTranslation();const nb=/^(no|nb|nn)/i.test(i18n.resolvedLanguage||i18n.language);const text=(en,no)=>nb?no:en;
 const settlementState=String(request.paymentAdjustmentState||'');
 const amounts=modificationReviewAmounts(request);const unavailable=text('Unavailable','Ikke tilgjengelig');
 return <section data-modification-pricing className="mt-4 rounded-xl border border-[#e7ded5] bg-white p-4 text-[#201b17]">
  <h3 className="text-[16px]! font-semibold">{text('Change request pricing','Pris for endringsforespørsel')}</h3>
  <dl className="mt-3 grid gap-4 sm:grid-cols-3">
   <div><dt className="text-[14px]!">{text('Current order total','Gjeldende ordretotal')}</dt><dd className="mt-1 text-[18px]! font-semibold">{amounts.oldTotal!==null&&amounts.oldTotal>=0?formatMoney(amounts.oldTotal):unavailable}</dd></div>
   <div><dt className="text-[14px]!">{text('Proposed order total','Foreslått ordretotal')}</dt><dd className="mt-1 text-[18px]! font-semibold text-[#b7491b]">{amounts.newTotal===null?unavailable:formatMoney(amounts.newTotal)}</dd></div>
   <div><dt className="text-[14px]!">{amounts.delta<0?text('Decrease in order value','Reduksjon i ordreverdi'):text('Additional order value','Økning i ordreverdi')}</dt><dd className="mt-1 text-[18px]! font-semibold">{amounts.delta===null?unavailable:formatMoney(Math.abs(amounts.delta))}</dd></div>
  </dl>
  {!amounts.valid && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-[14px]! text-red-900">{text('Pricing could not be confirmed. Refresh or contact support before approving.','Prisen kunne ikke bekreftes. Oppdater eller kontakt kundestøtte før godkjenning.')}</p>}
  <p className="mt-3 border-t border-[#eee5dd] pt-3 text-[14px]!">{text('Prices include applicable VAT.','Prisene inkluderer gjeldende mva.')}{amounts.delta<0&&' '+text('Any refund must be confirmed by the payment provider.','En eventuell refusjon må bekreftes av betalingsleverandøren.')}</p>
  {(request.status!=='REJECTED' && settlementState!=='AWAITING_INITIAL_PAYMENT' && (request.requiresAdditionalPayment===true || request.requiresCustomerReauthorization===true)) && <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-[14px]! text-amber-950">{text('The change is awaiting payment confirmation. The current order remains in effect until the change is applied.','Endringen venter på betalingsbekreftelse. Den gjeldende bestillingen gjelder til endringen er gjennomført.')}</p>}
  {Number(request.refundableAmount)>0 && <p className="mt-2 text-[14px]!">{text('Potential release/refund','Mulig frigivelse/refusjon')}: {formatMoney(Number(request.refundableAmount))}. {text('Final settlement must be confirmed by the payment service.','Endelig oppgjør må bekreftes av betalingstjenesten.')}</p>}
  {request.status!=='REJECTED' && settlementState==='AWAITING_INITIAL_PAYMENT' && <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-[14px]! text-amber-950">{text('Changes applied; initial payment for the updated order is still required.','Endringene er gjennomf\u00f8rt; den oppdaterte bestillingen m\u00e5 fortsatt betales.')}</p>}
  {request.status!=='REJECTED' && settlementState==='AWAITING_REAUTHORIZATION' && !request.requiresAdditionalPayment && !request.requiresCustomerReauthorization && <p role="status" className="mt-3 rounded-lg bg-blue-50 p-3 text-[14px]! text-blue-950">{text('Waiting for payment confirmation.','Venter på betalingsbekreftelse.')}</p>}
  {request.status!=='REJECTED' && ['PENDING','PENDING_VENDOR_APPROVAL'].includes(request.status) && request.eligibilityReason && (request.canApprove===false||request.canReject===false) && <p className="mt-2 text-[14px]!">{request.eligibilityReason}</p>}
  {request.status!=='REJECTED' && settlementState!=='AWAITING_INITIAL_PAYMENT' && request.outstandingGap!=null && <p className="mt-2 text-[14px]!">{text("Outstanding for proposed change","Utestående for foreslått endring")}: {formatMoney(Number(request.outstandingGap))}</p>}
  {request.status!=='REJECTED' && request.paymentExpiresAt && <p className="mt-2 text-[14px]!">{text("Payment deadline","Betalingsfrist")}: {dateTime(request.paymentExpiresAt,text)}</p>}
  {request.appliedAt && <p className="mt-2 text-[14px]!">{text('Changes applied','Endringer anvendt')}: {dateTime(request.appliedAt,text)}</p>}
 </section>;
}
