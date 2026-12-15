"use client";

const timeZone = "America/Argentina/Buenos_Aires";
const calendar = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" });

export function mesesPlanilla() {
  const parts = calendar.formatToParts();
  const year = Number(parts.find(part => part.type === "year").value);
  const month = Number(parts.find(part => part.type === "month").value);
  return [month - 1, month].map(index => new Date(Date.UTC(year, index, 1)).toISOString().slice(0, 7));
}

export default function MesPlanilla({ value, onChange, fechaOriginal, fechaSalida }) {
  const meses = mesesPlanilla();
  const selected = value || (fechaSalida || fechaOriginal)?.slice(0, 7) || meses[0];

  return (
    <label className="grid gap-1 text-sm">
      Mes de la planilla
      <input type="month" className="w-full rounded-[10px] border border-divider bg-content1 p-2 text-foreground focus:outline-none focus:ring-2 focus:ring-secondary/40"
        value={selected} onChange={event => onChange(event.target.value)} />
      <span className="text-xs text-default-500">Podés elegir meses y años anteriores. Por defecto se usa el mes de salida del viaje.</span>
    </label>
  );
}
