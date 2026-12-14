import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { parseInvoiceText, readInvoicePdf, invoiceEntityMatch, invoiceCounterpartyTaxIds, invoiceTaxIdCheck } from '../src/lib/invoice-pdf.mjs';

test('reads a real text PDF into editable invoice fields', async () => {
  const pdf = new jsPDF();
  pdf.text(['Factura A', 'Fecha de emision: 14/12/2026', '00001-00000277', 'CUIT: 30-12345678-9', 'Importe total: ARS 1.250,50', 'Detalle: Viaje a Mendoza'], 20, 20);
  const bytes = pdf.output('arraybuffer');
  const result = await readInvoicePdf({ size: bytes.byteLength, arrayBuffer: async () => bytes });
  assert.deepEqual(result.fields, { fecha: '2026-12-14', numero_comprobante: '00001-00000277', tipo_comprobante: 'factura_a', monto: 1250.5, moneda: 'ARS', detalle: 'Viaje a Mendoza' });
  assert.equal(invoiceEntityMatch(result.taxIds, [{ _id: 'company', cuil_cuit: '30-12345678-9' }]), 'company');
});

test('ambiguous entities and missing or invalid financial fields require manual completion', () => {
  const result = parseInvoiceText('Nota de crédito\nFecha de emision: 31/02/2026\nSubtotal: 500\nCUIT: 30-12345678-9\nCUIT: 20-12345678-9');
  assert.deepEqual(result.fields, { tipo_comprobante: 'nota_credito' });
  assert.equal(invoiceEntityMatch(result.taxIds, [{ _id: 'a', cuil_cuit: result.taxIds[0] }, { _id: 'b', cuil_cuit: result.taxIds[1] }]), '');
  assert.equal(parseInvoiceText('Importe total: $ 500,00').fields.moneda, undefined);
});

test('rejects empty PDFs, oversized files and non-PDF files', async () => {
  const bytes = new jsPDF().output('arraybuffer');
  await assert.rejects(readInvoicePdf({ size: bytes.byteLength, arrayBuffer: async () => bytes }), /No se encontró texto/);
  await assert.rejects(readInvoicePdf({ size: 6 * 1024 * 1024 }), /5 MB/);
  await assert.rejects(readInvoicePdf({ size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }), /PDF válido/);
});

test('AFIP layout uses customer CUIT, Comp. Nro. and only the service column regardless of PDF drawing order', async () => {
  const pdf = new jsPDF();
  pdf.setFontSize(9);
  // Draw the customer before the issuer, and values before their labels.
  pdf.text('30657933763', 32, 95);
  pdf.text('CUIT:', 12, 95);
  pdf.text('Apellido y Nombre / Razon Social: A C P INDUSTRIA', 85, 95);
  pdf.text('00000280', 168, 35);
  pdf.text('Comp. Nro:', 140, 35);
  pdf.text('Punto de Venta: 00001', 100, 35);
  pdf.text('FACTURA', 105, 20);
  pdf.text('COD. 01', 80, 25);
  pdf.text('CUIT: 30717479617', 100, 50);
  pdf.text('Fecha de Emision: 04/12/2026', 100, 42);
  pdf.text('Periodo Facturado Desde: 04/12/2026 Hasta: 04/12/2026', 12, 85);
  pdf.text('Codigo', 12, 125);
  pdf.text('Producto / Servicio', 30, 125);
  pdf.text('Cantidad', 100, 125);
  pdf.text('Precio Unit.', 135, 125);
  pdf.text('Subtotal', 175, 125);
  pdf.text('1,00', 100, 135);
  pdf.text('2100000,00', 135, 135);
  pdf.text('2100000,00', 175, 135);
  pdf.text('viaje de bsas a san juan remito30734', 30, 135);
  pdf.text('segunda linea del servicio', 30, 140);
  pdf.text('Importe Otros Tributos: $', 30, 155);
  pdf.text('0,00', 175, 155);
  pdf.text('Importe total: ARS 2541000,00', 110, 170);
  pdf.addPage();
  pdf.text('DUPLICADO', 90, 10);
  pdf.text('CUIT: 30717479617', 100, 50);
  pdf.text('Periodo Facturado Desde: 04/12/2026 Hasta: 04/12/2026', 12, 85);
  pdf.text('CUIT: 30657933763', 12, 95);
  pdf.text('Apellido y Nombre / Razon Social: A C P INDUSTRIA', 85, 95);
  const bytes = pdf.output('arraybuffer');
  const result = await readInvoicePdf({ size: bytes.byteLength, arrayBuffer: async () => bytes });
  assert.equal(result.fields.numero_comprobante, '00000280');
  assert.equal(result.fields.tipo_comprobante, 'factura_a');
  assert.equal(result.fields.detalle, 'viaje de bsas a san juan remito30734\nsegunda linea del servicio');
  assert.equal(result.customerTaxId, '30657933763');
  assert.equal(result.issuerTaxId, '30717479617');
  const entities = [{ _id: 'issuer', cuil_cuit: '30-71747961-7' }, { _id: 'customer', cuil_cuit: '30-65793376-3' }];
  assert.equal(invoiceEntityMatch(invoiceCounterpartyTaxIds(result, 'emitida'), entities), 'customer');
  assert.equal(invoiceEntityMatch(invoiceCounterpartyTaxIds(result, 'recibida'), entities), 'issuer');
  assert.equal(invoiceEntityMatch(invoiceCounterpartyTaxIds(result, 'emitida'), entities.slice(0, 1)), '');
});

test('CUIT review distinguishes mismatch from uncertain extraction and ignores formatting differences', () => {
  const result = { taxIds: ['30717479617', '30657933763'], issuerTaxId: '30717479617', customerTaxId: '30657933763' };
  assert.equal(invoiceTaxIdCheck(result, 'emitida', '30-65793376-3').status, 'matched');
  assert.equal(invoiceTaxIdCheck(result, 'recibida', '30-71747961-7').status, 'matched');
  const mismatch = invoiceTaxIdCheck(result, 'emitida', '30-71747961-7');
  assert.equal(mismatch.status, 'mismatch');
  assert.equal(mismatch.detectedTaxId, '30657933763');
  assert.equal(invoiceTaxIdCheck({ taxIds: [] }, 'emitida', '30-65793376-3').status, 'uncertain');
  assert.equal(invoiceTaxIdCheck({ taxIds: result.taxIds }, 'emitida', '30-11111111-1').status, 'uncertain');
  assert.equal(invoiceTaxIdCheck(result, 'emitida', '').status, 'missing');
});
