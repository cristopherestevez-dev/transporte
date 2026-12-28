"use client";
import Skeleton from "@/app/components/ui/Skeleton";
import Button from "@/app/components/ui/Button/button";
import { useEffect, useRef, useState } from 'react';
import { Building2, Upload } from 'lucide-react';
import useCompanyProfile from '@/hooks/useCompanyProfile';
import api from '@/services/api';

export default function CompanyProfile() {
  const { profile, error: loadError } = useCompanyProfile();
  const input = useRef(null);
  const [form, setForm] = useState({});
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (profile) setForm(Object.fromEntries(['nombre', 'cuit', 'domicilio', 'permiso_internacional', 'vencimiento_permiso', 'numero_paut'].map(key => [key, profile[key] || ''])));
  }, [profile]);
  async function saveDetails(event) {
    event.preventDefault();
    setBusy(true); setError(''); setSaved(false);
    try {
      await api.patch('/usuarios/empresa/perfil', form);
      window.dispatchEvent(new Event('company-logo-changed'));
      setSaved(true);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const upload = async event => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 10 * 1024 * 1024) { setError('Elegí una imagen PNG o JPG de hasta 10 MB.'); return; }
    setBusy(true); setError('');
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        await api.patch('/usuarios/empresa/perfil', { logo: canvas.toDataURL('image/png') });
      } finally { bitmap.close(); }
      window.dispatchEvent(new Event('company-logo-changed'));
    } catch (err) { setError(err.message || 'No se pudo cargar el logo.'); }
    finally { setBusy(false); }
  };
  if (!profile && !loadError) return <Skeleton variant="form" label="Cargando perfil de empresa…" />;
  return <section className="bg-content1 border border-divider rounded-xl p-4"><h2 className="font-semibold mb-4">Perfil de la empresa</h2><div className="flex flex-wrap items-center gap-4">{profile?.logo ? <img src={profile.logo} alt={`Logo de ${profile.nombre}`} className="w-24 h-24 object-contain rounded-[10px] bg-white p-2 border border-divider" /> : <div className="w-24 h-24 rounded-[10px] bg-content2 flex items-center justify-center text-default-400"><Building2 size={32} /></div>}<div className="space-y-2"><p className="font-medium">{profile?.nombre || 'Tu empresa'}</p>{profile?.codigo && <p className="text-sm text-default-500">Código de ingreso: {profile.codigo}</p>}<input ref={input} type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" onChange={upload} className="hidden" /><Button native type="button" disabled={busy} onClick={() => input.current.click()} className="flex items-center gap-2 px-3 py-2 rounded-[10px] bg-primary text-primary-foreground text-sm disabled:opacity-50"><Upload size={16} />{busy ? 'Guardando…' : profile?.logo ? 'Cambiar logo' : 'Cargar logo'}</Button><p className="text-xs text-default-500">El logo se muestra en el perfil y en las nuevas órdenes de pago. PNG o JPG; se adapta automáticamente.</p></div></div>
    <form onSubmit={saveDetails} className="mt-5 space-y-4">
      <p className="text-sm text-default-500">Estos datos se incluyen en las fichas descargables de los choferes de tu empresa.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          ['nombre', 'Empresa', 'text', 200], ['cuit', 'CUIT', 'text', 30],
          ['domicilio', 'Domicilio', 'text', 500], ['permiso_internacional', 'Permiso internacional', 'text', 100],
          ['vencimiento_permiso', 'Vencimiento del permiso', 'date'], ['numero_paut', 'Nº PAUT', 'text', 100],
        ].map(([key, label, type, maxLength]) => <label key={key} className="block text-sm space-y-1">
          <span>{label}</span>
          <input type={type} value={form[key] || ''} required={key === 'nombre'} maxLength={maxLength}
            disabled={busy || !profile} onChange={event => { setForm({ ...form, [key]: event.target.value }); setSaved(false); }}
            className="w-full px-3 py-2 rounded-lg border border-divider bg-content2 text-foreground" />
        </label>)}
      </div>
      <Button native type="submit" disabled={busy || !profile} className="px-3 py-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-50">{busy ? 'Guardando…' : 'Guardar datos de empresa'}</Button>
      {saved && <p role="status" className="text-sm text-success">Datos de empresa guardados.</p>}
    </form>
    {(error || loadError) && <p role="alert" className="text-danger text-sm mt-3">{error || loadError}</p>}</section>;
}
