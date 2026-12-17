"use client";
import { useState } from 'react';
import Button from './ui/Button/button';
import ComprobanteOperacion from './ui/ComprobanteOperacion/ComprobanteOperacion';
import { AppDialog, DialogHeader, DialogBody, DialogFooter } from './ui/ModalWrapper/AppDialog';
import { groupedPayment, pendingPayment } from '@/lib/company-payment-group.mjs';

export default function TripGroupPayment({ trips, carrier, onSaved }) {
  const [open, setOpen] = useState(false), [currency, setCurrency] = useState('ARS'), [amounts, setAmounts] = useState({}), [prepared, setPrepared] = useState(null);
  const field = 'w-full rounded-lg border border-divider bg-content1 p-2';
  const selectedCurrency = trips.find(row => !row.isTrip)?.moneda || currency;
  function prepare(event) {
    event.preventDefault();
    const invoices = trips.map(trip => trip.isTrip ? { _id: String(trip._id || trip.id), isTrip: true, trips: trip.trips?.length ? trip.trips : [trip], numero_comprobante: trip.codigoViaje || String(trip.numeroOperativo), detalle: trip.detalle, endpoint: `pagos/${trip.scope}`, razon_social: carrier.nombre, cuit: carrier.cuil_cuit, moneda: selectedCurrency, monto: Number(amounts[trip._id || trip.id]), monto_pagado: 0, estado: 'pendiente', tipo_comprobante: 'recibo', importeOrden: Number(amounts[trip._id || trip.id]) } : { ...trip, importeOrden: pendingPayment(trip) });
    setPrepared(invoices); setOpen(false);
  }
  return <><Button native type="button" onClick={() => { setPrepared(null); setOpen(true); }} className="rounded-lg bg-primary px-3 py-2 text-primary-foreground">Pagar {trips.length} viajes en una orden</Button>
    <AppDialog isOpen={open} onClose={() => setOpen(false)}><form onSubmit={prepare} className="flex min-h-0 flex-1 flex-col overflow-hidden [&>.modal__header]:shrink-0 [&>.modal__footer]:shrink-0"><DialogHeader>Importes de los viajes seleccionados</DialogHeader><DialogBody>
      <p className="text-sm text-default-500">Los pagos se registrarán juntos únicamente al confirmar la orden firmada.</p>
      <label>Moneda<select className={field} value={selectedCurrency} disabled={trips.some(row => !row.isTrip)} onChange={e => setCurrency(e.target.value)}>{['ARS','USD','CLP'].map(value => <option key={value}>{value}</option>)}</select></label>
      {trips.map(trip => trip.isTrip ? <label key={trip._id || trip.id} className="grid gap-1">Viaje {trip.codigoViaje || trip.numeroOperativo} · {trip.origen} → {trip.destino}<input required type="number" min="0.01" step="0.01" className={field} value={amounts[trip._id || trip.id] || ''} onChange={e => setAmounts({ ...amounts, [trip._id || trip.id]: e.target.value })} /></label> : <p key={trip._id}>Comprobante {trip.numero_comprobante} · Saldo pendiente: {pendingPayment(trip).toLocaleString('es-AR')} {selectedCurrency}</p>)}
    </DialogBody><DialogFooter><Button native type="button" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" color="primary">Continuar a formas de pago y firma</Button></DialogFooter></form></AppDialog>
    {prepared && <ComprobanteOperacion item={groupedPayment(prepared)} invoices={prepared} unregisteredTrips initialAction="pagado" onChange={onSaved} />}
  </>;
}
