const test = require('node:test');
const assert = require('node:assert/strict');
const { registerInvoiceFromTrip } = require('../src/modules/facturacion/facturacion.desde-viaje');
const { ViajeNacionalModel, ViajeInternacionalModel } = require('../src/modules/viajes/viajes.model');
const { CobranzaNacionalModel, CobranzaInternacionalModel, PagoNacionalModel } = require('../src/modules/facturacion/facturacion.model');
const { ProveedorModel } = require('../src/modules/proveedores/proveedores.model');
const { FleteroModel } = require('../src/modules/fleteros/fleteros.model');
const { tenantContext } = require('../src/shared/tenant');
const tripId = '111111111111111111111111', providerId = '222222222222222222222222';

for (const [scope, Trip, Invoice] of [['nacionales', ViajeNacionalModel, CobranzaNacionalModel], ['internacionales', ViajeInternacionalModel, CobranzaInternacionalModel]]) {
  test(`an unbilled ${scope} trip can register a provider collection without duplicating the trip or receipt`, async t => {
    let stored = null, creates = 0;
    t.mock.method(Trip, 'findOne', query => {
      assert.equal(query._id, tripId);
      assert.deepEqual(query.direccion_facturacion, { $ne: 'recibida' });
      return { session: async () => ({ _id: tripId, proveedorId: providerId, tipoAsignacion: 'fletero', asignadoId: '333333333333333333333333', codigoViaje: 'N123', detalle: 'Viaje sin factura' }) };
    });
    t.mock.method(ProveedorModel, 'findById', id => {
      assert.equal(id, providerId);
      return { session: async () => ({ nombre: 'Proveedor', cuil_cuit: '30-12345678-9' }) };
    });
    t.mock.method(FleteroModel, 'findById', () => assert.fail('Collections must use the provider, not the assigned carrier'));
    t.mock.method(PagoNacionalModel, 'create', () => assert.fail('Collections must not create a payment'));
    t.mock.method(Invoice, 'findOne', () => ({ session: async () => stored }));
    t.mock.method(Invoice, 'create', async ([receipt]) => { creates++; stored = receipt; return [receipt]; });
    await tenantContext.run({ empresaId: 'company' }, async () => {
      const fields = { fecha: '2026-12-24', moneda: 'ARS', monto: 1700000, plazo: 0, sinFactura: true };
      const registered = await registerInvoiceFromTrip(scope, tripId, fields, undefined, 'cobranzas');
      assert.equal(registered.created, true);
      assert.equal(registered.payment.tipo_comprobante, 'recibo');
      assert.equal(registered.payment.sinFactura, true);
      assert.equal(registered.payment.viajeId, tripId);
      assert.equal(registered.payment.monto_restante, 1700000);
      assert.equal(registered.payment.razon_social, 'Proveedor');
      assert.equal((await registerInvoiceFromTrip(scope, tripId, fields, undefined, 'cobranzas')).created, false);
      assert.equal(creates, 1);
    });
  });
}

test('a nonexistent or received-only trip cannot receive a provider collection', async t => {
  t.mock.method(ViajeNacionalModel, 'findOne', () => ({ session: async () => null }));
  await tenantContext.run({ empresaId: 'company' }, async () => {
    await assert.rejects(registerInvoiceFromTrip('nacionales', tripId, { fecha: '2026-12-24', moneda: 'ARS', monto: 100, plazo: 0, sinFactura: true }, undefined, 'cobranzas'), error => error.statusCode === 404);
  });
});

test('a provider trip with invoice data registers that invoice rather than inventing a receipt', async t => {
  t.mock.method(ViajeNacionalModel, 'findOne', () => ({ session: async () => ({ proveedorId: providerId, tipo_comprobante: 'factura_a', numero_comprobante: 'A-123', origen: 'A', destino: 'B' }) }));
  t.mock.method(ProveedorModel, 'findById', () => ({ session: async () => ({ nombre: 'Proveedor', cuil_cuit: '30123456789' }) }));
  t.mock.method(CobranzaNacionalModel, 'findOne', query => {
    assert.equal(query.tipo_comprobante, 'factura_a');
    assert.equal(query.numero_comprobante, 'A-123');
    return { session: async () => null };
  });
  t.mock.method(CobranzaNacionalModel, 'create', async rows => rows);
  await tenantContext.run({ empresaId: 'company' }, async () => {
    const registered = await registerInvoiceFromTrip('nacionales', tripId, { fecha: '2026-12-24', moneda: 'ARS', monto: 1700000, plazo: 0 }, undefined, 'cobranzas');
    assert.equal(registered.payment.tipo_comprobante, 'factura_a');
    assert.equal(registered.payment.numero_comprobante, 'A-123');
    assert.equal(registered.payment.sinFactura, false);
  });
});
