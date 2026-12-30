const test = require('node:test');
const assert = require('node:assert/strict');
const { companyTrips } = require('../src/modules/viajes/viajes.empresa');
const { ViajeNacionalModel, ViajeInternacionalModel } = require('../src/modules/viajes/viajes.model');
const { ProveedorModel } = require('../src/modules/proveedores/proveedores.model');
const { FleteroModel } = require('../src/modules/fleteros/fleteros.model');
const { ChoferModel } = require('../src/modules/choferes/choferes.model');
const { CobranzaNacionalModel, CobranzaInternacionalModel, PagoNacionalModel, PagoInternacionalModel } = require('../src/modules/facturacion/facturacion.model');
const id = '111111111111111111111111';
const driver = '222222222222222222222222';
const carrier = '333333333333333333333333';
const query = data => ({ select() { return this; }, sort() { return this; }, async lean() { return data; } });

test('company trips query the assigned provider and resolve names from the correct catalogs', async t => {
  t.mock.method(ProveedorModel, 'findById', async value => { assert.equal(value, id); return { _id: id }; });
  t.mock.method(ViajeNacionalModel, 'find', criteria => {
    assert.deepEqual(criteria, { proveedorId: id });
    return query([{ _id: 'trip1', tipoAsignacion: 'chofer', asignadoId: driver }]);
  });
  t.mock.method(ViajeInternacionalModel, 'find', criteria => {
    assert.deepEqual(criteria, { proveedorId: id });
    return query([{ _id: 'trip2', tipoAsignacion: 'fletero', asignadoId: carrier }]);
  });
  t.mock.method(ChoferModel, 'find', criteria => { assert.deepEqual(criteria._id.$in, [driver]); return query([{ _id: driver, nombre: 'José' }]); });
  t.mock.method(FleteroModel, 'find', criteria => { assert.deepEqual(criteria._id.$in, [carrier]); return query([{ _id: carrier, nombre: 'Fletero Sur' }]); });
  const rows = await companyTrips(id, 'proveedor');
  assert.equal(rows[0].realizadoPor, 'José');
  assert.equal(rows[0].scope, 'nacionales');
  assert.equal(rows[1].realizadoPor, 'Fletero Sur');
  assert.equal(rows[1].tipoRealizador, 'fletero');
});

test('carrier profiles require a carrier assignment and nonexistent companies are rejected', async t => {
  t.mock.method(FleteroModel, 'findById', async () => ({ _id: id }));
  for (const model of [ViajeNacionalModel, ViajeInternacionalModel]) t.mock.method(model, 'find', criteria => {
    assert.deepEqual(criteria, { tipoAsignacion: 'fletero', asignadoId: id });
    return query([]);
  });
  t.mock.method(ChoferModel, 'find', () => query([]));
  t.mock.method(FleteroModel, 'find', () => query([]));
  assert.deepEqual(await companyTrips(id, 'fletero'), []);
  t.mock.method(ProveedorModel, 'findById', async () => null);
  await assert.rejects(companyTrips(id, 'proveedor'), error => error.statusCode === 404);
  await assert.rejects(companyTrips('invalid', 'proveedor'), error => error.statusCode === 400);
});

test('trip choices distinguish unbilled trips from explicit and legacy billed trips', async t => {
  t.mock.method(ProveedorModel, 'findById', async () => ({ cuil_cuit: '30-65793376-3' }));
  t.mock.method(ViajeNacionalModel, 'find', () => query([
    { _id: 'unbilled' }, { _id: 'linked' }, { _id: 'legacy', tipo_comprobante: 'factura_a', numero_comprobante: '280' },
  ]));
  t.mock.method(ViajeInternacionalModel, 'find', () => query([]));
  t.mock.method(ChoferModel, 'find', () => query([]));
  t.mock.method(FleteroModel, 'find', () => query([]));
  for (const model of [CobranzaNacionalModel, CobranzaInternacionalModel, PagoNacionalModel, PagoInternacionalModel]) {
    t.mock.method(model, 'find', criteria => {
      assert.equal(criteria.cuit.test('30657933763'), true);
      assert.equal(criteria.cuit.test('30-65793376-3'), true);
      return query(model === CobranzaNacionalModel ? [{ viajeId: 'linked', tipo_comprobante: 'factura_a' }] : []);
    });
  }
  const rows = await companyTrips(id, 'proveedor', true);
  assert.equal(rows.find(row => row._id === 'unbilled').facturado, false);
  assert.equal(rows.find(row => row._id === 'linked').facturado, true);
  assert.equal(rows.find(row => row._id === 'legacy').facturado, true);
});


test('carrier trip reload retains edited amounts in both currencies', async t => {
  t.mock.method(FleteroModel, 'findById', async () => ({ _id: id }));
  const saved = { _id: 'trip', tipoAsignacion: 'fletero', asignadoId: id, direccion_facturacion: 'recibida', tarifaTotalAr: 1234.56, tarifaTotalUsd: 789 };
  t.mock.method(ViajeNacionalModel, 'find', () => ({
    fields: '', select(fields) { this.fields = fields; return this; }, sort() { return this; },
    async lean() { return [Object.fromEntries(Object.entries(saved).filter(([key]) => key === '_id' || this.fields.split(' ').includes(key)))]; },
  }));
  t.mock.method(ViajeInternacionalModel, 'find', () => query([]));
  t.mock.method(ChoferModel, 'find', () => query([]));
  t.mock.method(FleteroModel, 'find', () => query([{ _id: id, nombre: 'Fletero' }]));
  const [trip] = await companyTrips(id, 'fletero');
  assert.equal(trip.tarifaTotalAr, 1234.56);
  assert.equal(trip.tarifaTotalUsd, 789);
});


test('carrier sheets show their own costs and invoices while provider sheets retain the sales amount', async t => {
  t.mock.method(FleteroModel, 'findById', async () => ({ _id: id }));
  t.mock.method(ProveedorModel, 'findById', async () => ({ _id: id }));
  const sold = { _id: 'trip', tipoAsignacion: 'fletero', asignadoId: id, direccion_facturacion: 'emitida', tarifaTotalAr: 900000, montoFleteroAr: 650000, montoFleteroUsd: 0, tipo_comprobante: 'factura_a', numero_comprobante: 'PROV-1' };
  t.mock.method(ViajeNacionalModel, 'find', () => query([sold]));
  t.mock.method(ViajeInternacionalModel, 'find', () => query([]));
  t.mock.method(ChoferModel, 'find', () => query([]));
  t.mock.method(FleteroModel, 'find', () => query([{ _id: id, nombre: 'Fletero' }]));
  const [carrierTrip] = await companyTrips(id, 'fletero');
  assert.equal(carrierTrip.tarifaTotalAr, 650000);
  assert.equal(carrierTrip.tarifaTotalUsd, 0);
  assert.equal(carrierTrip.facturado, false);
  const [providerTrip] = await companyTrips(id, 'proveedor');
  assert.equal(providerTrip.tarifaTotalAr, 900000);
  assert.equal(providerTrip.numero_comprobante, 'PROV-1');
});
