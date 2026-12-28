import { sheetRowKey } from './driver-sheet-state.mjs';
import { convertDriverRow, editDriverRow } from './driver-sheet-calculations.mjs';

const amount = value => Number(value) || 0;
const rounded = value => Math.round((value + Number.EPSILON) * 100) / 100;
export function driverJourneys(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.recorridoChoferId || sheetRowKey(row);
    if (!groups.has(key)) groups.set(key, { key, groupId: row.recorridoChoferId || null, legs: [] });
    groups.get(key).legs.push(row);
  }
  const firstDate = group => group.legs.map(leg => leg.fecha).filter(Boolean).sort()[0] || '9999-12-31';
  return [...groups.values()]
    .map(group => ({ ...group, legs: [...group.legs].sort((a, b) => (a.recorridoChoferOrden === 'vuelta' ? 1 : 0) - (b.recorridoChoferOrden === 'vuelta' ? 1 : 0)) }))
    .sort((a, b) => firstDate(a).localeCompare(firstDate(b)))
    .map((group, index) => ({ ...group, numero: index + 1 }));
}

export function journeyTotals(legs) {
  const totals = Object.fromEntries(['totalChofer', 'viaticoChileno', 'peajeCh', 'devolCh', 'restoCh', 'restoChAr', 'viaticoArgentino', 'peajeAr', 'devolAr', 'restoAr', 'adelantoAr', 'subtotal', 'pago']
    .map(field => [field, rounded(legs.reduce((sum, leg) => sum + amount(leg[field]), 0))]));
  const currencies = new Set(legs.map(leg => leg.adelantoMoneda || 'ARS'));
  totals.adelantoMoneda = currencies.size === 1 ? [...currencies][0] : 'ARS';
  totals.adelantoMonto = currencies.size === 1 ? rounded(legs.reduce((sum, leg) => sum + amount(leg.adelantoMonto), 0)) : totals.adelantoAr;
  totals.adelantoDetalle = [...new Set(legs.map(leg => leg.adelantoDetalle?.trim()).filter(Boolean))].join('\n');
  return totals;
}

// A shared input represents one total for the whole journey. Only explicitly
// edited shared inputs are consolidated on the outward leg; other data stays intact.
export function editJourneyExpense(legs, field, value, rates) {
  if (legs.some(leg => leg.soloLectura)) return legs;
  const totals = journeyTotals(legs);
  return legs.map((leg, index) => {
    if (field === 'adelantoDetalle') return { ...leg, adelantoDetalle: index === 0 ? value : '' };
    if (field === 'adelantoMonto' || field === 'adelantoMoneda') {
      return convertDriverRow({ ...leg,
        adelantoMonto: index === 0 ? (field === 'adelantoMonto' ? amount(value) : totals.adelantoMonto) : 0,
        adelantoMoneda: field === 'adelantoMoneda' ? value : totals.adelantoMoneda,
      }, rates);
    }
    return editDriverRow(leg, field, index === 0 ? value : 0, rates);
  });
}
