"use client";
import Skeleton from "@/app/components/ui/Skeleton";
import Button from "@/app/components/ui/Button/button";
import { useState } from "react";
import { useAuth } from "@/app/contexts/AuthContext";
import api from "@/services/api";

export default function Registro() {
  const { user, loading, logout, actualizarSesion } = useAuth();
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [nuevaEmpresa, setNuevaEmpresa] = useState(false);
  const [nombreEmpresa, setNombreEmpresa] = useState('');
  const send = async (event) => {
    event.preventDefault(); setSaving(true); setError("");
    try { await api.post(nuevaEmpresa ? '/usuarios/mi-empresa' : '/usuarios/mi-solicitud', nuevaEmpresa ? { nombre: nombreEmpresa, codigo } : { codigo }); await actualizarSesion(); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };
  return <main className="flex flex-1 bg-background text-foreground items-center justify-center p-6">
    <section className="w-full max-w-md bg-content1 border border-divider rounded-2xl p-6 space-y-4">
      <h1 className="text-xl font-semibold">Vincular tu cuenta a una empresa</h1>
      {loading ? <Skeleton variant="form" header={false} label="Cargando registro…" /> : <>
        <p className="text-default-500">{user?.name} · {user?.email}</p>
        {user?.estado === "rechazado" ? <p>Tu solicitud fue rechazada o tu cuenta fue desactivada. Contactá al administrador de tu empresa.</p> : user?.empresaId ? <>
          <p>Empresa: <strong>{user.empresaNombre}</strong></p>
          <p>{user.empresaEstado === 'pendiente' ? 'La empresa está pendiente de aceptación por el dueño de la plataforma. Al habilitarla, podrás administrar sus usuarios.' : user.empresaActiva === false ? 'Esta empresa está deshabilitada para operar. Contactá a su administrador.' : user.activo === false && user.estado === 'aprobado' ? 'Tu cuenta está inactiva. Contactá al administrador de tu empresa.' : 'Tu solicitud está pendiente de aprobación. El administrador de la empresa debe aceptarte y asignarte un perfil.'}</p>
          <Button native onClick={async () => { const session = await actualizarSesion(); if (session?.user?.activo) window.location.assign("/dashboard"); }} className="text-primary underline">Consultar aprobación</Button>
        </> : <form onSubmit={send} className="space-y-4">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={nuevaEmpresa} onChange={event => setNuevaEmpresa(event.target.checked)} />Quiero registrar mi empresa</label>
          <p className="text-sm text-default-500">{nuevaEmpresa ? 'El dueño de la plataforma debe aceptar la empresa. Tu cuenta será su administrador.' : 'Pedí el código de empresa a su administrador. Tu cuenta quedará pendiente hasta que te acepte.'}</p>
          {nuevaEmpresa && <label className="grid gap-1 text-sm">Nombre de empresa<input required maxLength={200} value={nombreEmpresa} onChange={event => setNombreEmpresa(event.target.value)} className="bg-content2 rounded-[10px] px-3 py-2" /></label>}
          <label className="grid gap-1 text-sm">Código de empresa<input required value={codigo} onChange={(event) => setCodigo(event.target.value)} className="bg-content2 border-0 rounded-[10px] px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-focus/40" /></label>
          <Button native disabled={saving} className="w-full bg-primary text-primary-foreground rounded-[10px] px-3 py-2 disabled:opacity-50">{saving ? "Enviando…" : nuevaEmpresa ? 'Solicitar alta de empresa' : 'Solicitar acceso'}</Button>
        </form>}
        {error && <p role="alert" className="text-danger">{error}</p>}
        <Button native onClick={logout} className="text-default-500 text-sm underline">Cerrar sesión</Button>
      </>}
    </section>
  </main>;
}
