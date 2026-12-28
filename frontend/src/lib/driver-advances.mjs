import { sheetRowKey } from './driver-sheet-state.mjs';
import { convertDriverRow } from './driver-sheet-calculations.mjs';
export function advanceRows(rows) {
  return rows.flatMap(row => {
    const parent = sheetRowKey(row), extras = row.adelantosAdicionales || [];
    return [...(row.adelantoEliminado ? [] : [{ ...row, advanceKey: parent, adelantoAr: Math.round(((Number(row.adelantoAr) || 0) - extras.reduce((sum, item) => sum + (Number(item.adelantoAr) || 0), 0)) * 100) / 100 }]),
      ...extras.map(item => ({ ...item, soloLectura: row.soloLectura, advanceKey: `${parent}:advance:${item.id}` }))];
  });
}
export function addAdvance(rows, id, rates) {
  const target = rows.find(row => !row.soloLectura && (row.adelantosAdicionales?.length || 0) < 200);
  if (!target) return rows;
  return rows.map(row => row === target ? convertDriverRow({ ...row, adelantosAdicionales: [...(row.adelantosAdicionales || []), { id, adelantoFecha: '', adelantoMonto: 0, adelantoMoneda: 'ARS', adelantoDetalle: '', adelantoMedioPago: '', adelantoAr: 0 }] }, rates) : row);
}
export function changeAdvance(rows, key, field, value, rates) {
  return rows.map(row => {
    if (row.soloLectura) return row;
    const parent = sheetRowKey(row);
    const index = (row.adelantosAdicionales || []).findIndex(item => `${parent}:advance:${item.id}` === key);
    if (index < 0) return row;
    return convertDriverRow({ ...row, adelantosAdicionales: row.adelantosAdicionales.map((item, i) => i === index ? { ...item, [field]: field === 'adelantoMonto' ? Number(value) || 0 : value } : item) }, rates);
  });
}

export function removeAdvance(rows, key, rates) {
  return rows.map(row => {
    if (row.soloLectura) return row;
    const parent = sheetRowKey(row);
    if (key === parent) return convertDriverRow({ ...row, adelantoEliminado: true, adelantoMonto: 0, adelantoMoneda: 'ARS', adelantoFecha: '', adelantoDetalle: '', adelantoMedioPago: '' }, rates);
    const extras = row.adelantosAdicionales || [];
    if (!extras.some(item => `${parent}:advance:${item.id}` === key)) return row;
    return convertDriverRow({ ...row, adelantosAdicionales: extras.filter(item => `${parent}:advance:${item.id}` !== key) }, rates);
  });
}
