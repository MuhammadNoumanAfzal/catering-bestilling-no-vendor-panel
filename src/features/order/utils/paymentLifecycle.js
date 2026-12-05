const cache=new WeakMap();
export const PAYMENT_CAPABILITIES=`query PaymentCapabilities{place:__type(name:"PlaceClientOrderInput"){inputFields{name}} preferences:__type(name:"CheckoutPaymentPreferencesInput"){inputFields{name}} options:__type(name:"CheckoutPaymentOptionsType"){fields{name}} lifecycle:__type(name:"OrderPaymentLifecycleType"){fields{name}} order:__type(name:"ClientOrderType"){fields{name}} __schema{queryType{fields{name}} mutationType{fields{name}}}}`;
export const CHECKOUT_PAYMENT_OPTIONS=`query CheckoutPaymentOptions($input:CheckoutPreviewInput!){checkoutPaymentOptions(input:$input){policyVersion supportedMethods canKeepCard unavailableReason authorizationScheduledAt authorizationRequiredNow invoiceApprovalValidityMessage}}`;
export const ORDER_PAYMENT_LIFECYCLE=`query OrderPaymentLifecycle($id:ID!){clientOrder(id:$id){id paymentLifecycle{revision method state authorizationScheduledAt authorizationExpiresAt paymentDueAt reminderScheduledAt cancellationDeadline captureScheduledAt complaintDeadline capturePaused invoiceProvider invoiceApprovalState invoiceApprovalExpiresAt invoiceApprovalValidityMessage actionRequired actionUrl canReportComplaint canDeleteSavedCard  commissionPercent vendorAmount platformAmount refundState}}}`;
export const REPORT_PAYMENT_COMPLAINT=`mutation ReportPaymentComplaint($orderId:ID!,$message:String!,$expectedRevision:String!,$idempotencyKey:String!){reportOrderPaymentComplaint(orderId:$orderId,message:$message,expectedRevision:$expectedRevision,idempotencyKey:$idempotencyKey){success message}}`;
export const DELETE_SAVED_CARD=`mutation DeleteSavedCard($orderId:ID!,$expectedRevision:String!,$idempotencyKey:String!){deleteOrderSavedCard(orderId:$orderId,expectedRevision:$expectedRevision,idempotencyKey:$idempotencyKey){success message}}`;
export const VERSIONED_PAYMENT_CAPABILITIES = `query VersionedPaymentCapabilities { paymentCapabilities { apiVersion policyVersion dinteroEnvironment supportsPaymentPreferences supportsPaymentLifecycle supportsOrderModificationV2 supportsDifferencePaymentSession supportsWithdrawModification supportsComplaintFlow supportsAdminComplaintResolution supportsSavedCardDeletion } }`;
const contains=(rows,required)=>required.every(name=>rows?.some(row=>row.name===name));
export async function paymentCapabilities(send){
 if(!cache.has(send))cache.set(send,send({query:VERSIONED_PAYMENT_CAPABILITIES}).then(data=>{
 const c=data?.paymentCapabilities;
 if(!c?.apiVersion || !c?.policyVersion) throw new Error('Invalid payment capabilities');
 return {options:c.supportsPaymentPreferences===true,lifecycle:c.supportsPaymentLifecycle===true,complaint:c.supportsComplaintFlow===true,deleteCard:false,environment:c.dinteroEnvironment};
 }).catch(()=>send({query:PAYMENT_CAPABILITIES}).then(data=>({
  options:contains(data?.place?.inputFields,['paymentPreferences'])&&contains(data?.preferences?.inputFields,['method','keepCard','policyVersion'])&&contains(data?.__schema?.queryType?.fields,['checkoutPaymentOptions'])&&contains(data?.options?.fields,['policyVersion','supportedMethods','canKeepCard','unavailableReason','authorizationScheduledAt','authorizationRequiredNow','invoiceApprovalValidityMessage']),
  lifecycle:contains(data?.order?.fields,['paymentLifecycle'])&&contains(data?.lifecycle?.fields,['revision','method','state','authorizationScheduledAt','authorizationExpiresAt','paymentDueAt','reminderScheduledAt','cancellationDeadline','captureScheduledAt','complaintDeadline','capturePaused','invoiceProvider','invoiceApprovalState','invoiceApprovalExpiresAt','invoiceApprovalValidityMessage','actionRequired','actionUrl','canReportComplaint','canDeleteSavedCard','card','commissionPercent','vendorAmount','platformAmount','refundState']),
  complaint:contains(data?.__schema?.mutationType?.fields,['reportOrderPaymentComplaint']),
  deleteCard:false
 }))).catch(()=>{cache.delete(send);return {options:false,lifecycle:false,complaint:false,deleteCard:false};}));
 return cache.get(send);
}
export function validatePaymentPreferences(form,options,customerType){
 const method=form.paymentChoice||'AUTO';
 if(!['CARD','VIPPS','INVOICE'].includes(method)||!options?.supportedMethods?.includes(method)||!options.policyVersion)throw new Error('Choose an available payment method before continuing.');
 if(method==='INVOICE'&&(customerType!=='corporate'||!String(form.companyName||'').trim()||!/^\d{9}$/.test(String(form.organizationNumber||'').replace(/\s/g,''))))throw new Error('Company name and a nine-digit Norwegian organisation number are required for invoice.');
 const keepCard=form.keepCard===true;
 if(keepCard&&(method!=='CARD'||options.canKeepCard!==true))throw new Error('Saving a card is not available for this payment.');
 return {method,keepCard,policyVersion:options.policyVersion};
}
export async function preparePaymentPreferences(send,preview,form,customerType){
 const capabilities=await paymentCapabilities(send);
 if(!capabilities.options){if(form.keepCard===true||!['AUTO',undefined,''].includes(form.paymentChoice))throw new Error('This payment preference is unavailable. Refresh checkout.');return null;}
 const data=await send({query:CHECKOUT_PAYMENT_OPTIONS,variables:{input:preview}});const options=data?.checkoutPaymentOptions;
 const preferences=validatePaymentPreferences(form,options,customerType);
 if(form.paymentPolicyVersions?.[preview.vendorId]!==options.policyVersion)throw new Error('Payment terms changed. Refresh checkout and review them before continuing.');
 return preferences;
}
export function safeCardMetadata(card){return card&&typeof card.brand==='string'&&/^[a-zA-Z0-9 -]{1,32}$/.test(card.brand)&&/^\d{4}$/.test(String(card.last4))?{brand:card.brand,last4:String(card.last4),retainedByCustomer:card.retainedByCustomer===true}:null;}
