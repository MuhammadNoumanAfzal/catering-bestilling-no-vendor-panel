import {useCallback,useEffect,useRef,useState} from 'react';
import {useTranslation} from 'react-i18next';
import Swal from 'sweetalert2';
import {executeProtectedGraphqlRequest} from '../../../app/api/protectedGraphqlClient';
const graphqlRequest=({query,variables})=>executeProtectedGraphqlRequest(query,variables);
const withBaseOptions=value=>({...value,confirmButtonColor:'#c65320'});

import {MODIFICATION_WORKFLOW_QUERY,WITHDRAW_MODIFICATION,canWithdrawModification,modificationPaymentAvailable} from '../utils/modificationWorkflow.js';
import {modificationStatusLabel,paymentAdjustmentLabel} from '../utils/modificationReview.js';
const modificationRetryKey=(attempts,values)=>{const key=JSON.stringify(values);if(!attempts.has(key))attempts.set(key,crypto.randomUUID());return attempts.get(key);};

import {dateTime} from '../../offers/offerFormat.js';

export default function ModificationSettlementNotice(props){
 return <SettlementContent key={String(props.orderId||'')} {...props}/>;
}
function SettlementContent({request:initialRequest,orderId}) {
 const {i18n}=useTranslation();const nb=/^(no|nb|nn)/i.test(i18n.resolvedLanguage||i18n.language);const text=(en,no)=>nb?no:en;
 const [order,setOrder]=useState(null);const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [saved,setSaved]=useState('');
 const active=useRef(true),sequence=useRef(0),lock=useRef(false),attempts=useRef(new Map());
 const refresh=useCallback(async()=>{
  const seq=++sequence.current;
  try{const data=await graphqlRequest({query:MODIFICATION_WORKFLOW_QUERY,variables:{id:orderId}});if(!data?.clientOrder)throw new Error('Unavailable');if(active.current&&seq===sequence.current){setOrder(data.clientOrder);setError('');}}
  catch{if(active.current&&seq===sequence.current)setError('refresh');}
 },[orderId]);
 useEffect(()=>{active.current=true;const initial=orderId?setTimeout(()=>void refresh(),0):null;const timer=orderId?setInterval(()=>{if(document.visibilityState==='visible'&&!lock.current)void refresh();},5000):null;return()=>{active.current=false;if(initial)clearTimeout(initial);if(timer)clearInterval(timer);};},[orderId,refresh]);
 const request=order?.pendingModificationRequest||order?.latestModificationRequest||initialRequest;
 const paymentReady=!error&&saved!==request?.id&&modificationPaymentAvailable(request);

 const money=value=>value!=null&&value!==''&&Number.isFinite(Number(value))?new Intl.NumberFormat(nb?'nb-NO':'en-GB',{style:'currency',currency:'NOK'}).format(Number(value)):text('Unavailable','Ikke tilgjengelig');
 async function withdraw(){
  if(lock.current||error||saved===request?.id||!canWithdrawModification(request,order?.invoiceRevision,'VENDOR'))return;
  lock.current=true;
  try{
   const confirmation=await Swal.fire(withBaseOptions({title:text('Withdraw this change request?','Trekk tilbake endringsforespørselen?'),text:text('The current confirmed order remains in place.','Din gjeldende bekreftede ordre beholdes.'),icon:'question',showCancelButton:true,confirmButtonText:text('Withdraw request','Trekk tilbake'),cancelButtonText:text('Keep request','Behold forespørselen')}));
   if(!confirmation.isConfirmed||!active.current)return;
   setBusy(true);sequence.current++;
   const variables={requestId:request.id,reason:null,expectedInvoiceRevision:order.invoiceRevision,idempotencyKey:modificationRetryKey(attempts.current,{requestId:request.id,revision:order.invoiceRevision,action:'withdraw'})};
   const data=await graphqlRequest({query:WITHDRAW_MODIFICATION,variables});
   if(!data?.withdrawOrderModificationRequest?.success)throw new Error('Rejected');
   if(active.current){setSaved(request.id);setError('');await refresh();}
  }catch{if(active.current)setError('withdraw');}
  finally{lock.current=false;if(active.current)setBusy(false);}
 }
 if(!order&&!request&&!error)return null;
 return <section data-modification-settlement className="mt-3 rounded-xl border border-[#e8d9ca] bg-white p-4 text-[#201b17]">
  <h3 className="text-[16px]! font-semibold">{text('Order and payment status','Ordre- og betalingsstatus')}</h3>
  {order&&<dl className="mt-3 grid grid-cols-2 gap-3 text-[14px]!">{[['Held funds','Reservert beløp','authorizedAmount'],['Captured payment','Belastet beløp','capturedAmount'],['Refunded','Refundert','refundedAmount'],['Outstanding on current order','Utestående på gjeldende ordre','outstandingAmount']].map(([en,no,key])=><div key={key}><dt>{text(en,no)}</dt><dd className="font-semibold">{money(order[key])}</dd></div>)}</dl>}
  {error&&<p role="alert" className="mt-3 text-red-800">{error==='withdraw'?text('Withdrawal could not be confirmed. Refresh before retrying.','Tilbaketrekking kunne ikke bekreftes. Oppdater før du prøver igjen.'):text('Status could not be refreshed. Refresh before continuing.','Status kunne ikke oppdateres. Oppdater før du fortsetter.')} <button type="button" disabled={busy} onClick={refresh} className="underline">{text('Refresh','Oppdater')}</button></p>}
  {saved&&saved===request?.id?<p role="status" className="mt-3 text-green-800">{text('Change request withdrawn. The confirmed order remains unchanged.','Endringsforespørselen er trukket tilbake. Bekreftet ordre er uendret.')}</p>:request&&<>
   <p role="status" className="mt-3 font-semibold">{text('Change request','Endringsforespørsel')}: {modificationStatusLabel(request.status,text)}</p>
   {request.status!=='REJECTED'&&request.paymentAdjustmentState==='AWAITING_INITIAL_PAYMENT'&&<p role="status" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[14px]! text-amber-950">{text('Changes applied. Initial payment for the updated order is still required.','Endringene er gjennomf\u00f8rt. Den oppdaterte bestillingen m\u00e5 fortsatt betales.')}</p>}
   {request.status!=='REJECTED'&&request.paymentAdjustmentState&&request.paymentAdjustmentState!=='AWAITING_INITIAL_PAYMENT'&&<p className="mt-2 text-[14px]!">{text('Payment adjustment','Betalingsjustering')}: {paymentAdjustmentLabel(request.paymentAdjustmentState,text)}</p>}
   {['PENDING','PENDING_VENDOR_APPROVAL','PENDING_CUSTOMER_APPROVAL','AWAITING_PAYMENT'].includes(request.status)&&<p className="mt-2 text-[14px]!">{text('The existing order remains in effect until this change is applied.','Din gjeldende ordre gjelder til endringen er gjennomført.')}</p>}
   {request.status!=='REJECTED'&&request.paymentAdjustmentState!=='AWAITING_INITIAL_PAYMENT'&&request.outstandingGap!=null&&<p className="mt-2 text-[14px]!">{text('Outstanding for proposed change','Utestående for foreslått endring')}: <strong>{money(request.outstandingGap)}</strong></p>}
   {request.status!=='REJECTED'&&request.paymentExpiresAt&&<p className="mt-2 text-[14px]!">{text('Payment deadline','Betalingsfrist')}: {dateTime(request.paymentExpiresAt,text)}</p>}
   {paymentReady&&<p role="status" className="mt-3 text-amber-900">{text("Awaiting customer payment. Confirmed terms remain unchanged until payment is verified.","Venter p\u00e5 kundens betaling. Bekreftede vilk\u00e5r beholdes til betalingen er bekreftet.")}</p>}
   {request.status==='AWAITING_PAYMENT'&&!modificationPaymentAvailable(request)&&<p className="mt-2 text-amber-900">{text('Payment is unavailable or its deadline has passed. Refresh or contact support.','Betaling er utilgjengelig eller fristen er utløpt. Oppdater eller kontakt kundestøtte.')}</p>}
   {['PENDING','PENDING_VENDOR_APPROVAL','PENDING_CUSTOMER_APPROVAL','AWAITING_PAYMENT'].includes(request.status)&&request.canWithdraw===false&&request.withdrawalIneligibilityReason&&<p className="mt-2 text-[14px]!">{request.withdrawalIneligibilityReason.trim()==='Kun kunden som sendte forespørselen kan trekke den tilbake.'?text('Only the customer who submitted the request can withdraw it.','Kun kunden som sendte forespørselen kan trekke den tilbake.'):request.withdrawalIneligibilityReason}</p>}
   {request.appliedAt&&<p className="mt-2 text-[14px]!">{text('Changes applied','Endringer gjennomført')}: {dateTime(request.appliedAt,text)}</p>}
   {!error&&canWithdrawModification(request,order?.invoiceRevision,'VENDOR')&&<button type="button" disabled={busy} onClick={withdraw} className="mt-3 block rounded-lg border border-[#b7491b] px-4 py-2 font-semibold text-[#b7491b] disabled:opacity-50">{busy?text('Saving…','Lagrer…'):text('Withdraw change request','Trekk tilbake endringsforespørsel')}</button>}
  </>}
  {order?.modificationCutoff&&<p className="mt-3 text-[14px]!">{text('Modification deadline','Endringsfrist')}: {dateTime(order.modificationCutoff,text)}</p>}
  {order?.canModify===false&&order.modificationIneligibilityReason&&<p className="mt-2 text-[14px]!">{order.modificationIneligibilityReason.trim()==='Det foreligger allerede en ventende endringsforespørsel for denne bestillingen.'?text('There is already a pending change request for this order.','Det foreligger allerede en ventende endringsforespørsel for denne bestillingen.'):order.modificationIneligibilityReason}</p>}
 </section>;
}
