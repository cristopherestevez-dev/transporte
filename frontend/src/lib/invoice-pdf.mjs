export function invoiceAmount(value) {
  let text = String(value).replace(/\s/g, '');
  if (text.includes(',') && text.includes('.')) {
    text = text.lastIndexOf(',') > text.lastIndexOf('.') ? text.replaceAll('.', '').replace(',', '.') : text.replaceAll(',', '');
  } else if (text.includes(',')) text = text.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replaceAll('.', '');
  const amount = Number(text);
  return Number.isFinite(amount) && amount > 0 ? amount : undefined;
}

function invoiceDate(value) {
  const match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
  if (!match) return undefined;
  const date = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  const parsed = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : undefined;
}

export function parseInvoiceText(original) {
  const text = original.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('\u00a0', ' ');
  const fields = {};
  const taxMatches = [...text.matchAll(/C\.?\s*U\.?\s*I\.?\s*T\.?\s*:?\s*(\d{2}[\s.-]?\d{8}[\s.-]?\d)\b/gi)];
  const taxIds = [...new Set(taxMatches.map(match => match[1].replace(/\D/g, '')))];
  // In AFIP invoices the issuer is above the billing period and the customer
  // is in the block headed by “Apellido y Nombre / Razón Social”.
  const customerBlock = text.search(/periodo\s+facturado|(?:datos\s+del\s+)?(?:cliente|receptor|destinatario)\s*:/i);
  const customerHeading = text.search(/apellido\s+y\s+nombre\s*\/\s*razon\s+social/i);
  const customerLine = customerHeading < 0 ? -1 : text.lastIndexOf('\n', customerHeading) + 1;
  const boundary = customerBlock >= 0 ? customerBlock : customerLine;
  const customerIds = boundary < 0 ? [] : [...new Set(taxMatches.filter(match => match.index >= boundary).map(match => match[1].replace(/\D/g, '')))];
  const issuerIds = boundary < 0 ? [] : [...new Set(taxMatches.filter(match => match.index < boundary).map(match => match[1].replace(/\D/g, '')))];
  const date = text.match(/fecha\s*(?:de\s*)?(?:emision|factura)\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})/i);
  if (date) fields.fecha = invoiceDate(date[1]);
  const fullNumber = text.match(/\b(\d{4,5})\s*[-–]\s*(\d{6,8})\b/);
  const number = text.match(/(?:comp(?:robante)?\.?\s*n(?:ro|umero|[º°])\.?|numero\s+de\s+(?:factura|comprobante))\s*:?\s*(\d{1,8})/i);
  if (number) fields.numero_comprobante = number[1];
  else if (fullNumber) fields.numero_comprobante = `${fullNumber[1]}-${fullNumber[2]}`;
  if (/nota\s+de\s+credito/i.test(text)) fields.tipo_comprobante = 'nota_credito';
  else if (/nota\s+de\s+debito/i.test(text)) fields.tipo_comprobante = 'nota_debito';
  else {
    const type = text.match(/factura\s+([ABCE])\b/i);
    const code = text.match(/(?:cod(?:igo)?\.?|codigo\s+de\s+comprobante)\s*:?\s*0*(1|6|11|19)\b/i);
    if (type) fields.tipo_comprobante = `factura_${type[1].toLowerCase()}`;
    else if (code) fields.tipo_comprobante = { 1: 'factura_a', 6: 'factura_b', 11: 'factura_c', 19: 'factura_e' }[Number(code[1])];
  }
  const total = text.match(/(?:importe\s+total|total\s+a\s+pagar|monto\s+total)\s*(?:\([^)]{0,30}\))?\s*:?\s*(?:ARS|USD|CLP|US\$|\$)?\s*([\d][\d.,]*(?:[.,]\d{2})?)/i)
    || text.match(/(?:^|\n)\s*total\s*:?\s*(?:ARS|USD|CLP|US\$|\$)?\s*([\d][\d.,]*)/i);
  if (total) fields.monto = invoiceAmount(total[1]);
  if (/\bUSD\b|US\$|dolares/i.test(text)) fields.moneda = 'USD';
  else if (/\bCLP\b|pesos\s+chilenos/i.test(text)) fields.moneda = 'CLP';
  else if (/\bARS\b|pesos\s+argentinos|moneda\s*:\s*pesos\b/i.test(text)) fields.moneda = 'ARS';
  const detail = original.match(/(?:detalle|concepto|descripci[oó]n)\s*:\s*([^\n]+)/i);
  if (detail) fields.detalle = detail[1].trim().slice(0, 2000);
  const term = text.match(/(?:condicion(?:es)?\s+de\s+venta|plazo(?:\s+de\s+pago)?)\s*:\s*(\d{1,4})\s*dias/i);
  if (term && Number(term[1]) <= 3650) fields.plazo = Number(term[1]);
  else if (/condicion(?:es)?\s+de\s+venta\s*:\s*contado\b/i.test(text)) fields.plazo = 0;
  return { fields: Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)), taxIds, customerTaxId: customerIds.length === 1 ? customerIds[0] : undefined, issuerTaxId: issuerIds.length === 1 ? issuerIds[0] : undefined };
}

