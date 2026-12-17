import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPaymentOrder } from '../src/app/components/ui/ComprobanteOperacion/paymentOrder.mjs';

const image = 'data:image/png;base64,' + readFileSync(new URL('../public/atlas-choferes-192.png', import.meta.url)).toString('base64');
function order(invoices = [], item = {}) {
  return createPaymentOrder({
    item: { razon_social: 'Beneficiario de prueba', cuit: '30-12345678-9', numero_comprobante: 'A-001', moneda: 'ARS', estado: 'pagado', monto: 1000, monto_pagado: 1000, historial_pagos: [{ metodos_pago: { transferencia: { enabled: true, monto: 1000 } } }], ...item },
    company: { nombre: 'Empresa de prueba', logo: image },
    form: { fecha: '2026-12-14', nombre: 'Autorizante de prueba', dni: '30123456' },
    signature: image, remaining: 0, methods: [{ value: 'transferencia', label: 'Transferencia' }], invoices,
  });
}

test('individual payment orders retain financial details and include Atlas branding and its web link', () => {
  const pdf = order();
  assert.equal(pdf.getNumberOfPages(), 1);
  const output = pdf.output();
  for (const text of ['Orden de pago', 'Empresa de prueba', 'Beneficiario de prueba', '1.000,00', 'Firma del autorizante', '/URI (https://atlasops.com.ar/)']) assert.ok(output.includes(text));
  assert.ok(pdf.getFontList().Poppins);
});

test('grouped payment orders repeat the brand and clickable web link on every page', () => {
  const pdf = order(Array.from({ length: 80 }, (_, index) => ({ numero_comprobante: `Factura-${index + 1}`, monto: 1000, importeOrden: 100 })));
  assert.ok(pdf.getNumberOfPages() > 1);
  const output = pdf.output();
  assert.ok(output.includes('Factura-80'));
  const font = pdf.internal.getFont('Poppins', 'bold').id;
  for (let page = 1; page <= pdf.getNumberOfPages(); page++) assert.ok(pdf.internal.pages[page].join('\n').includes(`/${font} 11 Tf`));
  assert.equal((output.match(/\/URI \(https:\/\/atlasops.com.ar\/\)/g) || []).length, pdf.getNumberOfPages() * 2);
});

test('orders show each linked trip ID and its own detail rather than the invoice description', () => {
  const invoices = [{ numero_comprobante: 'A-001', monto: 1000, importeOrden: 1000, detalle: 'Detalle de factura distinto', trips: [{ codigoViaje: 'N39', detalle: 'Carga contenedor MSKU1824350' }, { numeroOperativo: 40, scope: 'internacionales', detalle: 'Retorno vacio' }] }];
  const output = order(invoices).output();
  for (const text of ['A-001', 'N39', 'MSKU1824350', 'I40', 'Retorno vacio']) assert.ok(output.includes(text));
  assert.ok(!output.includes('Detalle de factura distinto'));
});
test('individual orders include the trip detail and legacy receipts use their stored detail', () => {
  const output = order([], { numero_comprobante: 'VIAJE-N39', detalle: 'Viaje con contenedor ABC123' }).output();
  assert.ok(output.includes('VIAJE-N39')); assert.ok(output.includes('ABC123'));
});
test('long multiline trip details continue across pages without dropping the last line', () => {
  const pdf = order([{ numero_comprobante: 'N39', monto: 1000, importeOrden: 1000, trips: [{ codigoViaje: 'N39', detalle: Array.from({ length: 160 }, (_, i) => 'Detalle-' + i).join('\n') }] }]);
  assert.ok(pdf.getNumberOfPages() >= 4);
  assert.ok(pdf.output().includes('Detalle-159'));
});
