export const inTripList = (trip, direction) => direction === 'recibida' ? trip.direccion_facturacion === 'recibida' || trip.tipoAsignacion === 'fletero' : (trip.direccion_facturacion || 'emitida') === 'emitida';
export function receivedTripValue(trip, key) {
  const fields = { tarifaTotalAr: 'montoFleteroAr', tarifaTotalUsd: 'montoFleteroUsd', tipo_comprobante: 'tipo_comprobante_fletero', numero_comprobante: 'numero_comprobante_fletero' };
  return trip[fields[key]] ?? (trip.direccion_facturacion === 'recibida' ? trip[key] : undefined);
}
