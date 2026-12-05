import {FiCalendar,FiChevronDown,FiShield} from 'react-icons/fi';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useTranslation} from 'react-i18next';
import Swal from 'sweetalert2';
import {executeProtectedGraphqlRequest} from '../../../app/api/protectedGraphqlClient';
const graphqlRequest=({query,variables})=>executeProtectedGraphqlRequest(query,variables);
const withBaseOptions=value=>({...value,confirmButtonColor:'#c65320'});
import {paymentCapabilities,ORDER_PAYMENT_LIFECYCLE,REPORT_PAYMENT_COMPLAINT,DELETE_SAVED_CARD,safeCardMetadata} from '../utils/paymentLifecycle.js';
const checkoutPaymentUrl=()=>{throw new Error('Vendor cannot initiate customer payment.');};
import {dateTime} from '../../offers/offerFormat.js';
export default function PaymentLifecyclePanel(props){return <LifecycleContent key={String(props.orderId)} {...props}/>;}
function LifecycleContent({orderId,readOnly=false,send=graphqlRequest}){
 const {i18n}=useTranslation();const text=(en,no)=>/^(no|nb|nn)/i.test(i18n.language)?no:en;
 const [data,setData]=useState(null),[capabilities,setCapabilities]=useState(null),[error,setError]=useState(false),[busy,setBusy]=useState(false),[saved,setSaved]=useState('');
 const active=useRef(true),sequence=useRef(0),lock=useRef(false),keys=useRef(new Map());
 const refresh=useCallback(()=>{const seq=++sequence.current;return paymentCapabilities(send).then(async caps=>{if(active.current)setCapabilities(caps);if(!caps.lifecycle)return;const response=await send({query:ORDER_PAYMENT_LIFECYCLE,variables:{id:orderId}});if(!response?.clientOrder?.paymentLifecycle)throw new Error('Unavailable');if(active.current&&seq===sequence.current){setData(response.clientOrder.paymentLifecycle);setError(false);}}).catch(()=>{if(active.current&&seq===sequence.current)setError(true);});},[orderId,send]);
 useEffect(()=>{active.current=true;void refresh();const timer=setInterval(()=>{if(document.visibilityState==='visible'&&!lock.current)void refresh();},10000);return()=>{active.current=false;clearInterval(timer);};},[refresh]);
 async function action(kind){
  if(lock.current||error||!data?.revision||readOnly||saved===kind)return;
  if(kind==='complaint'?(!capabilities.complaint||!data.canReportComplaint):(!capabilities.deleteCard||!data.canDeleteSavedCard))return;
  lock.current=true;
  try{
   const complaint=kind==='complaint';
   const result=await Swal.fire(withBaseOptions({title:complaint?text('Report a delivery problem','Meld fra om et leveringsproblem'):text('Remove saved card?','Fjern lagret kort?'),text:complaint?text('Describe the problem. Capture is paused only after the server confirms your report.','Beskriv problemet. Belastning stanses først når serveren bekrefter meldingen.'):text('This removes the saved payment credential, not an existing payment or refund.','Dette fjerner den lagrede betalingsopplysningen, ikke en eksisterende betaling eller refusjon.'),...(complaint?{input:'textarea',inputValidator:value=>String(value||'').trim().length>=10?undefined:text('Please enter at least 10 characters.','Skriv minst 10 tegn.')}:{}),showCancelButton:true,confirmButtonText:complaint?text('Send report','Send melding'):text('Remove card','Fjern kort')}));
   if(!result.isConfirmed||!active.current)return;
   setBusy(true);sequence.current++;
   const message=String(result.value||'').trim();const fingerprint=JSON.stringify({kind,revision:data.revision,message});if(!keys.current.has(fingerprint))keys.current.set(fingerprint,crypto.randomUUID());
   const response=await send({query:complaint?REPORT_PAYMENT_COMPLAINT:DELETE_SAVED_CARD,variables:{orderId,expectedRevision:data.revision,idempotencyKey:keys.current.get(fingerprint),...(complaint?{message}:{})}});
   if(!(complaint?response?.reportOrderPaymentComplaint:response?.deleteOrderSavedCard)?.success)throw new Error('Not saved');
   if(active.current){setSaved(kind);await refresh();}
  }catch{if(active.current)setError(true);}finally{lock.current=false;if(active.current)setBusy(false);}
 }
 if(!capabilities?.lifecycle)return null;
 const card=safeCardMetadata(data?.card);let actionUrl=null;try{if(data?.actionRequired&&data?.actionUrl)actionUrl=checkoutPaymentUrl(data.actionUrl);}catch{/* Only trusted hosted payment links are followed. */}
 const money=value=>value!=null&&Number.isFinite(Number(value))?new Intl.NumberFormat('nb-NO',{style:'currency',currency:'NOK'}).format(Number(value)):text('Unavailable','Ikke tilgjengelig');
 return <section className="rounded-lg border border-[#ddd4cb] bg-white p-4 text-[#302923] shadow-[0_1px_4px_rgba(38,23,14,0.05)]">
  <div className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff2e8] text-[#c65320]"><FiShield size={17}/></span><div><h3 className="text-[16px]! font-bold">{text('Payment schedule','Betalingsplan')}</h3><p className="mt-0.5 text-[12px]! text-[#786a5d]">{text('Important payment dates','Viktige betalingsdatoer')}</p></div></div>
  {error&&<p role="alert" className="mt-2 text-sm text-red-800">{text('The latest status could not be confirmed. Refresh before retrying.','Siste status kunne ikke bekreftes. Oppdater før du prøver igjen.')} <button type="button" onClick={refresh} className="underline">{text('Refresh','Oppdater')}</button></p>}
  {saved&&<p role="status" className="mt-2 text-sm text-green-800">{saved==='complaint'?text('Report saved. Check the confirmed capture status below.','Meldingen er lagret. Se bekreftet belastningsstatus nedenfor.'):text('Saved card removal confirmed.','Fjerning av lagret kort er bekreftet.')}</p>}
  {data&&<>
   <p className="mt-2 text-sm">{text('Method','Betalingsmåte')}: {data.method}</p>
   {data.capturePaused&&<p role="status" className="mt-3 rounded-lg bg-amber-100 p-3 text-amber-950">{text('Capture is paused pending an admin decision.','Belastning er stanset i påvente av en administratoravgjørelse.')}</p>}
   {data.actionRequired&&<p role="status" className="mt-3 text-red-800">{text('Payment action is required. Follow the payment link or contact support before the deadline.','En betalingshandling kreves. Følg betalingslenken eller kontakt kundestøtte før fristen.')}</p>}
   <details className="group mt-3 overflow-hidden rounded-lg border border-[#eee5dc]"><summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-3 text-[13px]! font-semibold [&::-webkit-details-marker]:hidden"><span className="flex items-center gap-2"><FiCalendar className="text-[#c65320]"/>{text('View payment timeline','Se betalingstidslinje')}</span><FiChevronDown className="transition group-open:rotate-180"/></summary><dl className="space-y-3 border-t border-[#eee5dc] px-3 py-3 text-[13px]!">{[['authorizationScheduledAt','Scheduled reservation','Planlagt reservasjon'],['authorizationExpiresAt','Reservation expiry','Reservasjonen utløper'],['paymentDueAt','Payment deadline','Betalingsfrist'],['reminderScheduledAt','Payment reminder','Betalingspåminnelse'],['cancellationDeadline','Unpaid-order deadline','Frist for ubetalt ordre'],['captureScheduledAt','Scheduled charge','Planlagt belastning'],['complaintDeadline','Report a problem by','Meld fra om problemer innen']].filter(([key])=>data[key]).map(([key,en,no])=><div key={key}><dt className="text-[12px]! text-[#786a5d]">{text(en,no)}</dt><dd className="mt-0.5 font-semibold text-[#302923]">{dateTime(data[key],text)}</dd></div>)}</dl></details>
   {data.invoiceApprovalState==='DECLINED'&&<p role="status" className="mt-3 text-red-800">{text('Invoice was not approved. Use the secure payment link to choose card or Vipps.','Faktura ble ikke godkjent. Bruk den sikre betalingslenken for ? velge kort eller Vipps.')}</p>}
   {data.refundState&&data.refundState!=='NONE'&&<p className="mt-3 text-sm">{text('Refund status','Refusjonsstatus')}: {data.refundState==='COMPLETED'?text('Refund confirmed to the original payment method.','Refusjon til opprinnelig betalingsm?te er bekreftet.'):data.refundState==='FAILED'?text('Refund needs support review.','Refusjonen m? vurderes av kundest?tte.'):text('Refund or release is pending; it is not confirmed completed.','Refusjon eller frigivelse venter og er ikke bekreftet fullf?rt.')}</p>}
   {data.invoiceProvider&&<p className="mt-3 text-sm">{text('Invoice provider','Fakturaleverandør')}: {data.invoiceProvider}. {data.invoiceApprovalValidityMessage}</p>}
   {data.invoiceApprovalExpiresAt&&<p className="mt-2 text-sm">{text('Invoice approval expires','Fakturagodkjenning utløper')}: {dateTime(data.invoiceApprovalExpiresAt,text)}</p>}
   {card&&<div className="mt-3 text-sm"><p>{card.brand} •••• {card.last4}</p><p>{card.retainedByCustomer?text('Kept for future orders by your choice.','Beholdt for fremtidige bestillinger etter ditt valg.'):text('For this order only.','Kun for denne ordren.')}</p>{!readOnly&&capabilities.deleteCard&&data.canDeleteSavedCard&&saved!=='delete'&&<button type="button" disabled={busy||error} onClick={()=>action('delete')} className="mt-2 font-semibold text-[#b7491b] underline">{text('Remove saved card','Fjern lagret kort')}</button>}</div>}
   {readOnly&&data.commissionPercent!=null&&<p className="mt-3 text-sm">{text('Platform commission','Plattformprovisjon')}: {data.commissionPercent}% · {text('Vendor amount','Leverandørbeløp')}: {money(data.vendorAmount)} · {text('Platform amount','Plattformbeløp')}: {money(data.platformAmount)}</p>}
   {!readOnly&&actionUrl&&!error&&<a href={actionUrl} className="mt-3 inline-flex rounded-lg bg-[#c65320] px-4 py-2 font-semibold text-white">{text('Continue secure payment','Fortsett sikker betaling')}</a>}
   {!readOnly&&capabilities.complaint&&data.canReportComplaint&&saved!=='complaint'&&<button type="button" disabled={busy||error} onClick={()=>action('complaint')} className="mt-3 block rounded-lg bg-[#c65320] px-4 py-2 font-semibold text-white disabled:opacity-50">{text('Report a delivery problem','Meld fra om et leveringsproblem')}</button>}
  </>}
 </section>;
}
