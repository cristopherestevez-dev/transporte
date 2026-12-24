import test from 'node:test';
import assert from 'node:assert/strict';
import { companyActivity, tripPerformer } from '../src/lib/company-activity.mjs';

const trip = { _id: 'trip', scope: 'nacionales', fecha_salida: '2026-12-14', origen: 'Mendoza', destino: 'Buenos Aires', tipoRealizador: 'chofer', realizadoPor: 'José Moyano', numeroOperativo: 50565 };
const invoice = { _id: 'invoice', endpoint: 'cobranzas/nacionales', tipo_comprobante: 'factura_a', numero_comprobante: '280', monto: 1000, fecha: '2026-12-14' };

test('unbilled trips appear even without invoices and have no invented financial balance', () => {
  const [row] = companyActivity([], [trip]);
  assert.equal(row.isTrip, true);
  assert.equal(row.tipo_comprobante, undefined);
  assert.equal(row.detalle, 'Mendoza → Buenos Aires');
  assert.equal(row.monto, undefined);
  assert.equal(tripPerformer(row), 'Chofer: José Moyano');
  assert.equal(tripPerformer({ tipoRealizador: 'fletero', realizadoPor: 'Transportes Sur' }), 'Fletero: Transportes Sur');
  assert.equal(tripPerformer({}), 'Sin asignar');
});

test('multiple trips associated with the same invoice have separate rows', () => {
  const billed = { ...trip, tipo_comprobante: 'factura_a', numero_comprobante: '280' };
  const rows = companyActivity([invoice], [billed, { ...billed, _id: 'second' }]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].trips.length, 1);
  assert.equal(rows[1].trips.length, 1);
  assert.equal(rows[1].numero_comprobante, invoice.numero_comprobante);
  assert.equal(rows[0].monto, 1000);
  assert.equal(invoice.trips, undefined);
});

test('invoice association respects scope, type and direction and carriers link to payments', () => {
  const billed = { ...trip, tipo_comprobante: 'factura_a', numero_comprobante: '280' };
  assert.equal(companyActivity([invoice], [{ ...billed, scope: 'internacionales' }]).length, 2);
  assert.equal(companyActivity([invoice], [{ ...billed, tipo_comprobante: 'factura_b' }]).length, 2);
  assert.equal(companyActivity([invoice], [{ ...billed, direccion_facturacion: 'recibida' }]).length, 2);
  const rows = companyActivity([{ ...invoice, endpoint: 'pagos/nacionales' }], [billed], 'fletero');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].trips[0]._id, 'trip');
});

test('an explicit trip association works without matching invoice numbers and survives invoice edits', () => {
  const linked = { ...invoice, viajeId: trip._id, numero_comprobante: '999' };
  const rows = companyActivity([linked], [trip]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].trips[0]._id, trip._id);
  assert.equal(rows[0].numero_comprobante, '999');
  assert.equal(companyActivity([{ ...linked, numero_comprobante: '1000' }], [trip]).length, 1);
  assert.equal(companyActivity([{ ...linked, endpoint: 'cobranzas/internacionales' }], [trip]).length, 2);
  assert.equal(companyActivity([{ ...invoice, viajeId: 'another' }], [{ ...trip, tipo_comprobante: invoice.tipo_comprobante, numero_comprobante: invoice.numero_comprobante }]).length, 2);
});

test('billing replaces the route description with the invoice detail and deleting the invoice restores the route', () => {
  const unbilled = companyActivity([], [trip]);
  assert.equal(unbilled[0].detalle, 'Mendoza → Buenos Aires');
  const linked = { ...invoice, viajeId: trip._id, detalle: 'Servicio de transporte según remito 30734' };
  const billed = companyActivity([linked], [trip]);
  assert.equal(billed.length, 1);
  assert.equal(billed[0].detalle, linked.detalle);
  const edited = companyActivity([{ ...linked, detalle: 'Detalle corregido' }], [trip]);
  assert.equal(edited[0].detalle, 'Detalle corregido');
  assert.equal(companyActivity([], [trip])[0].detalle, 'Mendoza → Buenos Aires');
});

test('explicit multiple trip links display the same invoice on a separate row for each trip', () => {
  const rows = companyActivity([{ ...invoice, viajeId: 'trip', viajeIds: ['trip', 'second'] }], [trip, { ...trip, _id: 'second' }]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(row => row.trips[0]._id), ['trip', 'second']);
  assert.ok(rows.every(row => row.trips.length === 1 && row._id === invoice._id && row.numero_comprobante === invoice.numero_comprobante));
});

test('unbilled trip detail includes the route, cargo and original description', () => {
  const [row] = companyActivity([], [{ ...trip, carga: 'ABCD1234567', detalle: 'Retirar en deposito 4' }], 'fletero');
  assert.ok(row.detalle.includes('Mendoza'));
  assert.ok(row.detalle.includes('Buenos Aires'));
  assert.ok(row.detalle.includes('ABCD1234567'));
  assert.ok(row.detalle.includes('Retirar en deposito 4'));
});
