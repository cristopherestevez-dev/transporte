"use client";
import { useEffect, useRef, useState } from 'react';
import { Download, Printer, ExternalLink } from 'lucide-react';
import Button from './Button/button';

export default function DocumentPreview({ file }) {
  const frame = useRef(null), printFrame = useRef(null), cleanupTimer = useRef(null);
  const [ready, setReady] = useState(false), [error, setError] = useState('');
  const pdf = file.tipo === 'application/pdf';
  useEffect(() => {
    setReady(false); setError('');
    return () => { clearTimeout(cleanupTimer.current); printFrame.current?.remove(); };
  }, [file.url]);
  function print() {
    setError('');
    try {
      if (pdf) { frame.current.contentWindow.focus(); frame.current.contentWindow.print(); return; }
      printFrame.current?.remove();
      const iframe = document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;';
      document.body.appendChild(iframe); printFrame.current = iframe;
      const doc = iframe.contentDocument;
      doc.title = file.nombre;
      const style = doc.createElement('style');
      style.textContent = '@page{margin:12mm}body{margin:0}img{display:block;max-width:100%;height:auto;margin:auto}';
      doc.head.appendChild(style);
      const img = doc.createElement('img');
      img.alt = file.nombre;
      img.onload = () => {
        try { iframe.contentWindow.focus(); iframe.contentWindow.print(); }
        catch { setError('No se pudo imprimir. Abrí el archivo en una pestaña nueva para imprimirlo.'); }
      };
      img.onerror = () => { iframe.remove(); setError('No se pudo cargar la imagen para imprimir.'); };
      iframe.contentWindow.onafterprint = () => iframe.remove();
      doc.body.appendChild(img); img.src = file.url;
      cleanupTimer.current = setTimeout(() => iframe.remove(), 60000);
    } catch { setError('El navegador no permitió imprimir. Usá las herramientas del visor PDF o abrí el archivo en otra pestaña.'); }
  }
  return <section className="min-w-0 space-y-3">
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-content2 p-3">
      <h3 className="min-w-0 flex-1 break-words font-medium">{file.nombre}</h3>
      <Button native as="a" href={file.url} download={file.nombre} className="inline-flex items-center gap-2 rounded-lg border border-divider bg-content1 px-3 py-2 text-primary hover:bg-primary/10"><Download size={16} />Descargar</Button>
      <Button native type="button" disabled={!ready} onClick={print} className="inline-flex items-center gap-2 rounded-lg border border-divider bg-content1 px-3 py-2 text-primary hover:bg-primary/10 disabled:opacity-40"><Printer size={16} />Imprimir</Button>
      <Button native as="a" href={file.url} target="_blank" rel="noopener noreferrer" title="Abrir en otra pestaña" aria-label="Abrir documento en otra pestaña" className="rounded-lg p-2 text-primary hover:bg-primary/10"><ExternalLink size={18} /></Button>
    </div>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {pdf ? <iframe ref={frame} title={file.nombre} src={file.url + '#toolbar=1'} onLoad={() => setReady(true)} className="h-[65vh] w-full rounded-lg border border-divider" /> : <img src={file.url} alt={file.nombre} onLoad={() => setReady(true)} className="mx-auto max-h-[70vh] max-w-full rounded-lg" />}
  </section>;
}
