const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { createInvoiceAndTrip } = require('../src/modules/facturacion/facturacion.nuevo-viaje');
const { NewTripFromInvoiceSchema } = require('../src/modules/facturacion/facturacion.dto');
const { CobranzaNacionalModel } = require('../src/modules/facturacion/facturacion.model');
const { ViajeNacionalModel } = require('../src/modules/viajes/viajes.model');
const { ProveedorModel } = require('../src/modules/proveedores/proveedores.model');
const { tenantContext } = require('../src/shared/tenant');
const input = { entidadId: '222222222222222222222222', tipoEntidad: 'proveedor', origen: 'Mendoza', destino: 'Buenos Aires', fecha_salida: '2026-12-14' };
const data = { cuit: '30-65793376-3', tipo_comprobante: 'factura_a', numero_comprobante: '280', fecha: '2026-12-14', monto: 1000, moneda: 'ARS', detalle: 'Transporte según remito', razon_social: 'Empresa' };

test('invoice and trip are created in the same transaction with a persistent association', async t => {
  const session = {};
  t.mock.method(ProveedorModel, 'findById', async () => ({ cuil_cuit: '30657933763', nombre: 'Empresa' }));
  t.mock.method(mongoose.connection, 'transaction', async callback => callback(session));
  let trip;
  t.mock.method(ViajeNacionalModel, 'create', async (items, options) => {
    assert.equal(options.session, session);
    trip = items[0];
    assert.equal(trip.origen, input.origen);
    assert.equal(trip.proveedorId, input.entidadId);
    assert.equal(trip.estado, 'pendiente');
    return items;
  });
  t.mock.method(CobranzaNacionalModel, 'create', async (items, options) => {
    assert.equal(options.session, session);
    assert.equal(items[0].viajeId, String(trip._id));
    assert.equal(items[0].monto_restante, 1000);
    return items;
  });
  const result = await tenantContext.run({ empresaId: 'operator' }, () => createInvoiceAndTrip(data, input, 'cobranzas-nacionales'));
  assert.equal(result.detalle, data.detalle);
  const repeat = await tenantContext.run({ empresaId: 'operator' }, () => createInvoiceAndTrip(data, input, 'cobranzas-nacionales'));
  assert.equal(String(repeat._id), String(result._id));
  assert.equal(repeat.viajeId, result.viajeId);
});

test('new trip creation rejects missing route data, mismatching companies and simultaneous existing trip selection', async t => {
  assert.equal(NewTripFromInvoiceSchema.safeParse({ ...input, origen: ' ' }).success, false);
  t.mock.method(ProveedorModel, 'findById', async () => ({ cuil_cuit: 'different' }));
  await tenantContext.run({ empresaId: 'operator' }, async () => {
    await assert.rejects(createInvoiceAndTrip(data, input, 'cobranzas-nacionales'), error => error.statusCode === 400);
    await assert.rejects(createInvoiceAndTrip({ ...data, viajeId: input.entidadId }, input, 'cobranzas-nacionales'), error => error.statusCode === 400);
  });
});

test('standalone MongoDB resumes a partial save without duplicating the trip or invoice', async t => {
  t.mock.method(ProveedorModel, 'findById', async () => ({ cuil_cuit: '30657933763', nombre: 'Empresa' }));
  t.mock.method(mongoose.connection, 'transaction', async () => {
    throw Object.assign(new Error('Transaction numbers are only allowed on a replica set member or mongos'), { code: 20 });
  });
  let trip, invoice, tripCreates = 0, invoiceAttempts = 0;
  t.mock.method(ViajeNacionalModel, 'findById', async () => trip || null);
  t.mock.method(CobranzaNacionalModel, 'findById', async () => invoice || null);
  t.mock.method(ViajeNacionalModel, 'create', async values => {
    tripCreates++;
    trip = values;
    assert.equal(trip.tipo_comprobante, undefined);
    return trip;
  });
  t.mock.method(CobranzaNacionalModel, 'create', async values => {
    invoiceAttempts++;
    if (invoiceAttempts === 1) throw new Error('Temporary write failure');
    invoice = values;
    return invoice;
  });
  await tenantContext.run({ empresaId: 'operator' }, async () => {
    await assert.rejects(createInvoiceAndTrip(data, input, 'cobranzas-nacionales'), error => error.statusCode === 503);
    const saved = await createInvoiceAndTrip(data, input, 'cobranzas-nacionales');
    assert.equal(saved.viajeId, String(trip._id));
    const retried = await createInvoiceAndTrip(data, input, 'cobranzas-nacionales');
    assert.equal(String(retried._id), String(saved._id));
  });
  assert.equal(tripCreates, 1);
  assert.equal(invoiceAttempts, 2);
});
