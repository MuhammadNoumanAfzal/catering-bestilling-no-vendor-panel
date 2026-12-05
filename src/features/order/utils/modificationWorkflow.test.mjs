import test from 'node:test';
import assert from 'node:assert/strict';
import {canWithdrawModification,modificationPaymentAvailable,sameEntityId} from './modificationWorkflow.js';
test('only the requester may withdraw pending or awaiting-payment changes',()=>{
 const request={requestedBy:'Customer',canWithdraw:true,status:'PENDING_VENDOR_APPROVAL'};
 assert.equal(canWithdrawModification(request,1),true);
 assert.equal(canWithdrawModification(request,1,'VENDOR'),false);
 for(const status of ['APPROVED','REJECTED','CANCELED','EXPIRED'])assert.equal(canWithdrawModification({...request,status},1),false);
 assert.equal(canWithdrawModification({...request,status:'AWAITING_PAYMENT'},1),true);
 assert.equal(canWithdrawModification({...request,appliedAt:'2026-01-01'},1),false);
 assert.equal(canWithdrawModification(request,null),false);
});
test('payment action requires approval, positive ledger gap and a live deadline',()=>{
 const r={status:'AWAITING_PAYMENT',paymentAdjustmentState:'AWAITING_REAUTHORIZATION',requiresCustomerReauthorization:true,outstandingGap:'2400',paymentExpiresAt:'2026-12-02T00:00:00Z'};
 const now=Date.parse('2026-12-01T00:00:00Z');assert.equal(modificationPaymentAvailable(r,now),true);
 for(const patch of [{status:'PENDING_VENDOR_APPROVAL'},{outstandingGap:0},{paymentExpiresAt:'bad'},{requiresCustomerReauthorization:false},{paymentAdjustmentState:'SETTLED'}])assert.equal(modificationPaymentAvailable({...r,...patch},now),false);
 assert.equal(modificationPaymentAvailable(r,Date.parse(r.paymentExpiresAt)),false);
});
test('Relay comparison is restricted to the declared entity type',()=>{
 assert.equal(sameEntityId('52',btoa('ClientOrderType:52'),'ClientOrderType'),true);
 assert.equal(sameEntityId('52',btoa('Other:52'),'ClientOrderType'),false);
 assert.equal(sameEntityId('',null,'ClientOrderType'),false);
});

test('vendor withdrawal is limited to its own outgoing active request',()=>{const r={requestedBy:'Vendor',canWithdraw:true,status:'PENDING_CUSTOMER_APPROVAL'};assert.equal(canWithdrawModification(r,2,'VENDOR'),true);assert.equal(canWithdrawModification(r,2,'CUSTOMER'),false);assert.equal(canWithdrawModification({...r,status:'APPROVED'},2,'VENDOR'),false);});

test('server withdrawal permission is mandatory',()=>assert.equal(canWithdrawModification({requestedBy:'Customer',status:'PENDING_VENDOR_APPROVAL',canWithdraw:false},1),false));
