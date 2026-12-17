const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { GroupPaymentSchema, GroupTripPaymentSchema } = require('../src/modules/facturacion/facturacion.dto');

test('grouped orders accept a real PDF with an allowed 512px logo and signature', async () => {
  const { createPaymentOrder } = await import(pathToFileURL(path.resolve(__dirname, '../../frontend/src/app/components/ui/ComprobanteOperacion/paymentOrder.mjs')).href);
  const image = 'data:image/png;base64,' + readFileSync(path.resolve(__dirname, '../../frontend/public/atlas-choferes-512.png')).toString('base64');
  const pdf = createPaymentOrder({ item: { razon_social: 'Prueba', cuit: '30123456789', moneda: 'ARS', monto: 200, monto_pagado: 200, estado: 'pagado' }, company: { nombre: 'Prueba', logo: image }, form: { fecha: '2026-12-17', nombre: 'Prueba', dni: '30123456' }, signature: image, remaining: 0, methods: [], invoices: [{ numero_comprobante: 'N39', monto: 100, importeOrden: 100 }, { numero_comprobante: 'N40', monto: 100, importeOrden: 100 }] });
  const url = pdf.output('datauristring').replace(/;filename=[^;]+/, '');
  assert.ok(url.length > 300000);
  const first = { id: '111111111111111111111111', version: '2026-12-17T10:00:00.000Z' };
  const second = { ...first, id: '222222222222222222222222' };
  const body = { facturas: [first, second], pago: { fecha: '2026-12-17', monto: 200, metodos_pago: { efectivo: { enabled: true, monto: 200 } } }, orden_pago_pdf: 'orden.pdf', orden_pago_url: url };
  assert.equal(GroupPaymentSchema.safeParse(body).success, true);
  assert.equal(GroupTripPaymentSchema.safeParse({ ...body, facturas: [first], viajes: [{ id: second.id, monto: 100 }], moneda: 'ARS' }).success, true);
  assert.equal(GroupPaymentSchema.safeParse({ ...body, orden_pago_url: 'data:text/html;base64,QUJD' }).success, false);
  assert.equal(GroupPaymentSchema.safeParse({ ...body, orden_pago_url: 'data:application/pdf;base64,' + 'A'.repeat(7 * 1024 * 1024) }).success, false);
});
