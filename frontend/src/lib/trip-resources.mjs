function plate(trip, field, legacyField, idField, fleet) {
  const saved = trip[field]?.trim();
  if (saved) return saved;
  if (trip[idField]) {
    return fleet?.find(vehicle => String(vehicle._id || vehicle.id) === String(trip[idField]))?.patente || 'Patente no disponible';
  }
  if (trip[field] == null && trip[legacyField]?.trim()) return trip[legacyField].trim();
  return 'Sin asignar';
}

export function tripResources(trip, scope, fleet = {}) {
  const currency = scope === 'internacional' ? 'USD' : 'ARS';
  const rate = scope === 'internacional' ? trip.tarifaTotalUsd : trip.tarifaTotalAr;
  return {
    truck: plate(trip, 'camionPatente', 'patenteCamion', 'camionId', fleet.camiones),
    trailer: plate(trip, 'semirremolquePatente', 'patenteSemi', 'semirremolqueId', fleet.semirremolques),
    kilometers: trip.km == null || trip.km === '' ? 'Sin registrar' : `${Number(trip.km).toLocaleString('es-AR')} km`,
    rate: rate == null || rate === '' ? 'Sin registrar' : `${currency} ${Number(rate).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  };
}
