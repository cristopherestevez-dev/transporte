export const sheetFields = [
  'montoViajeChoferAr', 'tarifaChoferPorcentaje', 'tarifaChoferAr', 'montoViajeChoferUsd',
  'tarifaChoferUsd', 'tarifaChoferUsdAr', 'estadiaCh', 'estadiaAr', 'totalChofer',
  'viaticoChileno', 'peajeCh', 'devolCh', 'restoCh', 'restoChAr', 'viaticoArgentino', 'peajeAr',
  'devolAr', 'restoAr', 'adelantoMonto', 'adelantoMoneda', 'adelantoDetalle', 'adelantoAr', 'pago', 'subtotal',
];

export const sheetRowKey = row => `${row.tipoViaje || 'nacional'}:${row.id || row._id}`;

export function sheetChanges(row, baseline) {
  if (!baseline || row.soloLectura) return {};
  return Object.fromEntries(sheetFields.filter(field => row[field] !== baseline[field]).map(field => [field, row[field]]));
}

export function reconcileSheetRows(previous, incoming, baseline) {
  const drafts = new Map(previous.map(row => [sheetRowKey(row), row]));
  const originals = new Map(baseline.map(row => [sheetRowKey(row), row]));
  return incoming.map(row => {
    const key = sheetRowKey(row), draft = drafts.get(key);
    return row.soloLectura || !draft ? row : { ...row, ...sheetChanges(draft, originals.get(key)) };
  });
}
