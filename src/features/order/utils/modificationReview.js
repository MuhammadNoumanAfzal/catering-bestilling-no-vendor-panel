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
  case 'AWAITING_PAYMENT': return text('Awaiting payment', 'Venter på betaling');
  case 'PENDING': case 'PENDING_VENDOR_APPROVAL': return text('Awaiting approval', 'Venter på godkjenning');
  case 'PENDING_CUSTOMER_APPROVAL': return text('Awaiting customer approval', 'Venter på godkjenning fra kunden');
  case 'APPROVED': return text('Approved', 'Godkjent');
  case 'REJECTED': return text('Declined', 'Avslått');
  case 'CANCELLED': case 'CANCELED': case 'WITHDRAWN': return text('Withdrawn', 'Trukket tilbake');
  case 'EXPIRED': return text('Expired', 'Utløpt');
  default: return text('Status unavailable', 'Status er ikke tilgjengelig');
 }
}

export function paymentAdjustmentLabel(status, text) {
 switch (String(status || '').trim().toUpperCase().replace(/[\s-]+/g, '_')) {
  case 'SETTLED': return text('Settled', 'Oppgjort');
  case 'NOT_REQUIRED': return text('Not required', 'Ikke nødvendig');
  case 'AWAITING_PAYMENT': case 'AWAITING_REAUTHORIZATION': return text('Awaiting payment', 'Venter på betaling');
  case 'PENDING': return text('Pending', 'Venter');
  case 'FAILED': return text('Failed', 'Mislyktes');
  default: return text('Status unavailable', 'Status er ikke tilgjengelig');
 }
}

export function validateModificationDecision(input) {
 if(!input?.requestId || !Number.isSafeInteger(input.expectedInvoiceRevision) || input.expectedInvoiceRevision<0 || !input.idempotencyKey)throw new Error('Refresh the order before reviewing this request.');
}
export function modificationDecisionAllowed(request,revision,action) {
 return isPendingModification(request) && Number.isSafeInteger(revision) && revision>=0 && (action==='approve' ? request.canApprove===true && modificationReviewAmounts(request).valid : request.canReject===true);
}
