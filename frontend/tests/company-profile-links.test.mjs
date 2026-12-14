import test from 'node:test';
import assert from 'node:assert/strict';
import { companyProfileHref } from '../src/lib/company-profile-links.mjs';

test('billing links resolve the catalog entity rather than the invoice ID and normalize CUIT', () => {
  const invoice = { _id: 'invoice', cuit: '30657933763', razon_social: 'Nombre anterior' };
  const entities = [{ _id: 'company', cuil_cuit: '30-65793376-3', nombre: 'Nombre actual' }];
  assert.equal(companyProfileHref(invoice, entities, 'emitida'), '/empresas/company');
  assert.equal(companyProfileHref(invoice, [{ id: 'carrier', cuil_cuit: invoice.cuit }], 'recibida'), '/empresas/fleteros/carrier');
});

test('missing, removed or ambiguous companies do not generate incorrect profile links', () => {
  const invoice = { cuit: '30-65793376-3' };
  assert.equal(companyProfileHref(invoice, [], 'emitida'), null);
  assert.equal(companyProfileHref({ cuit: '' }, [{ _id: 'a', cuil_cuit: '' }], 'emitida'), null);
  assert.equal(companyProfileHref(invoice, [{ _id: 'a', cuil_cuit: invoice.cuit }, { _id: 'b', cuil_cuit: invoice.cuit }], 'emitida'), null);
});
