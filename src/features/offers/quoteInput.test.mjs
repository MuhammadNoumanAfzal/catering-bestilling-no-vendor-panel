import test from 'node:test';
import assert from 'node:assert/strict';
import { quoteInputError, validQuote } from './offerModel.js';

test('accepts numeric prices below the menu price and rejects invalid input', () => {
  for (const value of ['', '0', '399', '399,99', '399.99', '20.']) assert.equal(quoteInputError(value, '400.00'), '');
  for (const value of ['400', '400.01', '500']) assert.equal(quoteInputError(value, '400.00'), 'limit');
  for (const value of ['abc', '-1', '1e2', '1.234', '1,2.3']) assert.equal(quoteInputError(value, '400.00'), 'format');
  assert.equal(validQuote('0', '400'), false);
  assert.equal(validQuote('399.99', '400'), true);
});
