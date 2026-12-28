"use client";
import { useState, useRef } from 'react';
import api from '@/services/api';
import Button from './ui/Button/button';
import { AppDialog, DialogHeader, DialogBody, DialogFooter } from './ui/ModalWrapper/AppDialog';

export default function TripCarrierPayment({ trip, onRegistered, direction = 'pagos' }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false);
  const collection = direction === 'cobranzas';
  const hasInvoice = Boolean(trip.tipo_comprobante && trip.numero_comprobante?.trim());
  const [form, setForm] = useState({ monto: collection ? (trip.scope === 'internacionales' ? trip.tarifaTotalUsd ?? '' : trip.tarifaTotalAr ?? '') : '', moneda: collection && trip.scope === 'internacionales' ? 'USD' : 'ARS', fecha: new Date().toLocaleDateString('en-CA') });
  const field = 'w-full rounded-lg border border-divider bg-content1 p-2';
  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const endpoint = `${direction}/${trip.scope}`;
      const registration = collection && hasInvoice ? 'desde-viaje' : 'recibo-viaje';
      const result = await api.post(`/facturacion/${endpoint}/${registration}/${trip._id || trip.id}`, { ...form, monto: Number(form.monto), plazo: 0 });
      onRegistered({ ...result.payment, endpoint });
      setOpen(false);
    } catch (failure) { setError(failure.message); }
    finally { lock.current = false; setBusy(false); }
  }
  return <><Button native type="button" className="rounded-lg border border-divider px-3 py-2 text-primary hover:bg-primary/10" onClick={() => setOpen(true)}>{collection ? 'Registrar cobro' : 'Registrar pago'}</Button>
    <AppDialog isOpen={open} onClose={() => { if (!busy) setOpen(false); }} isDismissable={!busy} isKeyboardDismissDisabled={busy}>
      <form onSubmit={submit}><DialogHeader>{collection ? 'Cobro del viaje' : 'Pago del viaje al fletero'}</DialogHeader><DialogBody>
        <p className="mb-3 text-sm text-default-500">{collection ? hasInvoice ? 'Se vinculará la factura cargada en el viaje. Después indicá el cobro total o parcial y sus medios de cobro.' : 'Se registrará un recibo de cobro vinculado al viaje, sin exigir factura. Después indicá el cobro total o parcial y sus medios de cobro.' : 'Ingresá el importe acordado del viaje. Se registrará un recibo sin cargar una factura; después elegí Pagado o Pago parcial para indicar las formas de pago.'}</p>
        <div className="grid gap-3"><label>Importe total del viaje<input required className={field} type="number" min="0.01" step="0.01" value={form.monto} disabled={busy} onChange={e => setForm({ ...form, monto: e.target.value })} /></label>
        <label>Moneda<select className={field} value={form.moneda} disabled={busy} onChange={e => setForm({ ...form, moneda: e.target.value })}>{['ARS','USD','CLP'].map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Fecha<input required className={field} type="date" value={form.fecha} disabled={busy} onChange={e => setForm({ ...form, fecha: e.target.value })} /></label></div>
        {error && <p role="alert" className="text-danger">{error}</p>}
      </DialogBody><DialogFooter><Button native type="button" disabled={busy} onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={busy} color="primary">{busy ? 'Guardando…' : collection ? 'Continuar al cobro' : 'Continuar al pago'}</Button></DialogFooter></form>
    </AppDialog></>;
}
