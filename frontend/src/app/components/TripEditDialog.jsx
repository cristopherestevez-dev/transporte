"use client";
import { useEffect, useRef, useState } from 'react';
import api from '@/services/api';
import { idViaje } from '@/lib/idViaje';
import Button from './ui/Button/button';
import { AppDialog, DialogHeader, DialogBody, DialogFooter } from './ui/ModalWrapper/AppDialog';

const input = 'w-full rounded-lg border border-divider bg-content1 p-2 text-foreground';
export default function TripEditDialog({ trip, onClose, onSaved }) {
  const [form, setForm] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [drivers, setDrivers] = useState([]), [carriers, setCarriers] = useState([]);
  const saving = useRef(false);
  const endpoint = `/viajes/${trip.scope}/${trip._id || trip.id}`;
  useEffect(() => {
    let active = true;
    Promise.all([api.get(endpoint), api.getChoferes(), api.getFleteros()]).then(([data, choferes, fleteros]) => {
      if (active) { setForm(data); setDrivers(choferes || []); setCarriers(fleteros || []); }
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [endpoint]);
  async function save(event) {
    event.preventDefault();
    if (saving.current || !form) return;
    if (form.fecha_salida && form.fecha_llegada && form.fecha_llegada < form.fecha_salida) { setError('La llegada no puede ser anterior a la salida.'); return; }
    saving.current = true; setBusy(true); setError('');
    try {
      const payload = Object.fromEntries(['origen', 'destino', 'detalle', 'fecha_salida', 'fecha_llegada', 'estado', 'tipoAsignacion', 'asignadoId'].map(key => [key, form[key] || (key === 'tipoAsignacion' ? 'ninguno' : '')]));
      const saved = await api.patch(endpoint, payload);
      const assigned = (saved.tipoAsignacion === 'chofer' ? drivers : carriers).find(item => String(item._id || item.id) === saved.asignadoId);
      onSaved({ ...saved, scope: trip.scope, realizadoPor: assigned?.nombre || '', tipoRealizador: saved.tipoAsignacion || '' });
    } catch (err) { setError(err.message); }
    finally { saving.current = false; setBusy(false); }
  }
  const catalog = form?.tipoAsignacion === 'chofer' ? drivers : carriers;
  return <AppDialog isOpen onClose={() => { if (!busy) onClose(); }} isDismissable={!busy} isKeyboardDismissDisabled={busy} size="3xl">
    <DialogHeader>Editar viaje {idViaje(trip.numeroOperativo, trip.scope === 'internacionales' ? 'internacional' : 'nacional', trip.codigoViaje)}</DialogHeader>
    <form onSubmit={save}>
      <DialogBody>{error && <p role="alert" className="text-danger">{error}</p>}{!form ? <p>Cargando viaje…</p> : <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        {['origen', 'destino'].map(key => <label className="grid gap-1" key={key}>{key === 'origen' ? 'Origen' : 'Destino'}<input required className={input} value={form[key] || ''} onChange={event => setForm({ ...form, [key]: event.target.value })} /></label>)}
        <label className="grid gap-1 sm:col-span-2">Detalle<textarea maxLength={2000} rows={3} className={input} value={form.detalle || ''} onChange={event => setForm({ ...form, detalle: event.target.value })} /></label>
        {['fecha_salida', 'fecha_llegada'].map(key => <label className="grid gap-1" key={key}>{key === 'fecha_salida' ? 'Fecha de salida' : 'Fecha de llegada'}<input type="date" className={input} value={form[key] || ''} onChange={event => setForm({ ...form, [key]: event.target.value })} /></label>)}
        <label className="grid gap-1">Estado<select className={input} value={form.estado} onChange={event => setForm({ ...form, estado: event.target.value })}>{Object.entries({ pendiente: 'Pendiente', en_transito: 'En tránsito', finalizado: 'Finalizado', cancelado: 'Cancelado' }).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="grid gap-1">Realizado por<select className={input} value={form.tipoAsignacion || 'ninguno'} onChange={event => setForm({ ...form, tipoAsignacion: event.target.value, asignadoId: '' })}><option value="ninguno">Sin asignar</option><option value="chofer">Chofer</option><option value="fletero">Fletero</option></select></label>
        {['chofer', 'fletero'].includes(form.tipoAsignacion) && <label className="grid gap-1 sm:col-span-2">{form.tipoAsignacion === 'chofer' ? 'Chofer' : 'Fletero'}<select required className={input} value={form.asignadoId || ''} onChange={event => setForm({ ...form, asignadoId: event.target.value })}><option value="">Seleccionar…</option>{form.asignadoId && !catalog.some(item => String(item._id || item.id) === form.asignadoId) && <option value={form.asignadoId}>Asignación actual</option>}{catalog.map(item => <option key={item._id || item.id} value={item._id || item.id}>{item.nombre}</option>)}</select></label>}
      </fieldset>}</DialogBody>
      <DialogFooter><Button native type="button" disabled={busy} onClick={onClose} variant="bordered">Cancelar</Button><Button native type="submit" disabled={busy || !form} color="primary">{busy ? 'Guardando…' : 'Guardar viaje'}</Button></DialogFooter>
    </form>
  </AppDialog>;
}
