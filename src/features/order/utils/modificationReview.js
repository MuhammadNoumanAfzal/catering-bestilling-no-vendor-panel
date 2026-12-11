export function modificationReviewAmounts(request) {
 const money=value=>value==null || value==='' || !Number.isFinite(Number(value)) ? null : Number(value);
 const oldTotal=money(request?.oldTotal),newTotal=money(request?.newTotal),delta=money(request?.priceDelta);
 const valid=oldTotal!==null && oldTotal>=0 && newTotal!==null && newTotal>=0 && delta!==null && Math.abs(newTotal-oldTotal-delta)<=0.02;
 return {oldTotal,newTotal:valid?newTotal:null,delta:valid?delta:null,valid};
}
export function latestModification(requests) {
 return [...(requests||[])].sort((a,b)=>(Date.parse(b.createdOn)||0)-(Date.parse(a.createdOn)||0)||String(b.id).localeCompare(String(a.id)))[0]||null;
}
export function isPendingModification(request) {
 return ['PENDING','PENDING_VENDOR_APPROVAL'].includes(String(request?.status||'').toUpperCase());
}

export function modificationStatusLabel(status, text) {
 switch (String(status || '').toUpperCase()) {
  case 'AWAITING_PAYMENT': return text('Awaiting payment confirmation', 'Venter på betalingsbekreftelse');
  case 'PENDING': case 'PENDING_VENDOR_APPROVAL': return text('Awaiting your review', 'Venter på din vurdering');
  case 'PENDING_CUSTOMER_APPROVAL': return text('Awaiting customer response', 'Venter på svar fra kunden');
  case 'APPROVED': return text('Approved', 'Godkjent');
  case 'REJECTED': return text('Declined', 'Avslått');
  case 'CANCELLED': case 'CANCELED': case 'WITHDRAWN': return text('Withdrawn', 'Trukket tilbake');
  case 'EXPIRED': return text('Expired', 'Utløpt');
  default: return text('Status unavailable', 'Status er ikke tilgjengelig');
 }
}

export function validateModificationDecision(input) {
 if(!input?.requestId || !Number.isSafeInteger(input.expectedInvoiceRevision) || input.expectedInvoiceRevision<0 || !input.idempotencyKey)throw new Error('Refresh the order before reviewing this request.');
}
export function modificationDecisionAllowed(request,revision,action) {
 return isPendingModification(request) && Number.isSafeInteger(revision) && revision>=0 && (action==='approve' ? request.canApprove===true && modificationReviewAmounts(request).valid : request.canReject===true);
}