export function invoiceCounterpartyTaxIds(result, direction) {
  const taxId = direction === 'recibida' ? result.issuerTaxId : result.customerTaxId;
  // Once roles are known, never fall back to the other party's CUIT.
  if (result.customerTaxId || result.issuerTaxId) return taxId ? [taxId] : [];
  return result.taxIds;
}

export function invoiceTaxIdCheck(result, direction, expected) {
  const expectedTaxId = String(expected || '').replace(/\D/g, '');
  const roleTaxId = direction === 'recibida' ? result.issuerTaxId : result.customerTaxId;
  const candidates = invoiceCounterpartyTaxIds(result, direction);
  const matched = !!expectedTaxId && candidates.includes(expectedTaxId);
  return {
    expectedTaxId,
    detectedTaxId: roleTaxId || (candidates.length === 1 ? candidates[0] : ''),
    status: !expectedTaxId ? 'missing' : matched ? 'matched' : roleTaxId ? 'mismatch' : 'uncertain',
  };
}

function normalizeLabel(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function invoicePageContent(items) {
  const words = items.filter(item => typeof item.str === 'string' && item.str.trim()).map(item => ({ ...item, x: item.transform[4], y: item.transform[5] }));
  const rows = [];
  for (const word of words.sort((a, b) => b.y - a.y || a.x - b.x)) {
    let row = rows.find(row => Math.abs(row.y - word.y) <= 2);
    if (!row) { row = { y: word.y, words: [] }; rows.push(row); }
    row.words.push(word);
  }
  rows.sort((a, b) => b.y - a.y);
  for (const row of rows) row.words.sort((a, b) => a.x - b.x);
  const text = rows.map(row => row.words.map(word => word.str).join(' ')).join('\n');
  const details = [];
  for (const row of rows) {
    const label = row.words.map(word => word.str).join(' ');
    if (!/producto\s*\/\s*servicio/i.test(label)) continue;
    // Use column coordinates rather than the text extraction order: quantities,
    // prices and taxes must never become part of the service description.
    const product = row.words.find(word => /producto/i.test(word.str));
    const quantity = row.words.find(word => /cantidad/i.test(word.str));
    if (!product || !quantity || quantity.x <= product.x) continue;
    for (const body of rows.filter(body => body.y < row.y - 3)) {
      const line = body.words.map(word => word.str).join(' ');
      if (/^(?:subtotal|importe\s+(?:neto|total|otros\s+tributos)|total\b|otros\s+tributos|cae\b|pag(?:ina)?\b|original\b|duplicado\b|triplicado\b)/i.test(normalizeLabel(line))) break;
      const description = body.words.filter(word => word.x >= product.x - 3 && word.x < quantity.x - 3).map(word => word.str).join(' ').trim();
      if (description) details.push(description);
    }
    break;
  }
  return { text, detail: details.join('\n').slice(0, 2000) };
}

export function invoiceEntityMatch(taxIds, entities) {
  const matches = entities.filter(entity => taxIds.includes(String(entity.cuil_cuit || '').replace(/\D/g, '')));
  return matches.length === 1 ? String(matches[0]._id || matches[0].id) : '';
}

export async function readInvoicePdf(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('El PDF debe tener como máximo 5 MB.');
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.slice(0, 5)) !== '%PDF-') throw new Error('Elegí un archivo PDF válido.');
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (typeof window !== 'undefined') GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = getDocument({ data, isEvalSupported: false, useWorkerFetch: false, disableFontFace: true });
  let pdf;
  try {
    pdf = await task.promise;
    if (pdf.numPages > 20) throw new Error('El PDF debe tener como máximo 20 páginas. Cargá una factura por vez.');
    let text = '';
    const details = [];
    const pageResults = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      const content = await (await pdf.getPage(page)).getTextContent();
      const pageContent = invoicePageContent(content.items);
      pageResults.push(parseInvoiceText(pageContent.text));
      text += pageContent.text + '\n';
      if (pageContent.detail) details.push(pageContent.detail);
      if (text.length > 250000) throw new Error('El PDF contiene demasiado texto. Cargá una factura por vez.');
    }
    if (text.trim().length < 20) throw new Error('No se encontró texto. Esta versión no admite facturas escaneadas o fotografías.');
    const result = parseInvoiceText(text);
    // ORIGINAL / DUPLICADO / TRIPLICADO repeat both CUITs. Classify each page
    // separately so subsequent issuer blocks do not become customer candidates.
    for (const key of ['customerTaxId', 'issuerTaxId']) {
      const ids = [...new Set(pageResults.map(page => page[key]).filter(Boolean))];
      if (ids.length === 1) result[key] = ids[0];
      else if (ids.length > 1) result[key] = undefined;
    }
    if (details.length) result.fields.detalle = [...new Set(details)].join('\n').slice(0, 2000);
    return result;
  } catch (error) {
    if (error.name === 'PasswordException') throw new Error('El PDF está protegido con contraseña. Usá una copia sin protección.');
    throw error;
  } finally { await task.destroy(); }
}
