import test from 'node:test';
import assert from 'node:assert/strict';
import { inTripList, receivedTripValue } from '../src/lib/carrier-trips.mjs';

test('provider trips executed by carriers appear in both lists, including trips without an invoice', () => {
  const trip = { tipoAsignacion: 'fletero', direccion_facturacion: 'emitida' };
  assert.equal(inTripList(trip, 'emitida'), true);
  assert.equal(inTripList(trip, 'recibida'), true);
  assert.equal(inTripList({ ...trip, tipoAsignacion: 'chofer' }, 'recibida'), false);
  assert.equal(inTripList({ direccion_facturacion: 'recibida' }, 'recibida'), true);
});

test('carrier amounts and invoices never inherit the provider amount or invoice', () => {
  const trip = { tipoAsignacion: 'fletero', tarifaTotalAr: 1000000, tipo_comprobante: 'factura_a', numero_comprobante: 'PROV-1' };
  assert.equal(receivedTripValue(trip, 'tarifaTotalAr'), undefined);
  assert.equal(receivedTripValue(trip, 'tipo_comprobante'), undefined);
  const updated = { ...trip, montoFleteroAr: 700000, montoFleteroUsd: 0, numero_comprobante_fletero: 'FLET-1', tipo_comprobante_fletero: 'factura_c' };
  assert.equal(receivedTripValue(updated, 'tarifaTotalAr'), 700000);
  assert.equal(receivedTripValue(updated, 'tarifaTotalUsd'), 0);
  assert.equal(receivedTripValue(updated, 'numero_comprobante'), 'FLET-1');
  assert.equal(updated.tarifaTotalAr, 1000000);
  assert.equal(updated.numero_comprobante, 'PROV-1');
});

test('historical received-only trips preserve their saved costs until an explicit carrier amount is set', () => {
  const trip = { direccion_facturacion: 'recibida', tarifaTotalAr: 200, tipo_comprobante: 'factura_a' };
  assert.equal(receivedTripValue(trip, 'tarifaTotalAr'), 200);
  assert.equal(receivedTripValue({ ...trip, montoFleteroAr: 0 }, 'tarifaTotalAr'), 0);
  assert.equal(receivedTripValue({ ...trip, tipo_comprobante_fletero: '' }, 'tipo_comprobante'), '');
});
