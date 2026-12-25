import test from 'node:test';
import assert from 'node:assert/strict';
import {modificationReviewAmounts,latestModification,isPendingModification,modificationStatusLabel,paymentAdjustmentLabel} from './modificationReview.js';
test('change request and payment adjustment states are readable in Norwegian',()=>{
 const nb=(_en,no)=>no;
 assert.equal(modificationStatusLabel('PENDING_CUSTOMER_APPROVAL',nb),'Venter på godkjenning fra kunden');
 assert.equal(modificationStatusLabel('APPROVED',nb),'Godkjent');
 assert.equal(paymentAdjustmentLabel('NOT REQUIRED',nb),'Ikke nødvendig');
 assert.equal(paymentAdjustmentLabel('SETTLED',nb),'Oppgjort');
});
test('server-confirmed gross increases, decreases and unchanged totals are reviewed accurately',()=>{
 for(const [next,delta] of [[6000,2000],[60000,56000],[3000,-1000],[4000,0]])assert.deepEqual(modificationReviewAmounts({oldTotal:'4000',newTotal:String(next),priceDelta:String(delta)}),{oldTotal:4000,newTotal:next,delta,valid:true});
});
test('missing, negative, nonfinite and inconsistent pricing cannot enable approval',()=>{
 for(const values of [{},{oldTotal:'4000',newTotal:'6000',priceDelta:'0'},{oldTotal:'4000',newTotal:'-1',priceDelta:'-4001'},{oldTotal:'NaN',newTotal:'6000',priceDelta:'2000'},{oldTotal:'4000',newTotal:'6000'}])assert.equal(modificationReviewAmounts(values).valid,false);
});
test('latest request follows server timestamps rather than collection order',()=>{
 const rows=[{id:'1',createdOn:'2026-11-28T10:00:00Z'},{id:'2',createdOn:'2026-11-29T10:00:00Z'}];
 assert.equal(latestModification(rows).id,'2');assert.equal(rows[0].id,'1');assert.equal(latestModification([]),null);
});
test('only pending server request states expose decision actions',()=>{
 for(const status of ['PENDING','PENDING_VENDOR_APPROVAL'])assert.equal(isPendingModification({status}),true);
 for(const status of ['APPROVED','REJECTED','APPLIED','AWAITING_PAYMENT','CANCELLED'])assert.equal(isPendingModification({status}),false);
});

import {validateModificationDecision,modificationDecisionAllowed} from './modificationReview.js';
test('server permission and fresh invoice revision are required for vendor decisions',()=>{
 const r={status:'PENDING',canApprove:true,canReject:true,oldTotal:'4000',newTotal:'6000',priceDelta:'2000'};
 assert.equal(modificationDecisionAllowed(r,2,'approve'),true);assert.equal(modificationDecisionAllowed({...r,canApprove:false},2,'approve'),false);assert.equal(modificationDecisionAllowed(r,null,'approve'),false);assert.equal(modificationDecisionAllowed({...r,canReject:false},2,'reject'),false);
 assert.throws(()=>validateModificationDecision({requestId:'r',idempotencyKey:'key'}));assert.doesNotThrow(()=>validateModificationDecision({requestId:'r',expectedInvoiceRevision:0,idempotencyKey:'key'}));
});
