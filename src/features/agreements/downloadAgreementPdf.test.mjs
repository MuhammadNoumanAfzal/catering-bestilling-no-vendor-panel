import test from 'node:test';import assert from 'node:assert/strict';
import {downloadAgreementPdf} from './downloadAgreementPdf.js';
test('verified PDF opens in the supplied tab without sending storage credentials',async()=>{
 const old={fetch:globalThis.fetch,window:globalThis.window};let opened,options;
 try{
 globalThis.fetch=async(_url,opts)=>{options=opts;return new Response('%PDF-1.7\nfixture');};
 const tab={location:{replace(url){opened=url;}}};
 globalThis.window={setTimeout:callback=>callback()};
 await downloadAgreementPdf('https://storage.example.test/signed',tab);
 assert.match(opened,/^blob:/);assert.equal(options.credentials,'omit');assert.equal(options.headers,undefined);
 }finally{Object.assign(globalThis,old);}
});
test('HTTP errors and non-PDF responses never trigger a file download',async()=>{
 const old=globalThis.fetch;
 try{
 globalThis.fetch=async()=>new Response('denied',{status:403});await assert.rejects(()=>downloadAgreementPdf('https://storage.example.test','x.pdf'),/could not be downloaded/);
 globalThis.fetch=async()=>new Response('<html>login</html>');await assert.rejects(()=>downloadAgreementPdf('https://storage.example.test','x.pdf'),/did not return a PDF/);
 }finally{globalThis.fetch=old;}
});
