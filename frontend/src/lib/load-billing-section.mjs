export async function loadBillingSection(api, section) {
  if (section === 'balance') return null;
  if (section === 'cobranzas') {
    const [nacionales, internacionales] = await Promise.all([api.getCobranzasNacionales(), api.getCobranzasInternacionales()]);
    return { nacionales, internacionales };
  }
  if (section === 'pagos') {
    const [nacionales, internacionales] = await Promise.all([api.getPagosNacionales(), api.getPagosInternacionales()]);
    return { nacionales, internacionales };
  }
  throw new Error('Sección de facturación inválida');
}
