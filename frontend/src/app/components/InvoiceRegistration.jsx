"use client";
import { useEffect, useRef, useState } from 'react';
import Button from './ui/Button/button';
import api from '@/services/api';
import { invoiceRegistration } from '@/lib/invoice-registration.mjs';

const types = { factura_a: 'Factura A', factura_b: 'Factura B', factura_c: 'Factura C', factura_e: 'Factura E', nota_credito: 'Nota de crédito', nota_debito: 'Nota de débito', recibo: 'Recibo' };
const input = 'w-full min-w-0 rounded-lg border border-divider bg-content1 text-foreground px-3 py-2 disabled:opacity-60';

export default function InvoiceRegistration({ initialEntity, entityType = 'proveedor', onSaved, onCancel }) {
  const [form, setForm] = useState(() => ({ direction: entityType === 'fletero' ? 'recibida' : 'emitida', scope: initialEntity?.ambito === 'INTERNACIONAL' ? 'internacionales' : 'nacionales', entityId: initialEntity?._id || initialEntity?.id || '', fecha: '', numero_comprobante: '', tipo_comprobante: 'factura_a', moneda: 'ARS', monto: '', plazo: 30 }));
  const [entities, setEntities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [revision, setRevision] = useState(0);
  const selected = entities.find(entity => String(entity._id || entity.id) === form.entityId);

  useEffect(() => {
    let active = true;
    setLoading(true); setEntities([]); setError('');
    const request = form.direction === 'emitida' ? api.getProveedores() : api.getFleteros();
    request.then(data => { if (active) setEntities(data || []); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [form.direction, revision]);

  async function save(event) {
    event.preventDefault();
    if (savingRef.current || loading || !selected?.cuil_cuit) return;
    savingRef.current = true;
    setSaving(true); setError('');
    try {
      const { endpoint, payload } = invoiceRegistration(form, entities);
      const saved = await api.post(`/facturacion/${endpoint}`, payload);
      onSaved(saved, endpoint);
    } catch (err) { setError(err.message); }
    finally { savingRef.current = false; setSaving(false); }
  }

  return <form onSubmit={save} className="bg-content1 border border-divider rounded-xl p-4 space-y-4 mb-6">
    <h2 className="font-semibold">Registrar factura o comprobante</h2>
    {error && <p role="alert" className="text-danger">{error} <Button native type="button" disabled={saving || loading} onClick={() => setRevision(value => value + 1)} className="underline">Reintentar carga</Button></p>}
    <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid gap-1">Dirección<select className={input} value={form.direction} disabled={!!initialEntity} onChange={event => setForm({ ...form, direction: event.target.value, entityId: '' })}><option value="emitida">Emitida — facturamos</option><option value="recibida">Recibida — nos facturan</option></select></label>
      <label className="grid gap-1">Ámbito<select className={input} value={form.scope} onChange={event => setForm({ ...form, scope: event.target.value })}><option value="nacionales">Nacional</option><option value="internacionales">Internacional</option></select></label>
      <label className="grid gap-1">Tipo<select className={input} value={form.tipo_comprobante} onChange={event => setForm({ ...form, tipo_comprobante: event.target.value })}>{Object.entries(types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="grid gap-1">Fecha<input required type="date" className={input} value={form.fecha} onChange={event => setForm({ ...form, fecha: event.target.value })} /></label>
      <label className="grid gap-1">{form.direction === 'emitida' ? 'Empresa / Proveedor' : 'Fletero'}<select required disabled={loading || !!initialEntity} className={input} value={form.entityId} onChange={event => setForm({ ...form, entityId: event.target.value })}>
        <option value="">{loading ? 'Cargando…' : 'Seleccionar…'}</option>
        {entities.map(entity => <option key={entity._id || entity.id} value={entity._id || entity.id}>{entity.nombre} · {entity.cuil_cuit || 'Sin CUIT'}</option>)}
      </select>{!loading && !error && !entities.length && <span className="text-xs text-default-500">No hay {form.direction === 'emitida' ? 'proveedores' : 'fleteros'} cargados.</span>}</label>
      <label className="grid gap-1">CUIT<input required readOnly className={input} value={selected?.cuil_cuit || ''} />{selected && !selected.cuil_cuit && <span className="text-xs text-danger">Completá el CUIT en la ficha antes de registrar el comprobante.</span>}</label>
      {[["Número", "numero_comprobante", "text"], ["Importe", "monto", "number"], ["Plazo de pago (días)", "plazo", "number"]].map(([label, key, type]) => <label key={key} className="grid gap-1">{label}<input required type={type} min={key === 'monto' ? '0.01' : key === 'plazo' ? '0' : undefined} step={key === 'monto' ? '0.01' : undefined} className={input} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} /></label>)}
      <label className="grid gap-1">Moneda<select className={input} value={form.moneda} onChange={event => setForm({ ...form, moneda: event.target.value })}>{['ARS', 'USD', 'CLP'].map(value => <option key={value}>{value}</option>)}</select></label>
    </fieldset>
    <div className="flex flex-wrap justify-end gap-3">
      <Button native type="button" disabled={saving} onClick={onCancel} className="shrink-0 rounded-lg border border-divider bg-content1 text-foreground px-4 py-2 disabled:opacity-50">Cancelar</Button>
      <Button native type="submit" disabled={saving || loading || !selected?.cuil_cuit} className="shrink-0 bg-primary text-primary-foreground rounded-lg px-4 py-2 disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar'}</Button>
    </div>
  </form>;
}
