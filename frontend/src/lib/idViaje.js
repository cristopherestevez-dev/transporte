export function idViaje(numero, tipo, codigoViaje) {
  if (codigoViaje) return codigoViaje;
  if (!numero) return "—";
  return (tipo === "internacional" ? "I" : "N") + numero;
}
