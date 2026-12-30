"use client";
import Skeleton from "@/app/components/ui/Skeleton";
import { useEffect, useRef, useState } from 'react';
import api from '@/services/api';
import { receivedTripValue } from '@/lib/carrier-trips.mjs';
import MesPlanilla from './ui/MesPlanilla';
import { useAuth } from '@/app/contexts/AuthContext';
import { idViaje } from '@/lib/idViaje';
import Button from './ui/Button/button';
import { AppDialog, DialogHeader, DialogBody, DialogFooter } from './ui/ModalWrapper/AppDialog';

const input = 'h-11 w-full min-w-0 rounded-lg border border-divider bg-content1 px-3 py-2 text-sm text-foreground';
export default function TripEditDialog({ trip, onClose, onSaved, carrier = false }) {
  const [form, setForm] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [drivers, setDrivers] = useState([]), [carriers, setCarriers] = useState([]);
  const saving = useRef(false);
  const { tienePermiso } = useAuth();
  const canAssign = tienePermiso('asignar-viajes');
  const [providers, setProviders] = useState([]), [semis, setSemis] = useState([]), [operators, setOperators] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [originalDate, setOriginalDate] = useState('');
  const endpoint = `/viajes/${trip.scope}/${trip._id || trip.id}`;
  useEffect(() => {
    let active = true;
    Promise.all([api.get(endpoint), api.getChoferes(), api.getFleteros(), api.getProveedores(), api.get('/viajes/flota'), canAssign ? api.get('/viajes/operadores') : Promise.resolve([])]).then(([data, choferes, fleteros, proveedores, flota, operadores]) => {
      if (active) { setForm({ ...data, ...(carrier ? { montoFleteroAr: receivedTripValue(data, 'tarifaTotalAr'), montoFleteroUsd: receivedTripValue(data, 'tarifaTotalUsd'), tipo_comprobante_fletero: receivedTripValue(data, 'tipo_comprobante') || '', numero_comprobante_fletero: receivedTripValue(data, 'numero_comprobante') || '' } : {}), tipoCarga: data.tipoCarga || (data.carga === 'ByL' ? 'byl' : 'contenedor') }); setDrivers(choferes || []); setCarriers(fleteros || []); setProviders(proveedores || []); setSemis(flota.semirremolques || []); setTrucks(flota.camiones || []); setOperators(operadores || []); setOriginalDate(data.fecha_salida || ''); }
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [endpoint, canAssign, carrier]);
  async function save(event) {
    event.preventDefault();
    if (saving.current || !form) return;
    if (form.fecha_salida && form.fecha_llegada && form.fecha_llegada < form.fecha_salida) { setError('La llegada no puede ser anterior a la salida.'); return; }
    saving.current = true; setBusy(true); setError('');
    try {
      const payload = Object.fromEntries(['origen', 'destino', 'detalle', 'fecha_salida', 'fecha_llegada', 'estado', 'tipoAsignacion', 'asignadoId', 'numero_comprobante', 'tipo_comprobante', 'mesPlanilla', 'carga', 'tipoCarga', 'proveedor', 'proveedorId', 'semirremolqueId'].map(key => [key, form[key] || (key === 'tipoAsignacion' ? 'ninguno' : '')]));
      if (carrier) { delete payload.numero_comprobante; delete payload.tipo_comprobante; payload.numero_comprobante_fletero = form.numero_comprobante_fletero || ''; payload.tipo_comprobante_fletero = form.tipo_comprobante_fletero || ''; }
      if (canAssign) payload.operadorLogisticoId = form.operadorLogisticoId || '';
      for (const key of (carrier ? ['montoFleteroAr', 'montoFleteroUsd'] : ['tarifaTotalAr', 'tarifaTotalUsd'])) if (form[key] !== undefined) payload[key] = Number(form[key]);
      const saved = await api.patch(endpoint, payload);
      const assigned = (saved.tipoAsignacion === 'chofer' ? drivers : carriers).find(item => String(item._id || item.id) === saved.asignadoId);
      await onSaved({ ...saved, scope: trip.scope, realizadoPor: assigned?.nombre || '', tipoRealizador: saved.tipoAsignacion || '' });
    } catch (err) { setError(err.message); }
    finally { saving.current = false; setBusy(false); }
  }
  const assignedTruck = trucks.find(item => item._id === drivers.find(driver => String(driver._id || driver.id) === form?.asignadoId)?.camionId);
  const catalog = form?.tipoAsignacion === 'chofer' ? drivers : carriers;
  return <AppDialog isOpen onClose={() => { if (!busy) onClose(); }} isDismissable={!busy} isKeyboardDismissDisabled={busy} size="3xl" scrollBehavior="inside">
    <DialogHeader>Editar viaje {idViaje(trip.numeroOperativo, trip.scope === 'internacionales' ? 'internacional' : 'nacional', trip.codigoViaje)}</DialogHeader>
    <form onSubmit={save} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <DialogBody>{error && <p role="alert" className="text-danger">{error}</p>}{!form ? <Skeleton variant="form" header={false} label="Cargando viaje…" /> : <fieldset disabled={busy} className="min-w-0 space-y-5">
        <fieldset className="min-w-0 space-y-3 rounded-xl border border-divider p-4">
          <legend className="px-1 text-sm font-semibold">Recorrido y fechas</legend>
          <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
        {['origen', 'destino'].map(key => <label className="flex min-w-0 flex-col gap-1 text-sm" key={key}>{key === 'origen' ? 'Origen' : 'Destino'}<input required className={input} value={form[key] || ''} onChange={event => setForm({ ...form, [key]: event.target.value })} /></label>)}
        <label className="flex min-w-0 flex-col gap-1 text-sm sm:col-span-2">Detalle<textarea maxLength={2000} rows={3} className={`${input} h-auto min-h-24 resize-y`} value={form.detalle || ''} onChange={event => setForm({ ...form, detalle: event.target.value })} /></label>
        {['fecha_salida', 'fecha_llegada'].map(key => <label className="flex min-w-0 flex-col gap-1 text-sm" key={key}>{key === 'fecha_salida' ? 'Fecha de salida' : 'Fecha de llegada'}<input type="date" className={input} value={form[key] || ''} onChange={event => setForm({ ...form, [key]: event.target.value })} /></label>)}
        <div className="min-w-0 sm:col-span-2 [&_input]:h-11 [&_input]:rounded-lg [&_input]:px-3 [&_label]:text-sm"><MesPlanilla value={form.mesPlanilla} onChange={mesPlanilla => setForm({ ...form, mesPlanilla })} fechaSalida={form.fecha_salida} fechaOriginal={originalDate} /></div>
        <label className="flex min-w-0 flex-col gap-1 text-sm">Estado<select className={input} value={form.estado} onChange={event => setForm({ ...form, estado: event.target.value })}>{Object.entries({ pendiente: 'Pendiente', en_transito: 'En tránsito', finalizado: 'Finalizado', cancelado: 'Cancelado' }).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </div>
        </fieldset>
        <fieldset className="min-w-0 space-y-3 rounded-xl border border-divider p-4">
          <legend className="px-1 text-sm font-semibold">Importes del viaje</legend>
          <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
        {(carrier ? ['montoFleteroAr', 'montoFleteroUsd'] : ['tarifaTotalAr', 'tarifaTotalUsd']).map(key => <label key={key} className="flex min-w-0 flex-col gap-1 text-sm">{carrier ? 'Monto del fletero' : 'Monto del viaje'} ({key.endsWith('Ar') ? 'ARS' : 'USD'})<input type="number" step="0.01" className={input} value={form[key] ?? ''} onChange={event => setForm({ ...form, [key]: event.target.value })} /></label>)}
          </div>
        </fieldset>
        <fieldset className="min-w-0 space-y-3 rounded-xl border border-divider p-4">
          <legend className="px-1 text-sm font-semibold">Facturación</legend>
          <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm">Número de factura<input className={input} maxLength={100} value={form[carrier ? 'numero_comprobante_fletero' : 'numero_comprobante'] || ''} onChange={event => setForm({ ...form, [carrier ? 'numero_comprobante_fletero' : 'numero_comprobante']: event.target.value })} /></label>
        <label className="flex min-w-0 flex-col gap-1 text-sm">Tipo de factura<select className={input} value={form[carrier ? 'tipo_comprobante_fletero' : 'tipo_comprobante'] || ''} onChange={event => setForm({ ...form, [carrier ? 'tipo_comprobante_fletero' : 'tipo_comprobante']: event.target.value })}><option value="">Sin factura</option>{['a', 'b', 'c', 'e'].map(type => <option key={type} value={`factura_${type}`}>Factura {type.toUpperCase()}</option>)}</select></label>
        <label className="flex min-w-0 flex-col gap-1 text-sm">Proveedor<select className={input} value={form.proveedorId || ''} onChange={event => setForm({ ...form, proveedorId: event.target.value, proveedor: providers.find(item => String(item._id || item.id) === event.target.value)?.nombre || '' })}><option value="">Sin proveedor</option>{form.proveedorId && !providers.some(item => String(item._id || item.id) === form.proveedorId) && <option value={form.proveedorId}>{form.proveedor || 'Proveedor actual'}</option>}{providers.map(item => <option key={item._id || item.id} value={item._id || item.id}>{item.nombre}</option>)}</select></label>
          </div>
        </fieldset>
        <fieldset className="min-w-0 space-y-3 rounded-xl border border-divider p-4">
          <legend className="px-1 text-sm font-semibold">Carga y vehículos</legend>
          <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm">Tipo de carga<select className={input} value={form.tipoCarga || (form.carga === 'ByL' ? 'byl' : 'contenedor')} onChange={event => setForm({ ...form, tipoCarga: event.target.value, carga: event.target.value === 'byl' ? 'ByL' : form.carga === 'ByL' ? '' : form.carga })}><option value="contenedor">Contenedor</option><option value="byl">Baranda y Lona</option></select></label>
        {form.tipoCarga !== 'byl' && form.carga !== 'ByL' && <label className="flex min-w-0 flex-col gap-1 text-sm">N° Contenedor<input className={input} value={form.carga || ''} onChange={event => setForm({ ...form, carga: event.target.value })} /></label>}
        <label className="flex min-w-0 flex-col gap-1 text-sm">Semirremolque<select className={input} value={form.semirremolqueId || ''} onChange={event => setForm({ ...form, semirremolqueId: event.target.value })}><option value="">Sin semirremolque</option>{form.semirremolqueId && !semis.some(item => String(item._id || item.id) === form.semirremolqueId) && <option value={form.semirremolqueId}>{form.semirremolquePatente || 'Semi guardado'}</option>}{semis.map(item => <option key={item._id || item.id} value={item._id || item.id}>{item.patente}</option>)}</select></label>
        {form.tipoAsignacion === 'chofer' && <label className="flex min-w-0 flex-col gap-1 text-sm">Camión asignado<input readOnly className={input} value={assignedTruck?.patente || (form.asignadoId === trip.asignadoId ? form.camionPatente : '') || 'Sin camión asignado'} /></label>}
          </div>
        </fieldset>
        <fieldset className="min-w-0 space-y-3 rounded-xl border border-divider p-4">
          <legend className="px-1 text-sm font-semibold">Asignación</legend>
          <div className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm">Realizado por<select className={input} value={form.tipoAsignacion || 'ninguno'} onChange={event => setForm({ ...form, tipoAsignacion: event.target.value, asignadoId: '' })}><option value="ninguno">Sin asignar</option><option value="chofer">Chofer</option><option value="fletero">Fletero</option></select></label>
        {['chofer', 'fletero'].includes(form.tipoAsignacion) && <label className="flex min-w-0 flex-col gap-1 text-sm">{form.tipoAsignacion === 'chofer' ? 'Chofer' : 'Fletero'}<select required className={input} value={form.asignadoId || ''} onChange={event => setForm({ ...form, asignadoId: event.target.value })}><option value="">Seleccionar…</option>{form.asignadoId && !catalog.some(item => String(item._id || item.id) === form.asignadoId) && <option value={form.asignadoId}>Asignación actual</option>}{catalog.map(item => <option key={item._id || item.id} value={item._id || item.id}>{item.nombre}</option>)}</select></label>}
        {canAssign && <label className="flex min-w-0 flex-col gap-1 text-sm">Operador logístico<select className={input} value={form.operadorLogisticoId || ''} onChange={event => setForm({ ...form, operadorLogisticoId: event.target.value })}><option value="">Sin asignar</option>{form.operadorLogisticoId && !operators.some(item => item.id === form.operadorLogisticoId) && <option value={form.operadorLogisticoId}>Operador asignado</option>}{operators.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>}
          </div>
        </fieldset>
      </fieldset>}</DialogBody>
      <DialogFooter><Button native type="button" disabled={busy} onClick={onClose} variant="bordered">Cancelar</Button><Button native type="submit" disabled={busy || !form} color="primary">{busy ? 'Guardando…' : 'Guardar viaje'}</Button></DialogFooter>
    </form>
  </AppDialog>;
}
