export function SkeletonBlock({ className = '', style }) {
  return <span aria-hidden="true" style={style} className={`block rounded-md bg-default-200/70 ${className}`} />;
}

export default function Skeleton({ variant = 'table', label = 'Cargando contenido…', rows = 5, columns = 5, header = true, className = '' }) {
  const rowCount = Math.max(1, Math.min(rows, 10));
  const columnCount = Math.max(1, Math.min(columns, 16));
  const grid = { gridTemplateColumns: `repeat(${columnCount}, minmax(4rem, 1fr))` };
  const tableRows = <div className="overflow-hidden rounded-xl border border-divider bg-content1">
    {variant !== 'rows' && <div className="grid gap-4 bg-content2 px-4 py-3" style={grid}>
      {Array.from({ length: columnCount }, (_, index) => <SkeletonBlock key={index} className="h-4 w-3/4" />)}
    </div>}
    {Array.from({ length: rowCount }, (_, row) => <div key={row} className="grid gap-4 border-t border-divider px-4 py-4" style={grid}>
      {Array.from({ length: columnCount }, (_, column) => <SkeletonBlock key={column} className="h-4" style={{ width: `${55 + ((row + column) % 3) * 15}%` }} />)}
    </div>)}
  </div>;

  return <div role="status" aria-live="polite" aria-busy="true" data-skeleton={variant} className={`w-full min-w-0 ${className}`}>
    <span className="sr-only">{label}</span>
    <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
      {header && <div className="flex items-center justify-between gap-4">
        <div className="w-full max-w-sm space-y-2"><SkeletonBlock className="h-7 w-2/3" /><SkeletonBlock className="h-3 w-full" /></div>
        <SkeletonBlock className="h-10 w-28 shrink-0" />
      </div>}
      {variant === 'dashboard' && <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="space-y-4 rounded-xl border border-divider bg-content1 p-5"><SkeletonBlock className="h-4 w-2/3" /><SkeletonBlock className="h-8 w-1/3" /></div>)}
      </div>}
      {variant === 'profile' && <div className="space-y-5 rounded-xl border border-divider bg-content1 p-5">
        <div className="flex items-center gap-4"><SkeletonBlock className="size-16 rounded-full" /><div className="w-1/2 space-y-3"><SkeletonBlock className="h-5 w-full" /><SkeletonBlock className="h-3 w-2/3" /></div></div>
        <div className="grid gap-5 sm:grid-cols-2">{Array.from({ length: 6 }, (_, index) => <div key={index} className="space-y-2"><SkeletonBlock className="h-3 w-1/3" /><SkeletonBlock className="h-10 w-full" /></div>)}</div>
      </div>}
      {variant === 'form' ? <div className="space-y-5 rounded-xl border border-divider bg-content1 p-5">
        <div className="grid gap-5 sm:grid-cols-2">{Array.from({ length: 6 }, (_, index) => <div key={index} className="space-y-2"><SkeletonBlock className="h-3 w-1/3" /><SkeletonBlock className="h-11 w-full" /></div>)}</div>
        <SkeletonBlock className="h-24 w-full" /><div className="flex justify-end gap-3"><SkeletonBlock className="h-10 w-24" /><SkeletonBlock className="h-10 w-24" /></div>
      </div> : variant === 'list' ? <div className="space-y-3">
        {Array.from({ length: rowCount }, (_, index) => <div key={index} className="flex items-center gap-3 rounded-xl border border-divider bg-content1 p-4"><SkeletonBlock className="size-10 shrink-0" /><div className="flex-1 space-y-2"><SkeletonBlock className="h-4 w-2/3" /><SkeletonBlock className="h-3 w-1/3" /></div></div>)}
      </div> : tableRows}
    </div>
  </div>;
}

export function TableSkeletonRows({ columns = 5, rows = 5, label = 'Cargando resultados…' }) {
  return <tr><td colSpan={columns} className="p-0"><Skeleton variant="rows" header={false} rows={rows} columns={columns} label={label} /></td></tr>;
}
