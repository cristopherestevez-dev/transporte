import test from 'node:test';
import assert from 'node:assert/strict';
import { amounts, summarize, balanceRows } from '../src/lib/balance.mjs';

test('partial and overdue payments retain only the unpaid remainder', () => {
  assert.deepEqual(amounts({ monto: 100.25, monto_pagado: 40, estado: 'vencido' }), { total: 10025, paid: 4000, pending: 6025 });
  assert.equal(amounts({ monto: 100.25, estado: 'cobrado' }).pending, 0);
});

test('credit notes reduce billing and retain cent precision', () => {
  const result = summarize([
    { direction: 'emitida', monto: 100.25, monto_pagado: 40 },
    { direction: 'emitida', monto: 10.10, tipo_comprobante: 'nota_credito' },
    { direction: 'recibida', monto: 60, estado: 'pagado' },
  ]);
  assert.equal(result.balance, 3015);
  assert.equal(result.cash, -2000);
  assert.equal(result.receivable, 5015);
  assert.equal(result.payable, 0);
  assert.equal(result.pending, 5015);
});

test('carrier payments without invoices affect cash and outstanding debt without inflating billing', () => {
  const receipt = { direction: 'recibida', tipo_comprobante: 'recibo', sinFactura: true, monto: 1000, monto_pagado: 400, estado: 'pago_parcial' };
  const rows = balanceRows([receipt, { tipo_comprobante: 'recibo', direction: 'recibida', monto: 1000, estado: 'pagado' }]);
  assert.equal(rows.length, 1);
  const partial = summarize(rows);
  assert.equal(partial.received, 0);
  assert.equal(partial.paid, 40000);
  assert.equal(partial.payable, 60000);
  assert.equal(partial.cash, -40000);
  const full = summarize([{ ...receipt, monto_pagado: 1000, estado: 'pagado' }]);
  assert.equal(full.paid, 100000);
  assert.equal(full.payable, 0);
  assert.equal(full.received, 0);
});

test('excess payments preserve actual cash and the credit balance', () => {
  const result = summarize([{ direction: 'recibida', monto: 1000, monto_pagado: 1005, estado: 'pagado' }]);
  assert.equal(result.paid, 100500);
  assert.equal(result.payable, -500);
  assert.equal(result.cash, -100500);
});

test('cancelled differences clear debt without changing the cash actually paid', () => {
  const result = summarize([{ direction: 'recibida', monto: 1000, monto_pagado: 990, ajuste_saldo: 10, estado: 'pagado' }]);
  assert.equal(result.paid, 99000);
  assert.equal(result.payable, 0);
  assert.equal(result.cash, -99000);
});
