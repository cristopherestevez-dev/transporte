const test = require('node:test');
const assert = require('node:assert/strict');
const { viajesPage } = require('../src/modules/viajes/viajes.page');
const { ViajeNacionalModel } = require('../src/modules/viajes/viajes.model');
const { tenantContext } = require('../src/shared/tenant');
const { listContext } = require('../src/shared/pagination');

test('dashboard includes both trip collections and sorts newest departure dates first before paginating', async t => {
  t.mock.method(ViajeNacionalModel, 'aggregate', async pipeline => {
    assert.ok(pipeline.some(stage => stage.$unionWith?.coll === 'viajesInternacionales'));
    const items = pipeline.find(stage => stage.$facet).$facet.items;
    assert.deepEqual(items[0], { $sort: { fecha_salida: -1, createdAt: -1, _id: -1, type: 1 } });
    assert.deepEqual(items[1], { $skip: 5 });
    assert.deepEqual(items[2], { $limit: 5 });
    assert.deepEqual(pipeline[0].$match, {});
    return [{ items: [{ codigoViaje: 'N100' }], count: [{ total: 12 }], summary: [] }];
  });
  const result = await tenantContext.run({ empresaId: 'operator' }, () => listContext.run({ page: 2, pageSize: 5, search: '', filters: {} }, () => viajesPage()));
  assert.equal(result.pagination.total, 12);
  assert.equal(result.pagination.totalPages, 3);
});
