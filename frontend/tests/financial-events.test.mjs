import test from 'node:test';
import assert from 'node:assert/strict';
import { subscribeFinancialChanges } from '../src/lib/financial-events.mjs';

test('open views refresh after payments, other-tab payments and returning to the app', () => {
  const windowTarget = new EventTarget(), documentTarget = new EventTarget();
  documentTarget.visibilityState = 'hidden';
  let updates = 0;
  const stop = subscribeFinancialChanges(windowTarget, documentTarget, () => updates++);
  windowTarget.dispatchEvent(new Event('financial-data-changed'));
  windowTarget.dispatchEvent(new Event('focus'));
  windowTarget.dispatchEvent(Object.assign(new Event('storage'), { key: 'unrelated' }));
  assert.equal(updates, 2);
  windowTarget.dispatchEvent(Object.assign(new Event('storage'), { key: 'atlasops:financial-change' }));
  documentTarget.dispatchEvent(new Event('visibilitychange'));
  assert.equal(updates, 3);
  documentTarget.visibilityState = 'visible';
  documentTarget.dispatchEvent(new Event('visibilitychange'));
  assert.equal(updates, 4);
  stop();
  for (const event of ['financial-data-changed', 'focus', 'storage']) windowTarget.dispatchEvent(Object.assign(new Event(event), { key: 'atlasops:financial-change' }));
  documentTarget.dispatchEvent(new Event('visibilitychange'));
  assert.equal(updates, 4);
});
