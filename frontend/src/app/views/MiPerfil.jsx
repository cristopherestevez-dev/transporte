"use client";

import Skeleton from "@/app/components/ui/Skeleton";
import { useEffect, useState } from 'react';
import { CalendarDays, IdCard, Phone, UserRound } from 'lucide-react';
import Button from '@/app/components/ui/Button/button';
import { useAuth } from '@/app/contexts/AuthContext';
import { driverLicense } from '@/lib/driver-license.mjs';
import api from '@/services/api';

const tones = {
  default: 'bg-default-100 text-default-600',
  danger: 'bg-danger/10 text-danger',
  warning: 'bg-warning/10 text-warning-700 dark:text-warning',
  success: 'bg-success/10 text-success-700 dark:text-success',
};

export default function MiPerfil() {
  const { user } = useAuth();
  const [driver, setDriver] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible' && !editing) setRevision(value => value + 1);
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [editing]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setDriver(null);
    setEditing(false);
    setSaved(false);
    setSaveError('');
    api.get('/mi-operacion/perfil')
      .then(data => { if (active) setDriver(data); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.choferId, user?.empresaId, revision]);

  function startEditing() {
    setForm({ nombre: driver.nombre || '', dni: driver.dni || '', telefono: driver.telefono || '', licencia: driver.licencia || '' });
    setSaveError('');
    setSaved(false);
    setEditing(true);
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const updated = await api.patch('/mi-operacion/perfil', form);
      setDriver(updated);
      setEditing(false);
      setSaved(true);
    } catch (err) { setSaveError(err.message); }
    finally { setSaving(false); }
  }

  const license = driverLicense(editing ? form.licencia : driver?.licencia);
  const input = 'mt-1 w-full rounded-[10px] border border-divider bg-content2 px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50';
  const details = [
    ['Nombre completo', driver?.nombre, UserRound, 'nombre', 200],
    ['DNI', driver?.dni, IdCard, 'dni', 30],
    ['Teléfono', driver?.telefono, Phone, 'telefono', 50],
    ['Número de chofer', driver?.numeroOperativo, IdCard],
  ];

  return (
    <section className="driver-profile space-y-7 rounded-2xl bg-content1 p-5 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
        <h1 className="text-2xl font-semibold text-foreground">Mi perfil</h1>
        <p className="mt-1 text-sm text-default-500">Tus datos personales y el estado de tu licencia de conducir.</p>
        </div>
        {driver && !loading && !editing && <Button onPress={startEditing}>Editar datos</Button>}
      </header>
      {loading ? <Skeleton variant="profile" label="Cargando tu perfil…" /> : error ? (
        <div className="space-y-3 rounded-[10px] border border-danger/20 bg-danger/5 p-4">
          <p role="alert" className="text-sm text-danger">{error}</p>
          <Button onPress={() => setRevision(value => value + 1)}>Reintentar</Button>
        </div>
      ) : driver ? (
        <form onSubmit={save} className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-labelledby="driver-details" className="rounded-[10px] border border-divider p-4 md:p-5">
              <h2 id="driver-details" className="mb-5 text-lg font-semibold">Datos personales</h2>
              <dl className="grid gap-7 sm:grid-cols-2">
                {details.map(([label, value, Icon, key, maxLength]) => (
                  <div key={label} className="min-w-0">
                    <dt className="flex items-center gap-2 text-xs text-default-500"><Icon size={16} aria-hidden="true" />{label}</dt>
                    <dd className="mt-2 break-words text-base font-medium">{editing && key ? (
                      <input aria-label={label} type={key === 'telefono' ? 'tel' : 'text'} required={key !== 'telefono'} maxLength={maxLength} disabled={saving} value={form[key]} onChange={event => setForm(previous => ({ ...previous, [key]: event.target.value }))} className={input} />
                    ) : value || 'Sin registrar'}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section aria-labelledby="driver-license" className="rounded-[10px] border border-divider p-4 md:p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 id="driver-license" className="flex items-center gap-2 text-lg font-semibold"><CalendarDays size={20} aria-hidden="true" />Licencia de conducir</h2>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tones[license.tone]}`}>{license.label}</span>
              </div>
              {editing ? <label className="block text-xs text-default-500">Fecha de vencimiento
                <input type="date" value={form.licencia} disabled={saving} onChange={event => setForm(previous => ({ ...previous, licencia: event.target.value }))} className={input} />
              </label> : <><p className="text-xs text-default-500">Fecha de vencimiento</p><p className="mt-1 text-2xl font-semibold tabular-nums">{license.date}</p></>}
              <p className="mt-3 text-sm text-default-500">{license.detail}</p>
            </section>
          </div>
          {saveError && <p role="alert" className="text-sm text-danger">{saveError}</p>}
          {saved && <p role="status" className="text-sm text-success-700 dark:text-success">Tus datos se guardaron correctamente.</p>}
          {editing ? <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="bordered" disabled={saving} onPress={() => { setEditing(false); setSaveError(''); }}>Cancelar</Button>
            <Button type="submit" isLoading={saving}>Guardar cambios</Button>
          </div> : <p className="text-sm text-default-500">Podés actualizar tus datos personales y el vencimiento de tu licencia desde Editar datos.</p>}
        </form>
      ) : <p role="alert">No se pudo cargar la ficha del chofer.</p>}
    </section>
  );
}
