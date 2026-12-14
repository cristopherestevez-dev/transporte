import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { parseInvoiceText, readInvoicePdf, invoiceEntityMatch } from '../src/lib/invoice-pdf.mjs';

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
