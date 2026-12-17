import test from 'node:test';
import assert from 'node:assert/strict';
import { canGroupPayment, groupedPayment, pendingPayment, paymentKey } from '../src/lib/company-payment-group.mjs';
const payment = { _id: 'one', updatedAt: '2026-12-17T10:00:00Z', endpoint: 'pagos/nacionales', razon_social: 'Transportes Sur', cuit: '30-12345678-9', moneda: 'ARS', monto: 1000.25, monto_pagado: 400, estado: 'pago_parcial' };

test('one order pays only outstanding amounts across invoices and unbilled trip receipts', () => {
  const receipt = { ...payment, _id: 'two', monto: 500.10, monto_pagado: 0, tipo_comprobante: 'recibo', sinFactura: true };
  assert.equal(canGroupPayment(receipt, [payment]), true);
  const summary = groupedPayment([payment, receipt]);
  assert.equal(summary.monto, 1500.35);
  assert.equal(summary.monto_pagado, 400);
  assert.equal(pendingPayment(summary), 1100.35);
  assert.equal(paymentKey(payment), 'pagos/nacionales/one');
});

test('selection excludes settled, unregistered and incompatible payments', () => {
  for (const edits of [{ estado: 'pagado' }, { monto_pagado: 1000.25 }, { isTrip: true }, { updatedAt: null }, { tipo_comprobante: 'nota_credito' }, { endpoint: 'pagos/internacionales' }, { endpoint: 'cobranzas/nacionales' }, { moneda: 'USD' }, { cuit: '30999999999' }, { razon_social: 'Otro fletero' }]) {
    assert.equal(canGroupPayment({ ...payment, ...edits }, [payment]), false, JSON.stringify(edits));
  }
  assert.equal(canGroupPayment({ ...payment, razon_social: ' TRANSPORTES  SUR ', cuit: '30123456789' }, [payment]), true);
  assert.equal(canGroupPayment(payment, Array(50).fill(payment)), false);
});

test('two or more unregistered trips can be selected together without creating payment records', () => {
  const trip = { _id: 'trip1', isTrip: true, scope: 'nacionales', endpoint: 'viajes/nacionales' };
  assert.equal(canGroupPayment(trip), true);
  assert.equal(canGroupPayment({ ...trip, _id: 'trip2' }, [trip]), true);
  assert.equal(canGroupPayment({ ...trip, scope: 'internacionales' }, [trip]), false);
  assert.equal(canGroupPayment(payment, [trip]), false);
  assert.equal(canGroupPayment(trip, [payment]), false);
});
