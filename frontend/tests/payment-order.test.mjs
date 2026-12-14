import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPaymentOrder } from '../src/app/components/ui/ComprobanteOperacion/paymentOrder.mjs';

const image = 'data:image/png;base64,' + readFileSync(new URL('../public/atlas-choferes-192.png', import.meta.url)).toString('base64');
function order(invoices = []) {
  return createPaymentOrder({
    item: { razon_social: 'Beneficiario de prueba', cuit: '30-12345678-9', numero_comprobante: 'A-001', moneda: 'ARS', estado: 'pagado', monto: 1000, monto_pagado: 1000, historial_pagos: [{ metodos_pago: { transferencia: { enabled: true, monto: 1000 } } }] },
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
