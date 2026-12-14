import test from 'node:test';
import assert from 'node:assert/strict';
import { tripResources } from '../src/lib/trip-resources.mjs';

test('shows saved truck and trailer plates using the fields persisted by the API', () => {
  const resources = tripResources({ camionPatente: 'AB123CD', semirremolquePatente: 'EF456GH', patenteCamion: 'OLD', km: 1250.5, tarifaTotalAr: 250000 }, 'nacional');
  assert.equal(resources.truck, 'AB123CD');
  assert.equal(resources.trailer, 'EF456GH');
  assert.equal(resources.kilometers, '1.250,5 km');
  assert.equal(resources.rate, 'ARS 250.000,00');
});

test('resolves saved vehicle IDs without substituting the driver’s current truck for a historical trip', () => {
  const fleet = { camiones: [{ _id: 'truck', patente: 'AB123CD' }], semirremolques: [{ _id: 'semi', patente: 'EF456GH' }] };
  const resources = tripResources({ camionId: 'truck', semirremolqueId: 'semi' }, 'nacional', fleet);
  assert.equal(resources.truck, 'AB123CD');
  assert.equal(resources.trailer, 'EF456GH');
  assert.equal(tripResources({ camionId: 'missing' }, 'nacional').truck, 'Patente no disponible');
});

test('supports legacy plates but preserves explicit unassignment', () => {
  assert.equal(tripResources({ patenteCamion: 'OLD' }, 'nacional').truck, 'OLD');
  assert.equal(tripResources({ camionPatente: '', patenteCamion: 'OLD' }, 'nacional').truck, 'Sin asignar');
});

test('distinguishes missing values from zero and chooses the correct agreed tariff currency', () => {
  const empty = tripResources({}, 'nacional');
  assert.equal(empty.kilometers, 'Sin registrar');
  assert.equal(empty.rate, 'Sin registrar');
  assert.equal(tripResources({ km: 0, tarifaTotalAr: 0 }, 'nacional').kilometers, '0 km');
  assert.equal(tripResources({ tarifaTotalAr: 0 }, 'nacional').rate, 'ARS 0,00');
  assert.equal(tripResources({ tarifaTotalAr: 100, tarifaTotalUsd: 20 }, 'internacional').rate, 'USD 20,00');
  assert.equal(tripResources({ totalChofer: 100 }, 'nacional').rate, 'Sin registrar');
});
