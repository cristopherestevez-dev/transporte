export function formatTableAmount(value, currency) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return '—';
  const options = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  if (['ARS', 'USD', 'CLP'].includes(currency)) Object.assign(options, { style: 'currency', currency });
  const formatted = new Intl.NumberFormat('es-AR', options).format(Number(value));
  return currency && !options.currency ? `${formatted} (moneda sin definir)` : formatted;
}

export function unbilledTripAmounts(trip) {
  return [['ARS', trip.tarifaTotalAr], ['USD', trip.tarifaTotalUsd]]
    .filter(([, value]) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)))
    .map(([currency, value]) => {
      const total = Math.round(Number(value) * 100) / 100;
      return { currency, total, paid: 0, pending: total };
    });
}
