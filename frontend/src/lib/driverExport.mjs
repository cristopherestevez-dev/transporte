function displayDate(value) {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

export function driverExport(company, drivers) {
  if (!company?.nombre) throw new Error('No se pudieron obtener los datos de tu empresa.');
  return {
    layout: 'lines',
    branding: { logo: company.logo, nombre: company.nombre },
    columns: [
      { key: 'empresa', label: 'Empresa' },
      { key: 'cuit', label: 'CUIT' },
      { key: 'domicilio', label: 'Domicilio' },
      { key: 'nombre', label: 'Chofer' },
      { key: 'dni', label: 'DNI' },
      { key: 'permiso_internacional', label: 'Permiso internacional' },
      { key: 'vencimiento_permiso', label: 'Vto.' },
      { key: 'numero_paut', label: 'Nº PAUT' },
    ],
    rows: drivers.map(driver => ({
      _id: driver._id || driver.id,
      nombre: driver.nombre,
      dni: driver.dni,
      empresa: company.nombre,
      cuit: company.cuit,
      domicilio: company.domicilio,
      permiso_internacional: company.permiso_internacional,
      vencimiento_permiso: displayDate(company.vencimiento_permiso),
      numero_paut: company.numero_paut,
    })),
  };
}
