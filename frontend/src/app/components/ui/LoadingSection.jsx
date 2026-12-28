export default function LoadingSection({ label = 'Cargando sección…' }) {
  return <div role="status" aria-live="polite" aria-busy="true" className="min-h-24 w-full space-y-3 rounded-xl border border-divider bg-content1 p-4">
    <p className="text-sm text-default-500">{label}</p>
    <div aria-hidden="true" className="space-y-2 motion-safe:animate-pulse">
      <div className="h-3 w-1/3 rounded bg-content2" />
      <div className="h-3 w-full rounded bg-content2" />
      <div className="h-3 w-2/3 rounded bg-content2" />
    </div>
  </div>;
}
