const test = require('node:test');
const assert = require('node:assert/strict');
const { finalizePaidTrip } = require('../src/modules/facturacion/facturacion.finalizar-viaje');
const { PagoNacionalModel } = require('../src/modules/facturacion/facturacion.model');

test('only settled payments with an explicit trip link can finalize a trip', async t => {
  t.mock.method(PagoNacionalModel, 'exists', () => assert.fail('Must not query linked trips for this operation'));
  const payment = { estado: 'pagado', tipo_comprobante: 'factura_a', viajeId: '111111111111111111111111' };
  await finalizePaidTrip({ ...payment, estado: 'pago_parcial' }, 'pagos-nacionales');
  await finalizePaidTrip({ ...payment, tipo_comprobante: 'nota_credito' }, 'pagos-nacionales');
  await finalizePaidTrip({ ...payment, viajeId: null }, 'pagos-nacionales');
  await finalizePaidTrip({ ...payment, viajeId: 'N39' }, 'pagos-nacionales');
  await finalizePaidTrip(payment, 'cobranzas-nacionales');
});
