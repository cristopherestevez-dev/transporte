const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isStandaloneTransactionError } = require('../src/shared/mongoTransactions');

test('standalone fallback recognizes driver wrappers without hiding other transaction failures', () => {
  const original = Object.assign(new Error('Transaction numbers are only allowed on a replica set member or mongos'), { code: 20 });
  assert.equal(isStandaloneTransactionError(original), true);
  assert.equal(isStandaloneTransactionError(Object.assign(new Error('This MongoDB deployment does not support retryable writes'), { code: 20, originalError: original })), true);
  assert.equal(isStandaloneTransactionError(new Error('wrapped', { cause: original })), true);
  for (const error of [null, new Error('network timeout'), { code: 20, message: 'Unauthorized' }, { code: 13, message: original.message }, { message: original.message }]) assert.equal(isStandaloneTransactionError(error), false);
});
