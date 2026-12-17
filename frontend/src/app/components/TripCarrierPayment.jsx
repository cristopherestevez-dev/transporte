"use client";
import { useState, useRef } from 'react';
import api from '@/services/api';
import Button from './ui/Button/button';
import { AppDialog, DialogHeader, DialogBody, DialogFooter } from './ui/ModalWrapper/AppDialog';

export default function TripCarrierPayment({ trip, onRegistered }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false);
  const [form, setForm] = useState({ monto: '', moneda: 'ARS', fecha: new Date().toLocaleDateString('en-CA') });
  const field = 'w-full rounded-lg border border-divider bg-content1 p-2';
  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const endpoint = `pagos/${trip.scope}`;
      const result = await api.post(`/facturacion/${endpoint}/recibo-viaje/${trip._id || trip.id}`, { ...form, monto: Number(form.monto), plazo: 0 });
      onRegistered({ ...result.payment, endpoint });
      setOpen(false);
    } catch (failure) { setError(failure.message); }
    finally { lock.current = false; setBusy(false); }
  }
  return <><Button native type="button" className="rounded-lg border border-divider px-3 py-2 text-primary hover:bg-primary/10" onClick={() => setOpen(true)}>Registrar pago</Button>
    <AppDialog isOpen={open} onClose={() => { if (!busy) setOpen(false); }} isDismissable={!busy} isKeyboardDismissDisabled={busy}>
      <form onSubmit={submit}><DialogHeader>Pago del viaje al fletero</DialogHeader><DialogBody>
        <p className="mb-3 text-sm text-default-500">Ingresá el importe acordado del viaje. Se registrará un recibo sin cargar una factura; después elegí Pagado o Pago parcial para indicar las formas de pago.</p>
        <div className="grid gap-3"><label>Importe total del viaje<input required className={field} type="number" min="0.01" step="0.01" value={form.monto} disabled={busy} onChange={e => setForm({ ...form, monto: e.target.value })} /></label>
        <label>Moneda<select className={field} value={form.moneda} disabled={busy} onChange={e => setForm({ ...form, moneda: e.target.value })}>{['ARS','USD','CLP'].map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Fecha<input required className={field} type="date" value={form.fecha} disabled={busy} onChange={e => setForm({ ...form, fecha: e.target.value })} /></label></div>
        {error && <p role="alert" className="text-danger">{error}</p>}
      </DialogBody><DialogFooter><Button native type="button" disabled={busy} onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={busy} color="primary">{busy ? 'Guardando…' : 'Continuar al pago'}</Button></DialogFooter></form>
    </AppDialog></>;
}
