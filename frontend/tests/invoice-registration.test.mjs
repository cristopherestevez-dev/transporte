import test from 'node:test';
import assert from 'node:assert/strict';
import { invoiceRegistration } from '../src/lib/invoice-registration.mjs';

const entity = { _id: 'registered', nombre: 'Empresa registrada', cuil_cuit: '30-12345678-9' };
const form = { direction: 'emitida', scope: 'nacionales', entityId: 'registered', fecha: '2026-12-14', tipo_comprobante: 'factura_a', numero_comprobante: 'A-001', moneda: 'ARS', monto: '1250.50', plazo: '30', razon_social: 'No usar', cuit: 'No usar' };

test('issued and received invoices use the same endpoints read by Balance', () => {
  for (const direction of ['emitida', 'recibida']) for (const scope of ['nacionales', 'internacionales']) {
    const result = invoiceRegistration({ ...form, direction, scope }, [entity]);
    assert.equal(result.endpoint, `${direction === 'emitida' ? 'cobranzas' : 'pagos'}/${scope}`);
    assert.equal(result.payload.razon_social, entity.nombre);
    assert.equal(result.payload.cuit, entity.cuil_cuit);
    assert.equal(result.payload.monto, 1250.5);
    assert.equal(result.payload.plazo, 30);
  }
});

test('a stale selection from another direction or an entity without CUIT cannot be submitted', () => {
  assert.throws(() => invoiceRegistration(form, [{ ...entity, _id: 'another' }]));
  assert.throws(() => invoiceRegistration({ ...form, entityId: '' }, [entity]));
  assert.throws(() => invoiceRegistration(form, [{ ...entity, cuil_cuit: '' }]));
  assert.throws(() => invoiceRegistration({ ...form, direction: 'invalid' }, [entity]));
});

test('trip selection is persisted and can be cleared explicitly', () => {
  const id = '111111111111111111111111';
  assert.equal(invoiceRegistration({ ...form, viajeId: id }, [entity]).payload.viajeId, id);
  assert.equal(invoiceRegistration({ ...form, viajeId: '' }, [entity]).payload.viajeId, null);
});

test('multiple selected trips are persisted and can all be cleared', () => {
  const payload = invoiceRegistration({ ...form, viajeIds: ['first', 'second', 'first'] }, [entity]).payload;
  assert.deepEqual(payload.viajeIds, ['first', 'second']);
  assert.equal(payload.viajeId, 'first');
  const cleared = invoiceRegistration({ ...form, viajeIds: [] }, [entity]).payload;
  assert.deepEqual(cleared.viajeIds, []);
  assert.equal(cleared.viajeId, null);
});
