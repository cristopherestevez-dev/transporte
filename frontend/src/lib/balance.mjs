export function amounts(item) {
  const total = Math.round(Number(item.monto || 0) * 100);
  const settled = item.estado === "pagado" || item.estado === "cobrado";
  const paid = item.monto_pagado == null ? (settled ? total : 0) : Math.max(0, Math.round(Number(item.monto_pagado) * 100));
  const sign = item.tipo_comprobante === "nota_credito" ? -1 : 1;
  return { total: sign * total, paid: sign * paid, pending: sign * (total - paid - Math.round(Number(item.ajuste_saldo || 0) * 100)) };
}

export function balanceRows(rows) {
  return rows.filter(row => row.tipo_comprobante !== 'recibo' || row.sinFactura === true);
}

export function summarize(rows) {
  const result = { emitted: 0, received: 0, collected: 0, paid: 0, receivable: 0, payable: 0 };
  for (const row of rows) {
    const value = amounts(row);
    if (row.direction === "emitida") {
      if (row.tipo_comprobante !== 'recibo') result.emitted += value.total;
      result.collected += value.paid;
      result.receivable += value.pending;
    } else {
      if (row.tipo_comprobante !== 'recibo') result.received += value.total;
      result.paid += value.paid;
      result.payable += value.pending;
    }
  }
  return { ...result, balance: result.emitted - result.received, cash: result.collected - result.paid, pending: result.receivable - result.payable };
}
