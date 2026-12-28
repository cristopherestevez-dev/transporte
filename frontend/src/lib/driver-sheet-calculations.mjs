const number = value => Number(value) || 0;
const money = value => Math.round((value + Number.EPSILON) * 100) / 100;

export function convertDriverRow(row, rates) {
  if (row.soloLectura || !(rates?.USD > 0) || !(rates?.CLP > 0)) return row;
  const converted = { ...row };
  converted.tarifaChoferUsdAr = money(number(row.tarifaChoferUsd) * rates.USD);
  converted.totalChofer = money(number(row.tarifaChoferAr) + converted.tarifaChoferUsdAr + number(row.estadiaCh) * rates.CLP + number(row.estadiaAr));
  converted.restoCh = money(number(row.viaticoChileno) - number(row.peajeCh) - number(row.devolCh));
  converted.restoChAr = money(converted.restoCh * rates.CLP);
  converted.restoAr = money(number(row.viaticoArgentino) - number(row.peajeAr) - number(row.devolAr));
  converted.adelantoAr = money(number(row.adelantoMonto) * (row.adelantoMoneda === 'USD' ? rates.USD : row.adelantoMoneda === 'CLP' ? rates.CLP : 1));
  if (row.adelantosAdicionales?.length) {
    converted.adelantosAdicionales = row.adelantosAdicionales.map(advance => ({ ...advance, adelantoAr: money(number(advance.adelantoMonto) * (advance.adelantoMoneda === 'USD' ? rates.USD : advance.adelantoMoneda === 'CLP' ? rates.CLP : 1)) }));
    converted.adelantoAr = money(converted.adelantoAr + converted.adelantosAdicionales.reduce((sum, advance) => sum + advance.adelantoAr, 0));
  }
  converted.subtotal = money(converted.totalChofer - converted.restoChAr - converted.restoAr);
  converted.pago = money(converted.subtotal - converted.adelantoAr);
  return converted;
}

export function editDriverRow(row, field, value, rates) {
  if (row.soloLectura || ['tarifaChoferUsdAr', 'restoChAr'].includes(field)) return row;
  if (field === 'adelantoDetalle') return { ...row, [field]: value };
  const updated = { ...row, [field]: field === 'adelantoMoneda' ? value : number(value) };
  if (field === 'montoViajeChoferAr' || field === 'tarifaChoferPorcentaje') updated.tarifaChoferAr = money(number(updated.montoViajeChoferAr) * number(updated.tarifaChoferPorcentaje) / 100);
  if (field === 'montoViajeChoferUsd' || field === 'tarifaChoferPorcentaje') updated.tarifaChoferUsd = money(number(updated.montoViajeChoferUsd) * number(updated.tarifaChoferPorcentaje) / 100);
  return convertDriverRow(updated, rates);
}
