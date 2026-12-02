const dayLength = 86400000;
const todayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function driverLicense(value, now = new Date()) {
  const missing = { date: 'Sin registrar', label: 'Sin fecha', tone: 'default', detail: 'Completá el vencimiento de tu licencia desde Editar datos.' };
  if (!value) return missing;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return { ...missing, date: 'Fecha inválida', detail: 'Revisá la fecha de vencimiento desde Editar datos.' };
  const [, year, month, day] = match.map(Number);
  const expiration = Date.UTC(year, month - 1, day);
  const date = new Date(expiration);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return { ...missing, date: 'Fecha inválida', detail: 'Revisá la fecha de vencimiento desde Editar datos.' };
  }
  const parts = Object.fromEntries(todayFormat.formatToParts(now).map(part => [part.type, part.value]));
  const today = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  const days = Math.round((expiration - today) / dayLength);
  const formatted = `${match[3]}/${match[2]}/${match[1]}`;
  if (days < 0) return { date: formatted, label: 'Vencida', tone: 'danger', detail: `Venció hace ${-days} ${days === -1 ? 'día' : 'días'}. Gestioná su renovación.` };
  if (days === 0) return { date: formatted, label: 'Vence hoy', tone: 'warning', detail: 'Tu licencia vence hoy. Gestioná su renovación.' };
  return { date: formatted, label: days <= 90 ? 'Por vencer' : 'Vigente', tone: days <= 90 ? 'warning' : 'success', detail: `Vence en ${days} ${days === 1 ? 'día' : 'días'}.` };
}
