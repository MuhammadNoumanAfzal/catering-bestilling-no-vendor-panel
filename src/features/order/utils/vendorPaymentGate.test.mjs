import test from 'node:test';
import assert from 'node:assert/strict';
import {requireVendorPaymentEligibility} from './vendorPaymentGate.js';
test('acceptance requires advertised capability and a fresh positive server decision',async()=>{
 let checks=0;await requireVendorPaymentEligibility(async(query,vars)=>{checks++;if(!vars)return {paymentCapabilities:{supportsVendorOrderPaymentGate:true}};assert.equal(vars.id,'58');return {vendorOrder:{canVendorAccept:true}};},'58');assert.equal(checks,2);
 for(const values of [{paymentCapabilities:{}},{paymentCapabilities:{supportsVendorOrderPaymentGate:true},vendorOrder:{canVendorAccept:false,vendorAcceptIneligibilityReason:'Awaiting payment'}},{paymentCapabilities:{supportsVendorOrderPaymentGate:true}}])await assert.rejects(requireVendorPaymentEligibility(async(query,vars)=>vars?{vendorOrder:values.vendorOrder}:{paymentCapabilities:values.paymentCapabilities},'58'));
});
