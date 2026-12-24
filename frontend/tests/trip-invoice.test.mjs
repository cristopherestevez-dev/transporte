import test from 'node:test';
import assert from 'node:assert/strict';
import { matchTripInvoice } from '../src/lib/trip-invoice.mjs';

test('trip tracking finds an explicitly linked invoice even without a number or CUIT on the trip', () => {
  const invoice = { _id: 'invoice', viajeId: 'trip', numero_comprobante: '00000274', monto: 1936000, estado: 'pendiente' };
  assert.equal(matchTripInvoice([invoice], { tripId: 'trip' }).invoice, invoice);
  assert.equal(matchTripInvoice([invoice], { tripId: 'other' }).status, 'missing');
});

test('explicit links take priority and legacy matches do not reuse another trip’s invoice', () => {
  const legacy = { cuit: '30-65793376-3', numero_comprobante: '280', tipo_comprobante: 'factura_a' };
  const query = { tripId: 'trip', taxId: '30657933763', number: '280', invoiceType: 'factura_a' };
  const linked = { ...legacy, viajeId: 'trip' };
  assert.equal(matchTripInvoice([legacy, linked], query).invoice, linked);
  assert.equal(matchTripInvoice([legacy], query).invoice, legacy);
  assert.equal(matchTripInvoice([{ ...legacy, viajeId: 'another' }], query).status, 'missing');
  assert.equal(matchTripInvoice([linked, { ...linked }], query).status, 'ambiguous');
});

test('each selected trip finds the shared invoice without reusing it for unrelated trips', () => {
  const invoice = { viajeId: 'first', viajeIds: ['first', 'second'], cuit: '123', numero_comprobante: '1', tipo_comprobante: 'factura_a' };
  for (const tripId of ['first', 'second']) assert.equal(matchTripInvoice([invoice], { tripId }).invoice, invoice);
  assert.equal(matchTripInvoice([invoice], { tripId: 'other', taxId: '123', number: '1', invoiceType: 'factura_a' }).status, 'missing');
});
