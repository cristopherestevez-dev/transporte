"use client";
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import Button from './ui/Button/button';
import { AppDialog, DialogHeader, DialogBody, DialogFooter } from './ui/ModalWrapper/AppDialog';

const InstallContext = createContext(null);
export function AppInstallationProvider({ children }) {
  const prompt = useRef(null), requesting = useRef(false);
  const [installed, setInstalled] = useState(true), [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false), [platform, setPlatform] = useState('browser'), [secure, setSecure] = useState(true);
  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const update = () => setInstalled(media.matches || navigator.standalone === true);
    update(); setSecure(window.isSecureContext);
    setPlatform(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'browser');
    function available(event) { event.preventDefault(); prompt.current = event; }
    function completed() { prompt.current = null; setInstalled(true); setHelp(false); }
    window.addEventListener('beforeinstallprompt', available); window.addEventListener('appinstalled', completed);
    media.addEventListener?.('change', update);
    return () => { window.removeEventListener('beforeinstallprompt', available); window.removeEventListener('appinstalled', completed); media.removeEventListener?.('change', update); };
  }, []);
  async function install() {
    if (requesting.current || installed) return;
    if (!prompt.current || !secure) { setHelp(true); return; }
    const event = prompt.current; prompt.current = null;
    requesting.current = true; setBusy(true);
    try { await event.prompt(); await event.userChoice; }
    catch { setHelp(true); }
    finally { requesting.current = false; setBusy(false); }
  }
  return <InstallContext.Provider value={{ installed, busy, install }}>{children}
    <AppDialog isOpen={help} onClose={() => setHelp(false)} size="md">
      <DialogHeader>Instalar Atlas Ops</DialogHeader>
      <DialogBody><div className="space-y-3 text-sm">
        <Smartphone size={30} className="text-secondary" />
        {!secure ? <p>Para instalar la aplicación, abrí <a className="text-primary underline" href="https://atlasops.com.ar/login">atlasops.com.ar</a> desde el navegador del celular.</p> : platform === 'ios' ? <ol className="list-decimal space-y-2 pl-5"><li>Abrí Atlas Ops en Safari.</li><li>Tocá Compartir y luego Agregar a pantalla de inicio.</li><li>Activá Abrir como app web si aparece y confirmá Agregar.</li></ol> : platform === 'android' ? <ol className="list-decimal space-y-2 pl-5"><li>Abrí Atlas Ops en Chrome.</li><li>Entrá al menú de los tres puntos.</li><li>Elegí Instalar aplicación, o Instalar y crear acceso directo, y confirmá.</li></ol> : <p>Usá el ícono de instalación de la barra de direcciones o la opción Instalar Atlas Ops del menú del navegador. Si no aparece, probá con Chrome o Edge.</p>}
        <p className="text-default-500">Al abrir la app tendrás las funciones y permisos de tu perfil. Necesitás conexión a Internet para consultar y guardar datos.</p>
      </div></DialogBody>
      <DialogFooter><Button color="primary" onPress={() => setHelp(false)}>Entendido</Button></DialogFooter>
    </AppDialog>
  </InstallContext.Provider>;
}

export default function InstallAppButton({ onSelect }) {
  const install = useContext(InstallContext);
  if (!install || install.installed) return null;
  return <Button native type="button" disabled={install.busy} onClick={() => { onSelect?.(); install.install(); }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-4 py-3 text-sm text-primary hover:bg-primary/10"><Download size={18} />{install.busy ? 'Instalando…' : 'Instalar Atlas Ops'}</Button>;
}
