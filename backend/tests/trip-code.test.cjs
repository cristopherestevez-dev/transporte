const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { numeroOperativo } = require('../src/shared/numeroOperativo');

test('new trips persist their prefix and sequence together while existing IDs stay unchanged', async t => {
  const counter = mongoose.model('ContadorOperativo');
  let next = 100;
  t.mock.method(counter, 'findOneAndUpdate', (criteria, update, options) => {
    assert.ok(criteria._id);
    assert.deepEqual(update, { $inc: { value: 1 } });
    assert.equal(options.upsert, true);
    return { orFail: async () => ({ value: ++next }) };
  });
  for (const prefix of ['N', 'I']) {
    const schema = new mongoose.Schema({}, { collection: `testTrips${prefix}` });
    numeroOperativo(schema, prefix);
    const saveHook = schema.s.hooks._pres.get('save').at(-1).fn;
    const Model = mongoose.model(`TestTripCode${prefix}`, schema);
    const doc = new Model({ codigoViaje: 'FORGED', numeroOperativo: 999 });
    await saveHook.call(doc);
    assert.equal(doc.codigoViaje, `${prefix}${doc.numeroOperativo}`);
    assert.notEqual(doc.numeroOperativo, 999);
    const original = doc.codigoViaje;
    doc.isNew = false;
    doc.codigoViaje = 'CHANGED';
    await saveHook.call(doc);
    assert.equal(doc.codigoViaje, original);
    assert.equal(schema.path('codigoViaje').options.immutable, true);
  }
  assert.equal(next, 102);
});
