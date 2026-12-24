import test from 'node:test';
import assert from 'node:assert/strict';
import {safeDinteroUrl} from './payoutDestination.js';
test('onboarding links require HTTPS and cannot contain credentials',()=>{
 assert.equal(safeDinteroUrl('https://example.com/form?token=abc'),'https://example.com/form?token=abc');
 for(const value of ['', 'javascript:alert(1)', 'http://example.com', 'https://user:pass@example.com/', '//example.com/'])assert.equal(safeDinteroUrl(value),'');
});
