const test = require('node:test');
const assert = require('node:assert/strict');
const { validateInvoiceTrip } = require('../src/modules/facturacion/facturacion.viaje');
const { ViajeNacionalModel, ViajeInternacionalModel } = require('../src/modules/viajes/viajes.model');
const { ProveedorModel } = require('../src/modules/proveedores/proveedores.model');
const { FleteroModel } = require('../src/modules/fleteros/fleteros.model');
const id = '111111111111111111111111';
const entity = '222222222222222222222222';

test('invoice-trip validation resolves the correct scope and compares normalized CUIT', async t => {
  t.mock.method(ViajeNacionalModel, 'findById', async value => { assert.equal(value, id); return { proveedorId: entity }; });
  t.mock.method(ProveedorModel, 'findById', async value => { assert.equal(value, entity); return { cuil_cuit: '30-65793376-3' }; });
  await validateInvoiceTrip(id, 'cobranzas-nacionales', '30657933763');
  await assert.rejects(validateInvoiceTrip(id, 'cobranzas-nacionales', '30717479617'), error => error.statusCode === 400);
  t.mock.method(ViajeInternacionalModel, 'findById', async () => ({ tipoAsignacion: 'fletero', asignadoId: entity }));
  t.mock.method(FleteroModel, 'findById', async () => ({ cuil_cuit: '30-71747961-7' }));
  await validateInvoiceTrip(id, 'pagos-internacionales', '30717479617');
});

test('missing, inaccessible and malformed trips cannot be attached; empty association is optional', async t => {
  t.mock.method(ViajeNacionalModel, 'findById', async () => null);
  await assert.rejects(validateInvoiceTrip(id, 'cobranzas-nacionales', '30657933763'), error => error.statusCode === 404);
  await assert.rejects(validateInvoiceTrip('invalid', 'cobranzas-nacionales', '30657933763'), error => error.statusCode === 400);
  await validateInvoiceTrip(null, 'cobranzas-nacionales', '30657933763');
});
